import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import { cacheBumpVersion, cacheGetVersion } from "@utils/cache";
import type { RedisClientPoolType } from "redis";
import { createClientPool } from "redis";

describe("cache versioning", () => {
	const redis = createClientPool({
		url: `redis://${process.env.REDIS_HOST ?? "localhost:6379"}`,
	});
	const key = "cache:test:version";

	beforeAll(async () => {
		redis.on("error", () => {});
		await redis.connect();
	});

	beforeEach(async () => {
		await redis.del(key);
	});

	afterAll(async () => {
		await redis.del(key);
		await redis.close();
	});

	test("never reuses a version after the version key expires", async () => {
		await cacheBumpVersion(redis, key, 1);
		const first = await cacheGetVersion(redis, key);

		// The version key can expire while a cached page that references its
		// value is still alive. The next bump must not recreate that value.
		await redis.del(key);
		await cacheBumpVersion(redis, key, 1);
		const second = await cacheGetVersion(redis, key);

		expect(first).not.toBe("0");
		expect(second).not.toBe("0");
		expect(second).not.toBe(first);
	});

	test("returns '0' for a confirmed missing version key", async () => {
		expect(await cacheGetVersion(redis, key)).toBe("0");
	});

	test("signals an unavailable version instead of returning '0'", async () => {
		const failing = {
			withCommandOptions: () => failing,
			get: async () => {
				throw new Error("redis unavailable");
			},
		} as unknown as RedisClientPoolType;

		expect(await cacheGetVersion(failing, key)).toBeNull();
		expect(await cacheGetVersion(undefined, key)).toBeNull();
	});

	test("uses a non-repeating token for each bump", async () => {
		await cacheBumpVersion(redis, key, 60);
		const first = await cacheGetVersion(redis, key);

		await cacheBumpVersion(redis, key, 60);
		const second = await cacheGetVersion(redis, key);

		expect(second).not.toBe(first);
	});
});
