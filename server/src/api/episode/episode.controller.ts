import { FastifyReply, FastifyRequest } from "fastify";
import {
  AnimeIdRequestParamsType,
  CreateEpisodeRequestPayloadType,
  CreateEpisodeReturnType,
  DeleteEpisodePreviewReturnType,
  DeleteEpisodeReturnType,
  EpisodeIdRequestParamsType,
  GetEpisodeListReturnType,
  GetEpisodeReturnType,
  PutEpisodeReturnType,
  SetEpisodeAfterRequestParamsType,
  SetEpisodeAfterReturnType,
  UpdateEpisodePreviewRequestPayloadType,
  UpdateEpisodePreviewReturnType,
  UpdateEpisodeRequestPayloadType
} from "./episode.dto";
import * as services from "./services/episode.service";
import * as previewServices from "./services/preview.service";
import { EpisodeErrors } from "./episode.errors";

export const getEpisodesList = async (
  request: FastifyRequest<{
    Params: AnimeIdRequestParamsType;
    Reply: GetEpisodeListReturnType
  }>,
  reply: FastifyReply<{
    Params: AnimeIdRequestParamsType;
    Reply: GetEpisodeListReturnType
  }>
) => {
  const tree = await services.getEpisodesTreeByAnime(
    request.server.pg,
    request.params.animeId,
    request.server.redis
  );
  return reply.send(tree);
};

export const getEpisode = async (
  request: FastifyRequest<{
    Params: EpisodeIdRequestParamsType;
    Reply: GetEpisodeReturnType
  }>,
  reply: FastifyReply<{
    Params: EpisodeIdRequestParamsType;
    Reply: GetEpisodeReturnType
  }>
) => {
  const episode = await services.getEpisodeById(
    request.server.pg,
    request.params.animeId,
    request.params.episodeId.toString(),
    request.server.redis
  );

  return reply.send({
    episodeId: request.params.episodeId.toString(),
    ...episode
  });
};

export const postEpisode = async (
  request: FastifyRequest<{
    Params: AnimeIdRequestParamsType;
    Body: CreateEpisodeRequestPayloadType;
    Reply: CreateEpisodeReturnType
  }>,
  reply: FastifyReply<{
    Params: AnimeIdRequestParamsType;
    Body: CreateEpisodeRequestPayloadType;
    Reply: CreateEpisodeReturnType
  }>
) => {
  if (!["sub", "dub", null].includes(request.body.localizationType)) {
    throw EpisodeErrors.error("invalid-localization-type")
      .withDetails(request.body.localizationType);
  }

  const createdEpisode = await services.safeCreateEpisode(
    request.server.pg,
    {
      ...request.body,
      animeId: request.params.animeId
    },
    request.server.redis
  );
  return reply.status(201).send(createdEpisode);
};

export const setEpisodeAfter = async (
  request: FastifyRequest<{
    Params: SetEpisodeAfterRequestParamsType;
    Reply: SetEpisodeAfterReturnType
  }>,
  reply: FastifyReply<{
    Params: SetEpisodeAfterRequestParamsType;
    Reply: SetEpisodeAfterReturnType
  }>
) => {
  if (request.params.episodeId.toString().trim() === request.params.prevEpisodeId.toString().trim()) {
    throw EpisodeErrors.error("same-previous-episode-id").withDetails(request.params.episodeId);
  }

  const prevEpisodeId = request.params.prevEpisodeId.toString() === "start"
    ? null : request.params.prevEpisodeId.toString();

  await services.safeSetEpisodeAfterEpisode(
    request.server.pg,
    request.params.episodeId.toString(),
    prevEpisodeId,
    request.params.animeId,
    request.server.redis
  );

  const animeList = await services.getEpisodesTreeByAnime(
    request.server.pg,
    request.params.animeId,
    request.server.redis
  );
  return reply.send(animeList);
};

export const putEpisode = async (
  request: FastifyRequest<{
    Params: EpisodeIdRequestParamsType;
    Body: UpdateEpisodeRequestPayloadType;
    Reply: PutEpisodeReturnType
  }>,
  reply: FastifyReply<{
    Params: EpisodeIdRequestParamsType;
    Body: UpdateEpisodeRequestPayloadType;
    Reply: PutEpisodeReturnType
  }>
) => {
  if (!["sub", "dub", null].includes(request.body.newLocalizationType)) {
    throw EpisodeErrors.error("invalid-localization-type")
      .withDetails(request.body.newLocalizationType);
  }

  const updatedEpisode = await services.safePutEpisode(
    request.server.pg,
    {
      ...request.body,
      episodeId: request.params.episodeId.toString(),
      animeId: request.params.animeId
    },
    request.server.redis
  );
  return reply.send(updatedEpisode);
};

export const deleteEpisode = async (
  request: FastifyRequest<{
    Params: EpisodeIdRequestParamsType;
    Reply: DeleteEpisodeReturnType
  }>,
  reply: FastifyReply<{
    Params: EpisodeIdRequestParamsType;
    Reply: DeleteEpisodeReturnType
  }>
) => {
  await services.safeDeleteEpisode(
    request.server.pg,
    request.params.episodeId.toString(),
    request.params.animeId,
    request.server.redis
  );

  return reply.status(204).send(null);
};

// Preview

export const updateEpisodePreview = async (
  request: FastifyRequest<{
    Params: EpisodeIdRequestParamsType;
    Body: UpdateEpisodePreviewRequestPayloadType;
    Reply: UpdateEpisodePreviewReturnType;
  }>,
  reply: FastifyReply<{
    Params: EpisodeIdRequestParamsType;
    Body: UpdateEpisodePreviewRequestPayloadType;
    Reply: UpdateEpisodePreviewReturnType;
  }>
) => {
  const updatedEpisode = await previewServices.updateEpisodePreviewImage(
    request.server.s3,
    request.server.pg,
    request.params.animeId,
    request.params.episodeId.toString(),
    Buffer.from(request.body, "base64")
  );

  return reply.status(200).send(updatedEpisode);
};

export const deleteEpisodePreview = async (
  request: FastifyRequest<{
    Params: EpisodeIdRequestParamsType;
    Reply: DeleteEpisodePreviewReturnType;
  }>,
  reply: FastifyReply<{
    Params: EpisodeIdRequestParamsType;
    Reply: DeleteEpisodePreviewReturnType;
  }>
) => {
  await previewServices.resetEpisodePreview(
    request.server.s3,
    request.server.pg,
    request.params.animeId,
    request.params.episodeId.toString()
  );

  return reply.status(204).send(null);
};
