import type { RedisClientPoolType } from "redis";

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
        const raw = await redis.get(key);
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
        await redis.set(key, JSON.stringify(value), {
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
        await redis.del(keys);
    } catch {
        // Ignore cache invalidation errors; TTL bounds staleness
    }
}

export async function cacheGetVersion(
    redis: RedisClientPoolType | undefined,
    key: string
): Promise<string> {
    if (!redis) return "0";

    try {
        return (await redis.get(key)) ?? "0";
    } catch {
        return "0";
    }
}

export async function cacheBumpVersion(
    redis: RedisClientPoolType | undefined,
    key: string,
    ttlSeconds: number = 86_400
): Promise<void> {
    if (!redis) return;

    try {
        await redis.incr(key);
    } catch {
    }
}
