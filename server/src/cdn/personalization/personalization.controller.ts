import type { FastifyReply, FastifyRequest } from "fastify";
import "@context";
import type * as dtos from "./personalization.dto";

const CACHE_CONTROL = `public, max-age=${24 * 60 * 60}`; // 1 day

export const getImageController = async (
  request: FastifyRequest<{ Params: dtos.ImageRequestParamsType, Querystring: dtos.GetImageRequestQueriesType, Reply: dtos.GetImageReturnType }>,
  reply: FastifyReply<{ Params: dtos.ImageRequestParamsType, Querystring: dtos.GetImageRequestQueriesType, Reply: dtos.GetImageReturnType }>
) => {
  const { type, slug } = request.params;

  return reply
    .header("content-type", "image/webp")
    .header("cache-control", CACHE_CONTROL)
    .send(Buffer.of());
};

export const putImageController = async (
  request: FastifyRequest<{ Params: dtos.ImageRequestParamsType, Body: dtos.ImageBinaryDataType, Reply: dtos.PutImageReturnType }>,
  reply: FastifyReply<{ Params: dtos.ImageRequestParamsType, Body: dtos.ImageBinaryDataType, Reply: dtos.PutImageReturnType }>
) => {
  const { type, slug } = request.params;

  return reply
    .send({
      ok: false,
      message: "",
      error: "not-implemented"
    });
};

export const deleteImageController = async (
  request: FastifyRequest<{ Params: dtos.ImageRequestParamsType, Reply: dtos.DeleteImageReturnType }>,
  reply: FastifyReply<{ Params: dtos.ImageRequestParamsType, Reply: dtos.DeleteImageReturnType }>
) => {
  const { type, slug } = request.params;

  return reply
    .status(204)
    .send(null);
};
