import type { FastifyReply, FastifyRequest } from "fastify";
import "@context";
import { getAnimeCover } from "./anime.service";
import type * as dtos from "./anime.dto";

function matchesIfNoneMatch(header: string | undefined, etag: string | null): boolean {
  if (header?.trim() === "*") return true;
  if (!header || !etag) return false;

  const opaqueTag = etag.replace(/^W\//, "");
  // Commas inside a quoted tag are part of the tag.
  const tags = header.matchAll(/(?:^|,)[ \t]*(?:W\/)?("[\x21\x23-\x7E\x80-\xFF]*")[ \t]*(?=,|$)/g);
  for (const [, tag] of tags) {
    if (tag === opaqueTag) return true;
  }
  return false;
}

export const getAnimeCoverController = async (
  request: FastifyRequest<{ Params: dtos.AnimeIdRequestParamsType }>,
  reply: FastifyReply<{ Params: dtos.AnimeIdRequestParamsType, Reply: dtos.GetAnimeCoverReturnType }>
) => {
  const { animeId } = request.params;

  const { body, etag } = await getAnimeCover(request.server.s3, request.log, animeId);
  if (etag) reply.header("etag", etag);

  if (matchesIfNoneMatch(request.headers["if-none-match"], etag)) {
    return reply
      .code(304)
      .header("cache-control", "public, max-age=3600")
      .send();
  }

  return reply
    .header("content-type", "image/webp")
    .header("cache-control", "public, max-age=3600")
    .send(body);
};
