import type { Pool, PoolClient } from "pg";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, NotFound, NoSuchKey, PutObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import { CDNStorageParams, personalizationOptions } from "./personalization.shared";
import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { RedisClientPoolType } from "redis";
import { PersonalizationErrors } from "./personalization.errors";

const BUCKET_NAME = "personalization";
const FALLBACK_LOCK_TIME_SECONDS = 30;
const redisLockKey = (type: string, slug: string) => `lock:personalization:${type}:${slug}`;

export interface ManifestEntry {
  format: CDNStorageParams["formats"][number],
  size: CDNStorageParams["sizes"][number],
  realSize: number,
  realFormat: string
}

export interface ImageS3Response {
  etag: string,
  body: Uint8Array,
  mimetype: string
}

export const generateImageName = (
  type: keyof typeof personalizationOptions,
  slug: string,
  format: CDNStorageParams["formats"][number],
  size: CDNStorageParams["sizes"][number]
) => `${type}.${slug}.${size}.${format}`;

export const generateManifestName = (
  type: keyof typeof personalizationOptions,
  slug: string
) => `${type}.${slug}`;

export const lockRedis = async (redis: RedisClientPoolType, type: string, slug: string): Promise<string> => {
  const lockId = randomUUID();
  let result: string | null;
  try {
    result = await redis.set(redisLockKey(type, slug), lockId, {
      EX: FALLBACK_LOCK_TIME_SECONDS,
      NX: true,
    });
  } catch (e) {
    throw PersonalizationErrors.error("unreachable-redis-storage").withDetails(e);
  }

  if (result == null) throw PersonalizationErrors.error("race-condition-conflict");

  return lockId;
}

export const unlockRedis = async (redis: RedisClientPoolType, type: string, slug: string, lockId: string) => {
  for (let i = 3; i > 0; i--) {
    try {
      const releaseScript = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("del", KEYS[1])
        else
          return 0
        end
      `;

      await redis.eval(releaseScript, {
        keys: [redisLockKey(type, slug)],
        arguments: [lockId],
      });
      return;
    } catch (e) {
      if (i === 1) throw PersonalizationErrors.error("unreachable-redis-storage").withDetails(e);
    }
  }
};

// The database lock serializes S3 mutations even if the Redis lease expires
// while a request is in flight. Both PUT and DELETE must take it.
export async function withImageSetLock<T>(
  db: Pool, redis: RedisClientPoolType, type: string, slug: string,
  action: (renew: () => Promise<void>, client: PoolClient) => Promise<T>
): Promise<T> {
  const key = redisLockKey(type, slug);
  const client = await db.connect();
  let discard = true;
  let commit = false;
  try {
    await client.query("BEGIN");
    try {
      const lock = await client.query("SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired", [key]);
      if (!lock.rows[0].acquired) throw PersonalizationErrors.error("race-condition-conflict");
      const owner = await lockRedis(redis, type, slug);
      const renew = async () => {
        let renewed;
        try {
          renewed = await redis.eval(
            'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("expire", KEYS[1], ARGV[2]) else return 0 end',
            { keys: [key], arguments: [owner, String(FALLBACK_LOCK_TIME_SECONDS)] }
          );
        } catch (e) {
          throw PersonalizationErrors.error("unreachable-redis-storage").withDetails(e);
        }
        if (renewed !== 1) throw PersonalizationErrors.error("race-condition-conflict");
      };
      try {
        const result = await action(renew, client);
        commit = true;
        return result;
      } finally {
        await unlockRedis(redis, type, slug, owner);
      }
    } finally {
      await client.query(commit ? "COMMIT" : "ROLLBACK");
      discard = false;
    }
  } finally {
    client.release(discard);
  }
}

export function generateVariants(
  type: keyof typeof personalizationOptions
): Array<[typeof sizes[number], typeof formats[number]]> {
  const sizes = personalizationOptions[type].sizes;
  const formats = personalizationOptions[type].formats;

  const variants: Array<[typeof sizes[number], typeof formats[number]]> = [];

  for (const size of sizes) {
    for (const format of formats) {
      variants.push([size, format]);
    }
  }

  return variants;
}

export async function setManifest(
  s3: S3Client,
  type: keyof typeof personalizationOptions,
  slug: string,
  records: ManifestEntry[]
) {
  return s3.send(new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: generateManifestName(type, slug),
    ACL: "public-read",
    ContentType: "application/json",
    Body: JSON.stringify(records)
  }));
}

export async function removeManifest(
  s3: S3Client,
  type: keyof typeof personalizationOptions,
  slug: string,
) {
  try {
    return await s3.send(new DeleteObjectCommand({
      Bucket: BUCKET_NAME,
      Key: generateManifestName(type, slug)
    }));
  } catch (e) {
    if (e instanceof NoSuchKey) return null;
    throw e;
  }
}

export async function getManifest(
  s3: S3Client,
  type: keyof typeof personalizationOptions,
  slug: string
): Promise<ManifestEntry[] | null> {
  try {
    const response = await s3.send(new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: generateManifestName(type, slug),
    }));

    if (!response.Body) throw new Error("No S3 object body");

    const bodyString = await response.Body.transformToString();
    const json = JSON.parse(bodyString);

    return json;
  } catch (e) {
    if (e instanceof NoSuchKey) return null;
    throw e;
  }
}

export async function setImage(
  s3: S3Client,
  type: keyof typeof personalizationOptions,
  slug: string,
  format: CDNStorageParams["formats"][number],
  size: CDNStorageParams["sizes"][number],
  mimetype: string,
  content: Buffer,
) {
  return s3.send(new PutObjectCommand({
    Bucket: BUCKET_NAME,
    Key: generateImageName(type, slug, format, size),
    ACL: "public-read",
    ContentType: mimetype,
    Body: content
  }));
}

export async function getImage(
  s3: S3Client,
  type: keyof typeof personalizationOptions,
  slug: string,
  format: CDNStorageParams["formats"][number],
  size: CDNStorageParams["sizes"][number],
): Promise<ImageS3Response | null> {
  try {
    const object = await s3.send(new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: generateImageName(type, slug, format, size),
      ResponseContentEncoding: "gzip",
    }));

    if (!object.Body) throw Error("No body in S3 response");

    return {
      etag: object.ETag ?? "",
      mimetype: object.ContentType ?? "image/webp",
      body: await object.Body.transformToByteArray()
    };
  } catch (e) {
    if (e instanceof NoSuchKey) {
      return null;
    }

    throw e;
  }
}

export async function getImageCheckETag(
  s3: S3Client,
  etag: string,
  type: keyof typeof personalizationOptions,
  slug: string,
  format: CDNStorageParams["formats"][number],
  size: CDNStorageParams["sizes"][number],
): Promise<ImageS3Response | true | null> {
  let object;
  try {
    object = await s3.send(new HeadObjectCommand({
      Bucket: BUCKET_NAME,
      Key: generateImageName(type, slug, format, size),
    }));
  } catch (e) {
    if (e instanceof NotFound || e instanceof NoSuchKey) return null;
    throw e;
  }

  if (etag && object.ETag === etag) {
    return true;
  }

  return getImage(s3, type, slug, format, size);
}

export async function removeImage(
  s3: S3Client,
  type: keyof typeof personalizationOptions,
  slug: string,
  format: CDNStorageParams["formats"][number],
  size: CDNStorageParams["sizes"][number],
) {
  try {
    await s3.send(new DeleteObjectCommand({
      Bucket: BUCKET_NAME,
      Key: generateImageName(type, slug, format, size),
    }));
    return null;
  } catch (e) {
    if (e instanceof NoSuchKey) return null;
    throw e;
  }
}

export async function removeImagesVariants(
  s3: S3Client,
  type: keyof typeof personalizationOptions,
  slug: string
) {
  const requests = generateVariants(type).map(async variant => {
    try {
      await s3.send(new DeleteObjectCommand({
        Bucket: BUCKET_NAME,
        Key: generateImageName(type, slug, variant[1], variant[0]),
      }));
      return null;
    } catch (e) {
      if (e instanceof NoSuchKey) return null; // skip not found errors, possible already removed
      if (e instanceof Error) return e; // don't interrupt other requests
      throw e;
    }
  });

  (await Promise.all(requests)).forEach(e => {
    if (e !== null && e instanceof Error) throw e;
  });
}

export interface GeneratedImage {
  data: Buffer,
  mimetype: string,
  manifest: ManifestEntry
};

export async function generateImageSetManifest(
  originalImage: Buffer,
  type: keyof typeof personalizationOptions
): Promise<GeneratedImage[]> {
  const opts = personalizationOptions[type];
  const image = sharp(originalImage, { animated: opts.animated });
  const metadata = await image.metadata();

  const genArray: Array<Promise<GeneratedImage>> = [];

  opts.sizes.forEach((size: CDNStorageParams["sizes"][number]) => {
    const realSize = size === "original" ? metadata.width
      : size === "half" ? Math.floor(metadata.width / 2)
        : size;

    if (realSize > metadata.width) return;

    opts.formats.forEach((format: CDNStorageParams["formats"][number]) => {
      const realFormat = format === "original" ? metadata.format
        : format;

      const imageTransform = image
        .clone()
        .resize(realSize)
        .toFormat(realFormat, {
          quality: opts.quality
        })
        .toBuffer()
        .then((b): GeneratedImage => ({
          manifest: {
            realFormat, realSize, size, format
          },
          data: b,
          mimetype: `image/${realFormat}`
        }));

      genArray.push(imageTransform);
    });
  });

  return await Promise.all(genArray);
}

export const checkItemExistence = async (
  s3: S3Client,
  type: string,
  slug: string
): Promise<boolean> => {
  if (!Object.hasOwn(personalizationOptions, type)) return false;

  try {
    await s3.send(new HeadObjectCommand({
      Bucket: BUCKET_NAME,
      Key: generateManifestName(type as keyof typeof personalizationOptions, slug)
    }));
  } catch (e) {
    if (e instanceof NotFound || e instanceof NoSuchKey) return false;
    throw e;
  }

  return true;
}
