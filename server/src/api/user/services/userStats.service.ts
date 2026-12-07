import type { Pool } from "pg";
import type { RedisClientPoolType } from "redis";
import * as usersSqlc from "@sqlc/users_sql";
import { cacheDel, cacheGetJson, cacheSetJson } from "@utils/cache";
import { UserErrors } from "../user.errors";
import type * as dto from "../user.dto";
import {
    userTransformAvatarUrl,
    userTransformStreak,
    userTransformStats
} from "../user.model";

const USER_STATS_CACHE_TTL_SECONDS = 60;

export const userStatsByIdCacheKey = (userId: string): string =>
    `cache:user:stats:id:${userId.trim().toLowerCase()}`;

const userStatsByNicknameCacheKey = (nickname: string): string =>
    `cache:user:stats:nick:${nickname.trim().toLowerCase()}`;

const cacheUserStats = async (
    redis: RedisClientPoolType | undefined,
    profile: dto.PublicUserWithStatsType
): Promise<void> => {
    await Promise.all([
        cacheSetJson(redis, userStatsByIdCacheKey(profile.userId), profile, USER_STATS_CACHE_TTL_SECONDS),
        cacheSetJson(redis, userStatsByNicknameCacheKey(profile.nickname), profile.userId, USER_STATS_CACHE_TTL_SECONDS),
    ]);
};

export const getPublicUserStatsById = async (
    client: Pool,
    userId: string,
    redis?: RedisClientPoolType
): Promise<dto.PublicUserWithStatsType> => {
    const cached = await cacheGetJson<dto.PublicUserWithStatsType>(redis, userStatsByIdCacheKey(userId));
    if (cached) return cached;

    let row: usersSqlc.GetPublicUserProfileWithStatsByIdRow | null;
    try {
        row = await usersSqlc.getPublicUserProfileWithStatsById(client, { userId });
    } catch (e: any) {
        if (e?.code === "22P02") {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!row) throw UserErrors.error("user-not-found");

    const transformed = userTransformAvatarUrl(userTransformStreak(userTransformStats(row)));
    await cacheUserStats(redis, transformed);
    return transformed;
};

export const getPublicUserStatsByNickname = async (
    client: Pool,
    nickname: string,
    redis?: RedisClientPoolType
): Promise<dto.PublicUserWithStatsType> => {
    const normalizedNick = nickname.trim().toLowerCase();
    const nickKey = userStatsByNicknameCacheKey(normalizedNick);
    const cachedUserId = await cacheGetJson<string>(redis, nickKey);

    if (cachedUserId) {
        try {
            const cachedProfile = await getPublicUserStatsById(client, cachedUserId, redis);
            if (cachedProfile.nickname.toLowerCase() === normalizedNick) {
                return cachedProfile;
            }
            await cacheDel(redis, nickKey);
        } catch (e: any) {
            if (e?.slug === "user-not-found") {
                await cacheDel(redis, nickKey);
            } else {
                throw e;
            }
        }
    }

    let row: usersSqlc.GetPublicUserProfileWithStatsByNicknameRow | null;
    try {
        row = await usersSqlc.getPublicUserProfileWithStatsByNickname(client, { nickname });
    } catch (e: any) {
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!row) throw UserErrors.error("user-not-found");

    const transformed = userTransformAvatarUrl(userTransformStreak(userTransformStats(row)));
    await cacheUserStats(redis, transformed);
    return transformed;
};
