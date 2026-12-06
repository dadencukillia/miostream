import type { RedisClientPoolType } from "redis";

const POLL_INTERVAL_MS = 10;
const TIMEOUT_MS = 2_000;

/**
 * Waits until a best-effort cache version bump has produced a token.
 * Mutations intentionally do not await invalidation, so tests must observe it.
 */
export async function waitForCacheVersion(
	redis: RedisClientPoolType,
	key: string,
): Promise<string> {
	const deadline = Date.now() + TIMEOUT_MS;

	for (;;) {
		const version = await redis.get(key);
		if (version !== null && version !== "0") {
			return version;
		}
		if (Date.now() >= deadline) {
			throw new Error(`Cache version key "${key}" was not bumped in time`);
		}
		await Bun.sleep(POLL_INTERVAL_MS);
	}
}