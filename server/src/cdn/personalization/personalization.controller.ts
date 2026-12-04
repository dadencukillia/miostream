import type { FastifyReply, FastifyRequest } from "fastify";
import type * as dtos from "./personalization.dto";
import { getTheBestPreferedImageOption, getImage, removeImageSet, fillImageSet } from "./personalization.service";
import { personalizationOptions, supportedFormats } from "./personalization.shared";
import { PersonalizationErrors } from "./personalization.errors";
import { randomUUID } from "node:crypto";
import { RedisClientPoolType } from "redis";

const CACHE_CONTROL = `public, max-age=${24 * 60 * 60}`; // 1 day
const FALLBACK_LOCK_TIME_SECONDS = 30;
const redisLockKey = (type: string, slug: string) => `lock:personalization:${type}:${slug}`;

// Helpers

const lockRedis = async (redis: RedisClientPoolType, type: string, slug: string): Promise<string> => {
  const lockId = randomUUID();
  let result: string|null;
  try {
    result = await redis.set(redisLockKey(type, slug), lockId, {
      EX: FALLBACK_LOCK_TIME_SECONDS,
      NX: true,
    });
  } catch(e) {
    throw PersonalizationErrors.error("unreachable-redis-storage").withDetails(e);
  }

  if (result == null) throw PersonalizationErrors.error("race-condition-conflict");

  return lockId;
}

const unlockRedis = async (redis: RedisClientPoolType, type: string, slug: string, lockId: string) => {
  for (let i = 3; i > 0; i--) {
    try {
      await redis.delEx(redisLockKey(type, slug), {
        condition: "IFEQ",
        matchValue: lockId
      });
      return;
    } catch(e) {
      if (i === 1) throw PersonalizationErrors.error("unreachable-redis-storage").withDetails(e);
    }
  }
};

// Controllers

export const getImageController = async (
  request: FastifyRequest<{ Params: dtos.ImageRequestParamsType, Querystring: dtos.GetImageRequestQueriesType, Reply: dtos.GetImageReturnType }>,
  reply: FastifyReply<{ Params: dtos.ImageRequestParamsType, Querystring: dtos.GetImageRequestQueriesType, Reply: dtos.GetImageReturnType }>
) => {
  const { type, slug } = request.params;
  const { format, width } = request.query;
  const etag = request.headers["if-none-match"] ?? "";

  if (!Object.getOwnPropertyNames(personalizationOptions).includes(type))
    throw PersonalizationErrors.error("invalid-type-name");

  const typeTyped = type as keyof typeof personalizationOptions;

  if (format && !supportedFormats.includes(format))
    throw PersonalizationErrors.error("invalid-format-name");

  const formatTyped = format as typeof supportedFormats|undefined;

  const bestOption = await getTheBestPreferedImageOption(
    request.server.s3, typeTyped, slug, formatTyped, width
  );

  const image = await getImage(request.server.s3, etag, typeTyped, slug, bestOption.format, bestOption.size);

  if (image === true) {
    return reply
      .header("cache-control", CACHE_CONTROL)
      .header("etag", etag)
      .status(304)
      .send(null);
  }

  return reply
    .header("content-type", image.mimetype)
    .header("cache-control", CACHE_CONTROL)
    .header("etag", image.etag)
    .send(Buffer.from(image.body));
};

export const putImageController = async (
  request: FastifyRequest<{ Params: dtos.ImageRequestParamsType, Body: dtos.ImageBinaryDataType, Reply: dtos.PutImageReturnType }>,
  reply: FastifyReply<{ Params: dtos.ImageRequestParamsType, Body: dtos.ImageBinaryDataType, Reply: dtos.PutImageReturnType }>
) => {
  const { type, slug } = request.params;

  if (!Object.getOwnPropertyNames(personalizationOptions).includes(type))
    throw PersonalizationErrors.error("invalid-type-name");

  const typeTyped = type as keyof typeof personalizationOptions;

  const redis = request.server.redis;
  const lockId = await lockRedis(redis, type, slug);

  const result = await fillImageSet(request.server.s3, typeTyped, slug, Buffer.from(request.body.buffer));

  await unlockRedis(redis, type, slug, lockId);

  return reply
    .status(result.created ? 201 : 200)
    .send({
      ok: true,
      url: `/cdn/personalization/${type}/${slug}`,
      variants: result.variants
    });
};

export const deleteImageController = async (
  request: FastifyRequest<{ Params: dtos.ImageRequestParamsType, Reply: dtos.DeleteImageReturnType }>,
  reply: FastifyReply<{ Params: dtos.ImageRequestParamsType, Reply: dtos.DeleteImageReturnType }>
) => {
  const { type, slug } = request.params;

  if (!Object.getOwnPropertyNames(personalizationOptions).includes(type))
    throw PersonalizationErrors.error("invalid-type-name");

  const typeTyped = type as keyof typeof personalizationOptions;

  const redis = request.server.redis;
  const lockId = await lockRedis(redis, type, slug);

  await removeImageSet(
    request.server.s3,
    request.server.pg,
    request.server.redis,
    typeTyped, slug
  );

  await unlockRedis(redis, type, slug, lockId);

  return reply
    .status(204)
    .send(null);
};
