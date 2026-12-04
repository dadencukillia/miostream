import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import type { Pool } from "pg";
import { createClientPool } from "redis";
import * as service from "@/api/anime/anime.service";

const animeId = "018f23ab-1234-7123-8123-123456789abc";
const slug = "cache-anime";

const animeRow = [
	animeId,
	slug,
	"Назва",
	"Title",
	"Original",
	"Description",
	null,
	"Studio",
	8.5,
	2020,
	24,
	12,
	"pg13",
	"finished",
	"tv",
	true,
	["action"],
];

type QueryConfig = { text: string; values?: unknown[]; rowMode?: string };
type FakeDb = Pool & { calls: QueryConfig[] };

function fakeDb(): FakeDb {
	const calls: QueryConfig[] = [];

	const query = async (input: QueryConfig | string) => {
		const config = typeof input === "string" ? { text: input } : input;
		calls.push(config);

		const name = /^-- name: (\w+)/.exec(config.text)?.[1];

		switch (name) {
			case "ListAnimes":
				return { rows: [animeRow] };
			case "CountAnimes":
				return { rows: [[1]] };
			case "GetAnimeById":
			case "GetAnimeBySlug":
			case "CreateAnime":
			case "UpdateAnimeById":
			case "UpdateAnimeAvailableById":
				return { rows: [animeRow] };
			case "CreateAnimeGenres":
			case "DeleteAnimeGenres":
			case "AddHTTPOutbox":
				return { rows: [] };
			default:
				if (config.text === "BEGIN" || config.text === "COMMIT" || config.text === "ROLLBACK") {
					return { rows: [] };
				}
				throw new Error(`Unexpected query: ${name ?? config.text}`);
		}
	};

	const client = {
		query,
		release: () => {},
	};

	return {
		calls,
		query,
		connect: async () => client,
	} as unknown as FakeDb;
}

function countCalls(db: FakeDb, name: string) {
	return db.calls.filter((call) => call.text.includes(`-- name: ${name}`)).length;
}

describe("anime service cache", () => {
	const redis = createClientPool({
		url: `redis://${process.env.REDIS_HOST ?? "localhost:6379"}`,
	});

	beforeAll(async () => {
		redis.on("error", () => {});
		await redis.connect();
	});

	beforeEach(async () => {
		const keys = await redis.keys("cache:anime:*");
		if (keys.length > 0) await redis.del(keys);
	});

	afterAll(async () => {
		const keys = await redis.keys("cache:anime:*");
		if (keys.length > 0) await redis.del(keys);
		await redis.close();
	});

	test("caches getAnime by id", async () => {
		const db = fakeDb();

		const first = await service.getAnime(db, animeId, redis);
		const second = await service.getAnime(db, animeId, redis);

		expect(countCalls(db, "GetAnimeById")).toBe(1);
		expect(second).toEqual(first);

		const cacheKey = `cache:anime:id:${animeId}:v0`;
		expect(await redis.exists(cacheKey)).toBe(1);
		const ttl = await redis.ttl(cacheKey);
		expect(ttl).toBeGreaterThan(0);
		expect(ttl).toBeLessThanOrEqual(300);
	});

	test("caches getAnimeBySlug separately from id lookups", async () => {
		const db = fakeDb();

		await service.getAnime(db, animeId, redis);
		await service.getAnimeBySlug(db, slug, redis);
		await service.getAnimeBySlug(db, slug, redis);

		expect(countCalls(db, "GetAnimeById")).toBe(1);
		expect(countCalls(db, "GetAnimeBySlug")).toBe(1);
		expect(await redis.exists(`cache:anime:slug:${slug}:v0`)).toBe(1);
	});

	test("caches listAnimes per query params", async () => {
		const db = fakeDb();
		const firstQuery = { page: 1, limit: 20, sort: "newest" } as const;
		const secondQuery = { page: 1, limit: 20, sort: "title" } as const;

		const first = await service.listAnimes(db, firstQuery, redis);
		await service.listAnimes(db, firstQuery, redis);
		await service.listAnimes(db, secondQuery, redis);
		const last = await service.listAnimes(db, firstQuery, redis);

		expect(countCalls(db, "ListAnimes")).toBe(2);
		expect(countCalls(db, "CountAnimes")).toBe(2);
		expect(last).toEqual(first);
	});

	test("falls back to database when redis is unavailable", async () => {
		const db = fakeDb();

		await service.getAnime(db, animeId, undefined);
		await service.getAnime(db, animeId, undefined);

		expect(countCalls(db, "GetAnimeById")).toBe(2);
	});

	test("update bumps the version and invalidates cached entries", async () => {
		const db = fakeDb();
		const query = { page: 1, limit: 20 } as const;

		await service.listAnimes(db, query, redis);
		await service.getAnimeBySlug(db, slug, redis);
		const listCalls = countCalls(db, "ListAnimes");
		const slugCalls = countCalls(db, "GetAnimeBySlug");

		await service.updateAnime(db, animeId, { titleEn: "Updated" }, redis);

		expect(await redis.get("cache:anime:ver")).toBe("1");
		expect(await redis.ttl("cache:anime:ver")).toBeGreaterThan(0);

		await service.listAnimes(db, query, redis);
		await service.getAnimeBySlug(db, slug, redis);

		expect(countCalls(db, "ListAnimes")).toBe(listCalls + 1);
		expect(countCalls(db, "GetAnimeBySlug")).toBe(slugCalls + 1);
	});

	test("all anime mutations bump the cache version", async () => {
		const db = fakeDb();

		await service.createAnime(db, { slug: "new-anime" }, redis);
		await service.updateAnime(db, animeId, { titleEn: "Updated" }, redis);
		await service.setAnimeCover(db, animeId, redis);
		await service.deleteAnimeCover(db, animeId, redis);
		await service.deleteAnime(db, animeId, redis);

		expect(await redis.get("cache:anime:ver")).toBe("5");
	});
});
