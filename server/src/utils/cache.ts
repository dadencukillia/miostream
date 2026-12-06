import type { RedisClientPoolType } from "redis";

const CACHE_COMMAND_TIMEOUT_MS = 1_000;

const withCacheDeadline = (redis: RedisClientPoolType): RedisClientPoolType =>
    redis.withCommandOptions({
        timeout: CACHE_COMMAND_TIMEOUT_MS,
        rejectInFlight: true,
    });

export async function cacheGetJson<T>(
    redis: RedisClientPoolType | undefined,
    key: string
): Promise<T | null> {
    if (!redis) return null;

    try {
        const raw = await withCacheDeadline(redis).get(key);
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
        await withCacheDeadline(redis).set(key, JSON.stringify(value), {
            expiration: { type: "EX", value: ttlSeconds },
        });
    } catch {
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