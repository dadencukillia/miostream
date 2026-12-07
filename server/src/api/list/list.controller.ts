import type { FastifyReply, FastifyRequest } from "fastify";
import type * as dto from "./list.dto";
import * as listService from "./list.service";
import { ListErrors } from "./list.errors";

export const createListUnit = async (
	request: FastifyRequest<{
		Body: dto.CreateListUnitRequestPayloadType;
	}>,
	reply: FastifyReply<{
		Body: dto.CreateListUnitRequestPayloadType;
		Reply: dto.ListUnitResponseType & { ok: true };
	}>
) => {
	const userId = request.auth!.userId;
	const result = await listService.createListUnit(
		request.server.pg,
		userId,
		request.body,
		request.server.redis
	);

	return reply.status(201).send({ ok: true, ...result });
};

export const updateListUnit = async (
	request: FastifyRequest<{
		Params: { animeId: string };
		Body: dto.UpdateListUnitRequestPayloadType;
	}>,
	reply: FastifyReply<{
		Params: { animeId: string };
		Body: dto.UpdateListUnitRequestPayloadType;
		Reply: dto.ListUnitResponseType & { ok: true };
	}>
) => {
	const userId = request.auth!.userId;
	const body = request.body ?? {};
	const hasUpdatableField = [
		"watchedEpisodes",
		"repeatTimes",
		"startedWatching",
		"listUnitStatus",
		"grade",
	].some((key) => body[key as keyof typeof body] !== undefined);
	if (!hasUpdatableField) {
		throw ListErrors.error("list-invalid");
	}

	const result = await listService.updateListUnit(
		request.server.pg,
		userId,
		request.params.animeId,
		request.body,
		request.server.redis
	);

	return reply.status(200).send({ ok: true, ...result });
};

export const deleteListUnit = async (
	request: FastifyRequest<{
		Params: { animeId: string };
	}>,
	reply: FastifyReply<{
		Params: { animeId: string };
		Reply: null;
	}>
) => {
	const userId = request.auth!.userId;

	await listService.deleteListUnit(
		request.server.pg,
		userId,
		request.params.animeId,
		request.server.redis
	);

	return reply.status(200).send({ ok: true });
};

export const getListUnits = async (
	request: FastifyRequest<{
		Params: { userId: string };
		Querystring: dto.GetListUnitsRequestQueriesType;
	}>,
	reply: FastifyReply<{
		Params: { userId: string };
		Querystring: dto.GetListUnitsRequestQueriesType;
		Reply: dto.ListUnitsPageResponseType & { ok: true };
	}>
) => {
	const sort = request.query.sort;
	if (sort !== undefined && !["startedWatching", "grade", "title"].includes(sort)) {
		throw ListErrors.error("list-invalid");
	}

	const result = await listService.getListUnits(
		request.server.pg,
		request.params.userId,
		request.query,
		request.server.redis
	);

	return reply.status(200).send({ ok: true, ...result });
};