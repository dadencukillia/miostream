import type { RedisClientPoolType } from "redis";

export async function cacheGetJson<T>(
    redis: RedisClientPoolType | undefined,
    key: string
): Promise<T | null> {
    if (!redis) return null;

    try {
        const raw = await redis.get(key);
        if (raw === null) return null;
        return JSON.parse(raw) as T;
    } catch {
        return null;
    }
}

export async function cacheSetJson(
    redis: RedisClientPoolType | undefined,
    key: string,
    value: unknown,
    ttlSeconds: number
): Promise<void> {
    if (!redis) return;

    try {
        await redis.set(key, JSON.stringify(value), {
            expiration: { type: "EX", value: ttlSeconds },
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
        await redis.expire(key, ttlSeconds);
    } catch {
        // Ignore cache invalidation errors; TTL bounds staleness
    }
}
