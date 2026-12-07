import type { RedisClientPoolType } from "redis";

const CACHE_COMMAND_TIMEOUT_MS = 1_000;

const withCacheDeadline = (redis: RedisClientPoolType): RedisClientPoolType =>
    redis.withCommandOptions({
        timeout: CACHE_COMMAND_TIMEOUT_MS,
        rejectInFlight: true,
    });

export type CacheLookup<T> =
    | { hit: true; value: T }
    | { hit: false };

/**
 * Returns the parsed value and whether it was present in Redis. The explicit
 * `hit` flag is needed so a cached `null` (negative cache) can be distinguished
 * from a cache miss.
 */
export async function cacheGetJsonEntry<T>(
    redis: RedisClientPoolType | undefined,
    key: string
): Promise<CacheLookup<T>> {
    if (!redis) return { hit: false };

    try {
        const raw = await withCacheDeadline(redis).get(key);
        if (raw === null) return { hit: false };
        return { hit: true, value: JSON.parse(raw) as T };
    } catch {
        return { hit: false };
    }
}

export async function cacheGetJson<T>(
    redis: RedisClientPoolType | undefined,
    key: string
): Promise<T | null> {
    const entry = await cacheGetJsonEntry<T>(redis, key);
    return entry.hit ? entry.value : null;
}

export function ttlWithJitter(ttlSeconds: number, jitterRatio: number = 0): number {
    if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) return 0;

    const ratio = Math.min(Math.max(jitterRatio, 0), 0.5);
    const delta = ttlSeconds * ratio;
    const jittered = ttlSeconds + (Math.random() * 2 - 1) * delta;

    return Math.max(1, Math.round(jittered));
}

export async function cacheSetJson(
    redis: RedisClientPoolType | undefined,
    key: string,
    value: unknown,
    ttlSeconds: number,
    jitterRatio: number = 0
): Promise<void> {
    if (!redis) return;

    const ttl = ttlWithJitter(ttlSeconds, jitterRatio);
    if (ttl <= 0) return;

    try {
        await withCacheDeadline(redis).set(key, JSON.stringify(value), {
            expiration: { type: "EX", value: ttl },
        });
    } catch {
        // Ignore cache write errors to preserve availability
    }
}

export async function cacheDel(
    redis: RedisClientPoolType | undefined,
    ...keys: string[]
): Promise<void> {
    if (!redis || keys.length === 0) return;

    try {
        await withCacheDeadline(redis).del(keys);
    } catch {
    }
}

// Returns null when the version cannot be read because Redis is unavailable.
export async function cacheGetVersion(
    redis: RedisClientPoolType | undefined,
    key: string
): Promise<string | null> {
    if (!redis) return null;

    try {
        return (await withCacheDeadline(redis).get(key)) ?? "0";
    } catch {
        return null;
    }
}

export async function cacheBumpVersion(
    redis: RedisClientPoolType | undefined,
    key: string,
    ttlSeconds: number = 86_400
): Promise<void> {
    if (!redis) return;

    try {

        await withCacheDeadline(redis).set(key, crypto.randomUUID(), {
            expiration: { type: "EX", value: ttlSeconds },
        });
    } catch {
    }
}
