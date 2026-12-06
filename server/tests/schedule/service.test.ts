import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { createClientPool } from "redis";
import type { Pool } from "pg";
import * as service from "@/api/schedule/schedule.service";
import { waitForCacheVersion } from "../cacheHelper";

const episodeDate = new Date("2026-12-03T10:00:00.000Z");
const scheduleRow = [
    "ep-1", "Episode 1", episodeDate, "anime-1", "anime-slug", "Аніме", "Anime",
    "Anime Original", null, "Studio", "123", null, null, null, 2024, 24, 12,
    "16+", "ongoing", "TV", ["Action"],
];

type FakeDb = Pool & { calls: { text: string }[] };

function fakeDb(rows: unknown[][] = [scheduleRow]): FakeDb {
    const calls: { text: string }[] = [];
    return {
        calls,
        query: async (config: { text: string }) => {
            calls.push({ text: config.text });
            const name = /^-- name: (\w+)/.exec(config.text)?.[1];
            if (name === "GetUpcomingEpisodesByDate") return { rows };
            if (name === "CreateUpcomingEpisode") {
                return { rows: [["ep-2", "anime-1", "Episode 2", episodeDate]] };
            }
            if (name === "UpdateUpcomingEpisode") {
                return { rows: [["ep-1", "anime-1", "Episode 1 updated", episodeDate]] };
            }
            if (name === "DeleteUpcomingEpisode") {
                return { rows: [["ep-1"]] };
            }
            throw new Error(`Unexpected query: ${name ?? config.text}`);
        },
    } as unknown as FakeDb;
}

function getCalls(db: FakeDb, name: string) {
    return db.calls.filter((call) => call.text.includes(`-- name: ${name}`));
}

describe("schedule service cache", () => {
    const redis = createClientPool({
        url: `redis://${process.env.REDIS_HOST ?? "localhost:6379"}`,
    });

    beforeAll(async () => {
        redis.on("error", () => {});
        await redis.connect();
    });

    beforeEach(async () => {
        const keys = await redis.keys("cache:schedule:*");
        if (keys.length > 0) await redis.del(keys);
    });

    afterAll(async () => {
        const keys = await redis.keys("cache:schedule:*");
        if (keys.length > 0) await redis.del(keys);
        await redis.close();
    });

    test("caches getUpcomingEpisodes by date and restores Date objects", async () => {
        const db = fakeDb();
        const query = { date: "2026-12-03" };

        const first = await service.getUpcomingEpisodes(db, query, redis);
        const second = await service.getUpcomingEpisodes(db, query, redis);

        expect(getCalls(db, "GetUpcomingEpisodesByDate")).toHaveLength(1);
        expect(second).toEqual(first);
        expect(second.items[0]?.episodeDate).toBeInstanceOf(Date);
        expect(second.items[0]?.anime.slug).toBe("anime-slug");

        const cacheKey = "cache:schedule:date:2026-12-03:v0";
        expect(await redis.exists(cacheKey)).toBe(1);
        const ttl = await redis.ttl(cacheKey);
        expect(ttl).toBeGreaterThan(0);
        expect(ttl).toBeLessThanOrEqual(300);
    });

    test("uses separate cache entries per date", async () => {
        const db = fakeDb();
        await service.getUpcomingEpisodes(db, { date: "2026-12-03" }, redis);
        await service.getUpcomingEpisodes(db, { date: "2026-12-04" }, redis);
        await service.getUpcomingEpisodes(db, { date: "2026-12-03" }, redis);

        expect(getCalls(db, "GetUpcomingEpisodesByDate")).toHaveLength(2);
    });

    test("falls back to database when redis is unavailable", async () => {
        const db = fakeDb();
        const query = { date: "2026-12-03" };

        await service.getUpcomingEpisodes(db, query, undefined);
        await service.getUpcomingEpisodes(db, query, undefined);

        expect(getCalls(db, "GetUpcomingEpisodesByDate")).toHaveLength(2);
    });

    test("createUpcomingEpisode bumps version and invalidates cached dates", async () => {
        const db = fakeDb();
        const query = { date: "2026-12-03" };

        await service.getUpcomingEpisodes(db, query, redis);
        expect(getCalls(db, "GetUpcomingEpisodesByDate")).toHaveLength(1);

        await service.createUpcomingEpisode(db, {
            animeId: "anime-1",
            episodeName: "Episode 2",
            episodeDate,
        }, redis);

        const version = await waitForCacheVersion(redis, "cache:schedule:ver");
        expect(version).not.toBe("0");
        expect(await redis.ttl("cache:schedule:ver")).toBeGreaterThan(0);

        await service.getUpcomingEpisodes(db, query, redis);
        expect(getCalls(db, "GetUpcomingEpisodesByDate")).toHaveLength(2);
    });

    test("updateUpcomingEpisode bumps version and invalidates cached dates", async () => {
        const db = fakeDb();
        const query = { date: "2026-12-03" };

        await service.getUpcomingEpisodes(db, query, redis);
        await service.updateUpcomingEpisode(db, "ep-1", { episodeName: "Episode 1 updated" }, redis);

        const version = await waitForCacheVersion(redis, "cache:schedule:ver");
        expect(version).not.toBe("0");
        await service.getUpcomingEpisodes(db, query, redis);
        expect(getCalls(db, "GetUpcomingEpisodesByDate")).toHaveLength(2);
    });

    test("deleteUpcomingEpisode bumps version and invalidates cached dates", async () => {
        const db = fakeDb();
        const query = { date: "2026-12-03" };

        await service.getUpcomingEpisodes(db, query, redis);
        await service.deleteUpcomingEpisode(db, "ep-1", redis);

        const version = await waitForCacheVersion(redis, "cache:schedule:ver");
        expect(version).not.toBe("0");
        await service.getUpcomingEpisodes(db, query, redis);
        expect(getCalls(db, "GetUpcomingEpisodesByDate")).toHaveLength(2);
    });
});