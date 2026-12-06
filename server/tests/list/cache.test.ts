import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { createClientPool } from "redis";
import type { Pool } from "pg";
import * as service from "@/api/list/list.service";
import { waitForCacheVersion } from "../cacheHelper";

const userId = "018f23ab-1234-7123-8123-123456789abc";
const otherUserId = "018f23ab-1234-7123-8123-123456789abd";
const animeId = "018f23ab-1234-7123-8123-123456789def";

type Call = { text: string; values: unknown[] };

function fakeDb(): Pool & { calls: Call[] } {
	const calls: Call[] = [];
	const listUnit = [userId, animeId, 3, 1, new Date(2026, 0, 2), "watching", null];
	const listUnitRow = [animeId, "slug", "Назва", "Title", null, 3, 1, new Date(2026, 0, 2), "watching", 4];
	return {
		calls,
		query: async (input: Call) => {
			calls.push(input);
			const name = /^-- name: (\w+)/.exec(input.text)?.[1];
			if (name === "CountListUnits") return { rows: [[21]] };
			if (name === "ListListUnits") return { rows: [listUnitRow] };
			if (name === "GetListUnit") return { rows: [listUnit] };
			if (name === "CreateListUnit") return { rows: [listUnit] };
			if (name === "UpdateListUnit") return { rows: [listUnit] };
			if (name === "DeleteListUnit") return { rows: [[animeId]] };
			throw new Error(`Unexpected query: ${name ?? input.text}`);
		},
	} as unknown as Pool & { calls: Call[] };
}

function countCalls(db: { calls: Call[] }, name: string) {
	return db.calls.filter((call) => call.text.includes(`-- name: ${name}`)).length;
}

describe("list service cache", () => {
	const redis = createClientPool({
		url: `redis://${process.env.REDIS_HOST ?? "localhost:6379"}`,
	});

	beforeAll(async () => {
		redis.on("error", () => {});
		await redis.connect();
	});

	beforeEach(async () => {
		const keys = await redis.keys("cache:list:*");
		if (keys.length > 0) await redis.del(keys);
	});

	afterAll(async () => {
		const keys = await redis.keys("cache:list:*");
		if (keys.length > 0) await redis.del(keys);
		await redis.close();
	});

	test("caches getListUnits by user and query params", async () => {
		const db = fakeDb();
		const query = { page: 1, limit: 20, sort: "startedWatching" } as const;

		const first = await service.getListUnits(db, userId, query, redis);
		const second = await service.getListUnits(db, userId, query, redis);

		expect(countCalls(db, "CountListUnits")).toBe(1);
		expect(countCalls(db, "ListListUnits")).toBe(1);
		expect(second).toEqual(first);
		expect(await redis.exists(`cache:list:user:${userId}:units:v0:all:startedWatching:1:20`)).toBe(1);
	});

	test("uses separate cache entries for different query params", async () => {
		const db = fakeDb();

		await service.getListUnits(db, userId, { page: 1, limit: 20, sort: "startedWatching" }, redis);
		await service.getListUnits(db, userId, { page: 2, limit: 20, sort: "startedWatching" }, redis);
		await service.getListUnits(db, userId, { page: 1, limit: 20, sort: "title" }, redis);
		await service.getListUnits(db, userId, { page: 1, limit: 20, sort: "startedWatching" }, redis);

		expect(countCalls(db, "ListListUnits")).toBe(3);
	});

	test("falls back to database when redis is unavailable", async () => {
		const db = fakeDb();
		const query = { page: 1, limit: 20 } as const;

		await service.getListUnits(db, userId, query, undefined);
		await service.getListUnits(db, userId, query, undefined);

		expect(countCalls(db, "ListListUnits")).toBe(2);
	});

	test("createListUnit bumps user cache version", async () => {
		const db = fakeDb();
		const query = { page: 1, limit: 20 } as const;

		await service.getListUnits(db, userId, query, redis);
		await service.createListUnit(db, userId, { animeId }, redis);

		const version = await waitForCacheVersion(redis, `cache:list:user:${userId}:ver`);
		expect(version).not.toBe("0");
		await service.getListUnits(db, userId, query, redis);
		expect(countCalls(db, "ListListUnits")).toBe(2);
	});

	test("updateListUnit bumps user cache version", async () => {
		const db = fakeDb();
		const query = { page: 1, limit: 20 } as const;

		await service.getListUnits(db, userId, query, redis);
		await service.updateListUnit(db, userId, animeId, { watchedEpisodes: 4 }, redis);

		const version = await waitForCacheVersion(redis, `cache:list:user:${userId}:ver`);
		expect(version).not.toBe("0");
		await service.getListUnits(db, userId, query, redis);
		expect(countCalls(db, "ListListUnits")).toBe(2);
	});

	test("deleteListUnit bumps user cache version", async () => {
		const db = fakeDb();
		const query = { page: 1, limit: 20 } as const;

		await service.getListUnits(db, userId, query, redis);
		await service.deleteListUnit(db, userId, animeId, redis);

		const version = await waitForCacheVersion(redis, `cache:list:user:${userId}:ver`);
		expect(version).not.toBe("0");
		await service.getListUnits(db, userId, query, redis);
		expect(countCalls(db, "ListListUnits")).toBe(2);
	});

	test("cache invalidation is isolated per user", async () => {
		const db = fakeDb();
		const query = { page: 1, limit: 20 } as const;

		await service.getListUnits(db, userId, query, redis);
		await service.getListUnits(db, otherUserId, query, redis);
		expect(countCalls(db, "ListListUnits")).toBe(2);

		await service.createListUnit(db, userId, { animeId }, redis);
		await waitForCacheVersion(redis, `cache:list:user:${userId}:ver`);

		await service.getListUnits(db, userId, query, redis);
		await service.getListUnits(db, otherUserId, query, redis);
		expect(countCalls(db, "ListListUnits")).toBe(3);
	});
});