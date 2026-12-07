import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import type { Pool } from "pg";
import { createClientPool } from "redis";
import {
	ANIME_CACHE_VERSION_KEY,
	ANIME_DETAIL_TTL_SECONDS,
	ANIME_EXTERNAL_SCORE_TTL_SECONDS,
	ANIME_NEGATIVE_TTL_SECONDS,
	animeCacheKeys,
} from "@/api/anime/anime.cache";
import { redisCacheScoreByMalID } from "@/api/anime/score.repo";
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
	"101",
	"202",
	"hikka-1",
	"tt1234567",
	2020,
	24,
	12,
	"pg13",
	"finished",
	"tv",
	true,
	["action"],
];

const animeReturningRow = [
	animeId,
	slug,
	"Назва",
	"Title",
	"Original",
	"Description",
	"Studio",
	"101",
	"202",
	"hikka-1",
	"tt1234567",
	2020,
	24,
	12,
	"pg13",
	"finished",
	"tv",
	true,
	null,
];

type QueryConfig = { text: string; values?: unknown[]; rowMode?: string };
type FakeDb = Pool & { calls: QueryConfig[] };
type FakeDbOptions = { getAnimeByIdRows?: unknown[][] };

function fakeDb(options: FakeDbOptions = {}): FakeDb {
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
				return { rows: options.getAnimeByIdRows ?? [animeRow] };
			case "GetAnimeBySlug":
				return { rows: [animeRow] };
			case "CreateAnime":
			case "UpdateAnimeById":
			case "UpdateAnimeAvailableById":
				return { rows: [animeReturningRow] };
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

	const seedExternalScore = () =>
		redis.set(animeCacheKeys.externalScoreByMalId(101), JSON.stringify(8.1));

	beforeAll(async () => {
		redis.on("error", () => {});
		await redis.connect();
	});

	beforeEach(async () => {
		const keys = await redis.keys("anime:v1:*");
		if (keys.length > 0) await redis.del(keys);
	});

	afterAll(async () => {
		const keys = await redis.keys("anime:v1:*");
		if (keys.length > 0) await redis.del(keys);
		await redis.close();
	});

	test("caches getAnime by id", async () => {
		await seedExternalScore();
		const db = fakeDb();

		const first = await service.getAnime(db, animeId, redis);
		const second = await service.getAnime(db, animeId, redis);

		expect(countCalls(db, "GetAnimeById")).toBe(1);
		expect(second).toEqual(first);
		expect(first).toMatchObject({
			malId: 101,
			anilistId: 202,
			hikkaId: "hikka-1",
			imdbId: "tt1234567",
		});

		const cacheKey = animeCacheKeys.detailById("0", animeId);
		expect(await redis.exists(cacheKey)).toBe(1);
		const ttl = await redis.ttl(cacheKey);
		expect(ttl).toBeGreaterThanOrEqual(Math.floor(ANIME_DETAIL_TTL_SECONDS * 0.9));
		expect(ttl).toBeLessThanOrEqual(Math.ceil(ANIME_DETAIL_TTL_SECONDS * 1.1));
	});

	test("caches getAnimeBySlug separately from id lookups", async () => {
		await seedExternalScore();
		const db = fakeDb();

		await service.getAnime(db, animeId, redis);
		await service.getAnimeBySlug(db, slug, redis);
		await service.getAnimeBySlug(db, slug, redis);

		expect(countCalls(db, "GetAnimeById")).toBe(1);
		expect(countCalls(db, "GetAnimeBySlug")).toBe(1);
		expect(await redis.exists(animeCacheKeys.detailBySlug("0", slug))).toBe(1);
	});

	test("caches listAnimes per query params", async () => {
		await seedExternalScore();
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

	test("negative-caches missing anime details", async () => {
		const db = fakeDb({ getAnimeByIdRows: [] });

		await expect(service.getAnime(db, animeId, redis)).rejects.toThrow();
		await expect(service.getAnime(db, animeId, redis)).rejects.toThrow();

		expect(countCalls(db, "GetAnimeById")).toBe(1);

		const cacheKey = animeCacheKeys.detailById("0", animeId);
		expect(await redis.get(cacheKey)).toBe("null");
		const ttl = await redis.ttl(cacheKey);
		expect(ttl).toBeGreaterThan(0);
		expect(ttl).toBeLessThanOrEqual(Math.ceil(ANIME_NEGATIVE_TTL_SECONDS * 1.1));
	});

	test("falls back to database when redis is unavailable", async () => {
		const db = fakeDb();

		await service.getAnime(db, animeId, undefined);
		await service.getAnime(db, animeId, undefined);

		expect(countCalls(db, "GetAnimeById")).toBe(2);
	});

	test("update bumps the version and invalidates cached entries", async () => {
		await seedExternalScore();
		const db = fakeDb();
		const query = { page: 1, limit: 20 } as const;

		await service.listAnimes(db, query, redis);
		await service.getAnimeBySlug(db, slug, redis);
		const listCalls = countCalls(db, "ListAnimes");
		const slugCalls = countCalls(db, "GetAnimeBySlug");

		await service.updateAnime(db, animeId, { titleEn: "Updated" }, redis);

		expect(await redis.get(ANIME_CACHE_VERSION_KEY)).toBe("1");
		expect(await redis.ttl(ANIME_CACHE_VERSION_KEY)).toBe(-1);

		await service.listAnimes(db, query, redis);
		await service.getAnimeBySlug(db, slug, redis);

		expect(countCalls(db, "ListAnimes")).toBe(listCalls + 1);
		expect(countCalls(db, "GetAnimeBySlug")).toBe(slugCalls + 1);
	});

	test("all anime mutations bump the cache version", async () => {
		await seedExternalScore();
		const db = fakeDb();

		await service.createAnime(db, { slug: "new-anime" }, redis);
		await service.updateAnime(db, animeId, { titleEn: "Updated" }, redis);
		await service.setAnimeCover(db, animeId, redis);
		await service.deleteAnimeCover(db, animeId, redis);
		await service.deleteAnime(db, animeId, redis);

		expect(await redis.get(ANIME_CACHE_VERSION_KEY)).toBe("5");
	});

	test("caches external score with cache-aside", async () => {
		let calls = 0;
		const fetchScore = async () => {
			calls += 1;
			return 8.7;
		};

		const first = await redisCacheScoreByMalID(101, redis, fetchScore);
		const second = await redisCacheScoreByMalID(101, redis, fetchScore);

		expect(first).toBe(8.7);
		expect(second).toBe(8.7);
		expect(calls).toBe(1);

		const cacheKey = animeCacheKeys.externalScoreByMalId(101);
		const ttl = await redis.ttl(cacheKey);
		expect(ttl).toBeGreaterThanOrEqual(
			Math.floor(ANIME_EXTERNAL_SCORE_TTL_SECONDS * 0.9),
		);
		expect(ttl).toBeLessThanOrEqual(
			Math.ceil(ANIME_EXTERNAL_SCORE_TTL_SECONDS * 1.1),
		);
	});

	test("negative-caches missing external score", async () => {
		let calls = 0;
		const fetchScore = async () => {
			calls += 1;
			return null;
		};

		expect(await redisCacheScoreByMalID(102, redis, fetchScore)).toBeNull();
		expect(await redisCacheScoreByMalID(102, redis, fetchScore)).toBeNull();
		expect(calls).toBe(1);

		const cacheKey = animeCacheKeys.externalScoreByMalId(102);
		expect(await redis.get(cacheKey)).toBe("null");
		const ttl = await redis.ttl(cacheKey);
		expect(ttl).toBeGreaterThan(0);
		expect(ttl).toBeLessThanOrEqual(Math.ceil(ANIME_NEGATIVE_TTL_SECONDS * 1.1));
	});

	test("external score falls back to the provider without Redis", async () => {
		let calls = 0;
		const fetchScore = async () => {
			calls += 1;
			return 7.5;
		};

		expect(await redisCacheScoreByMalID(103, undefined, fetchScore)).toBe(7.5);
		expect(await redisCacheScoreByMalID(103, undefined, fetchScore)).toBe(7.5);
		expect(calls).toBe(2);
	});
});
