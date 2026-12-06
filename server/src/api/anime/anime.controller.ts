import type { FastifyReply, FastifyRequest } from "fastify";
import sharp from "sharp";
import type {
	AnimeIdRequestParamsType,
	AnimeIdRequestQueriesType,
	AnimeCoverImagePayloadType,
	ListAnimesRequestQueriesType,
	AnimeIdOrSlugRequestParamsType,
	CreateAnimeRequestPayloadType,
	UpdateAnimeRequestPayloadType,
    SearchQueryRequestParamsType,
    AnimeSearchResponseType,
} from "./anime.dto";
import * as animeService from "./anime.service";
import { AnimeErrors } from "./anime.errors";
import { normalizeUuid } from "@utils/uuid";
import { removeAnimeCoverById, setAnimeCoverById } from "@/cdn/anime/anime.repo";

const UUID_RE =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function assertValidId(id: string) {
	if (!id?.trim()) throw AnimeErrors.error("anime-invalid").withMessage("anime ID is required");
	if (!UUID_RE.test(id)) throw AnimeErrors.error("anime-invalid").withMessage("anime ID must be a valid UUID");
}

function assertValidSlug(slug: string) {
	if (!slug?.trim()) throw AnimeErrors.error("anime-invalid").withMessage("slug is required");
	if (slug.length > 200) throw AnimeErrors.error("anime-invalid").withMessage("slug must not exceed 200 characters");
	if (!SLUG_RE.test(slug)) {
		throw AnimeErrors.error("anime-invalid").withMessage("slug must contain only lowercase latin letters, digits and single hyphens");
	}
}

function assertHasTitle(titles: Array<string | null | undefined>) {
	if (!titles.some((title) => (title ?? "").trim().length > 0)) {
		throw AnimeErrors.error("anime-invalid").withMessage("at least one title (title_ua, title_en or title_original) is required");
	}
}

export const listAnimes = async (
	request: FastifyRequest<{ Querystring: ListAnimesRequestQueriesType }>,
	reply: FastifyReply,
) => {
	const result = await animeService.listAnimes(
		request.server.pg,
		request.query,
		request.server.redis,
	);
	return reply.status(200).send({ ok: true, ...result });
};

export const getAnime = async (
	request: FastifyRequest<{ Params: AnimeIdOrSlugRequestParamsType }>,
	reply: FastifyReply,
) => {
	const { identifier } = request.params;
	const normalizedId = normalizeUuid(identifier);
	if (normalizedId) {
		const anime = await animeService.getAnime(
			request.server.pg,
			normalizedId,
			request.server.redis,
		);
		return reply.status(200).send({ ok: true, ...anime });
	}
	assertValidSlug(identifier);
	const anime = await animeService.getAnimeBySlug(
		request.server.pg,
		identifier,
		request.server.redis,
	);
	return reply.status(200).send({ ok: true, ...anime });
};

export const createAnime = async (
	request: FastifyRequest<{ Body: CreateAnimeRequestPayloadType }>,
	reply: FastifyReply<{ Body: CreateAnimeRequestPayloadType }>,
) => {
	assertValidSlug(request.body.slug);
	assertHasTitle([request.body.titleUa, request.body.titleEn, request.body.titleOriginal]);
	const anime = await animeService.createAnime(
		request.server.pg,
		request.body,
		request.server.redis,
	);
	return reply.status(201).send({ ok: true, ...anime });
};

export const updateAnime = async (
	request: FastifyRequest<{
		Params: AnimeIdRequestParamsType;
		Body: UpdateAnimeRequestPayloadType;
	}>,
	reply: FastifyReply,
) => {
	assertValidId(request.params.id);
	if (!request.body || Object.keys(request.body).length === 0) {
		throw AnimeErrors.error("anime-invalid").withMessage("update payload cannot be empty");
	}
	if (request.body.slug !== undefined) assertValidSlug(request.body.slug);
	const existing = await animeService.getAnime(
		request.server.pg,
		request.params.id,
		request.server.redis,
	);
	assertHasTitle([
		request.body.titleUa ?? existing.titleUa,
		request.body.titleEn ?? existing.titleEn,
		request.body.titleOriginal ?? existing.titleOriginal,
	]);
	const anime = await animeService.updateAnime(
		request.server.pg,
		request.params.id,
		request.body,
		request.server.redis,
	);
	return reply.status(200).send({ ok: true, ...anime });
};

export const putAnimeCover = async (
	request: FastifyRequest<{
		Querystring: AnimeIdRequestQueriesType;
		Body: AnimeCoverImagePayloadType;
	}>,
	reply: FastifyReply,
) => {
	const { animeId } = request.query;

	await animeService.getAnime(
		request.server.pg,
		animeId,
		request.server.redis,
	);

	let webpImage: Buffer;
	try {
		webpImage = await sharp(Buffer.from(request.body, "base64"))
			.webp()
			.toBuffer();
	} catch (e) {
		request.log.error(e);
		throw AnimeErrors.error("anime-invalid-image").withDetails(e);
	}

	try {
		await setAnimeCoverById(request.server.s3, animeId, webpImage);
	} catch (e) {
		request.log.error(e);
		throw AnimeErrors.error("anime-cover-storage-unreachable").withDetails(e);
	}

	await animeService.setAnimeCover(
		request.server.pg,
		animeId,
		request.server.redis,
	);
	return reply.status(200).send({ ok: true });
};

export const deleteAnimeCover = async (
	request: FastifyRequest<{ Querystring: AnimeIdRequestQueriesType }>,
	reply: FastifyReply,
) => {
	const { animeId } = request.query;

	await animeService.getAnime(
		request.server.pg,
		animeId,
		request.server.redis,
	);

	try {
		await removeAnimeCoverById(request.server.s3, animeId);
	} catch (e) {
		request.log.error(e);
		throw AnimeErrors.error("anime-cover-storage-unreachable").withDetails(e);
	}

	await animeService.deleteAnimeCover(
		request.server.pg,
		animeId,
		request.server.redis,
	);
	return reply.status(200).send({ ok: true });
};

export const deleteAnime = async (
	request: FastifyRequest<{ Params: AnimeIdRequestParamsType }>,
	reply: FastifyReply,
) => {
	assertValidId(request.params.id);
	await animeService.deleteAnime(
		request.server.pg,
		request.params.id,
		request.server.redis,
	);
	return reply.status(200).send({ ok: true });
};

export const countByStatus = async (
	request: FastifyRequest,
	reply: FastifyReply,
) => {
	const result = await animeService.getAnimesCountByStatus(request.server.pg);
	return reply.status(200).send({ ok: true, items: result });
};

export const studioStats = async (
	request: FastifyRequest,
	reply: FastifyReply,
) => {
	const result = await animeService.getStudioStats(request.server.pg);
	return reply.status(200).send({ ok: true, items: result });
};

export const formatStats = async (
	request: FastifyRequest,
	reply: FastifyReply,
) => {
	const result = await animeService.getFormatStats(request.server.pg);
	return reply.status(200).send({ ok: true, items: result });
};

export const studiosAboveAverage = async (
	request: FastifyRequest,
	reply: FastifyReply,
) => {
	const result = await animeService.getStudiosAboveAverage(request.server.pg);
	return reply.status(200).send({ ok: true, items: result });
};

export const aboveAverageEpisodes = async (
	request: FastifyRequest,
	reply: FastifyReply,
) => {
	const result = await animeService.getAnimesAboveAverageEpisodes(
		request.server.pg,
	);
	return reply.status(200).send({ ok: true, items: result });
};

export const maxEpisodes = async (
	request: FastifyRequest,
	reply: FastifyReply,
) => {
	const result = await animeService.getAnimesWithMaxEpisodes(request.server.pg);
	return reply.status(200).send({ ok: true, items: result });
};

export const searchAnimes = async (
  request: FastifyRequest<{
    Params: SearchQueryRequestParamsType;
    Reply: AnimeSearchResponseType
  }>,
  reply: FastifyReply<{
    Params: SearchQueryRequestParamsType;
    Reply: AnimeSearchResponseType
  }>
) => {
  const REGEX = /\p{C}/gu;
  const query = request.params.query.replace(REGEX, "").trim();

  if (query.length === 0) {
    throw AnimeErrors.error("anime-invalid")
      .withMessage("query is not correct");
  }
  
  const hitItems = await animeService.getAnimesBySearchQuery(
    request.server.pg,
    query
  );

  return reply.send({
    ok: true,
    items: hitItems
  });
}
