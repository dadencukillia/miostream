import type { Pool } from "pg";
import type { RedisClientPoolType } from "redis";
import * as usersSqlc from "@sqlc/users_sql";
import * as userLinksSqlc from "@sqlc/user_links_sql";
import { UserErrors } from "../user.errors";
import type * as dto from "../user.dto";
import { hashPassword, verifyPassword } from "@utils/password";
import { generateNickname } from "@utils/nickname";
import { cacheDel, cacheGetJson, cacheSetJson } from "@utils/cache";
import { MS_PER_DAY, parseCalendarDateToUtcMs } from "@utils/time";
import { getTodayUtcMsInTimezone } from "@utils/timezones";
import {
    userTransformAvatarUrl,
    userTransformPublic,
    userTransformStreak
} from "../user.model";

const DB_INVALID_INPUT_CODES: readonly string[] = ["23514", "22P02", "22003", "22001"];
const DB_INVALID_ENUM_CODES: readonly string[] = ["23514", "22P02"];
const NICKNAME_GENERATION_RETRIES = 3;
const USER_CACHE_TTL_SECONDS = 300;

export const userByIdCacheKey = (userId: string): string =>
    `cache:user:id:${userId.trim().toLowerCase()}`;

export const userByNicknameCacheKey = (nickname: string): string =>
    `cache:user:nick:${nickname.trim().toLowerCase()}`;

const userLinksCacheKey = (userId: string): string =>
    `cache:user:links:${userId.trim().toLowerCase()}`;

const cacheUserProfile = async (
    redis: RedisClientPoolType | undefined,
    user: dto.UserType
): Promise<void> => {
    await Promise.all([
        cacheSetJson(redis, userByIdCacheKey(user.userId), user, USER_CACHE_TTL_SECONDS),
        cacheSetJson(redis, userByNicknameCacheKey(user.nickname), user.userId, USER_CACHE_TTL_SECONDS),
    ]);
};

const sanitizeFullName = (rawName?: string): string => {
    const cleaned = (rawName ?? "")
        .replace(/[^\p{L} '\u2019\u02BC.-]/gu, "")
        .replace(/^[^\p{L}]+|[^\p{L}.]+$/gu, "")
        .trim()
        .slice(0, 100);

    return cleaned.length >= 2 ? cleaned : "User";
};

const toLocalCalendarDate = (utcMs: number): Date => {
    const date = new Date(utcMs);
    return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
};

const STREAK_CREDIT_MAX_ATTEMPTS = 5;

export const createUser = async (
    client: Pool,
    data: dto.CreateUserRequestPayloadType,
    redis?: RedisClientPoolType
): Promise<dto.UserType> => {
    const passwordHash = data.password ? await hashPassword(data.password) : null;

    let user;
    try {
        user = await usersSqlc.createUser(client, {
            nickname: data.nickname,
            fullName: data.fullName,
            email: data.email,
            passwordHash: passwordHash,
            googleId: data.googleId ?? null,
            timezone: data.timezone ?? null
        });
    } catch (e: any) {
        if (e?.code === "23505") {
            const constraint = e?.constraint ?? "";
            if (constraint.includes("nickname")) {
                throw UserErrors.error("user-nickname-already-taken").withDetails(e);
            }
            if (constraint.includes("email")) {
                throw UserErrors.error("user-email-already-taken").withDetails(e);
            }
            if (constraint.includes("google_id")) {
                throw UserErrors.error("user-google-id-already-taken").withDetails(e);
            }
            throw UserErrors.error("user-already-exists").withDetails(e);
        }
        if (DB_INVALID_INPUT_CODES.includes(e?.code)) {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!user) throw UserErrors.error("user-db-error");

    const transformed = userTransformAvatarUrl(userTransformStreak(user));
    await cacheUserProfile(redis, transformed);
    return transformed;
};

export const getOrCreateUserByGoogleId = async (
    client: Pool,
    data: dto.GetOrCreateGoogleUserType
): Promise<dto.UserType> => {
    const fullName = sanitizeFullName(data.fullName);

    for (let attempt = 0; attempt < NICKNAME_GENERATION_RETRIES; attempt++) {
        try {
            const user = await usersSqlc.getOrCreateUserByGoogleId(client, {
                nickname: generateNickname(),
                fullName,
                email: data.email,
                googleId: data.googleId,
                timezone: data.timezone ?? null,
            });

            if (!user) throw UserErrors.error("user-db-error");
            return userTransformAvatarUrl(userTransformStreak(user));
        } catch (e: any) {
            if (e?.code === "23505") {
                const constraint = e?.constraint ?? "";
                if (constraint.includes("nickname")) {
                    if (attempt < NICKNAME_GENERATION_RETRIES - 1) continue;
                    throw UserErrors.error("user-nickname-already-taken").withDetails(e);
                }
                if (constraint.includes("email")) {
                    throw UserErrors.error("user-email-already-taken").withDetails(e);
                }
                if (constraint.includes("google_id")) {
                    throw UserErrors.error("user-google-id-already-taken").withDetails(e);
                }
                throw UserErrors.error("user-already-exists").withDetails(e);
            }
            if (DB_INVALID_INPUT_CODES.includes(e?.code)) {
                throw UserErrors.error("user-db-invalid-error").withDetails(e);
            }
            if (e?.slug) throw e;
            throw UserErrors.error("user-db-error").withDetails(e);
        }
    }

    throw UserErrors.error("user-db-error");
};

export const getUserById = async (
    client: Pool,
    userId: string,
    redis?: RedisClientPoolType
): Promise<dto.UserType> => {
    const cached = await cacheGetJson<dto.UserType>(redis, userByIdCacheKey(userId));
    if (cached) return cached;

    let user;
    try {
        user = await usersSqlc.getUserById(client, { userId });
    } catch (e: any) {
        if (e?.code === "22P02") {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!user) throw UserErrors.error("user-not-found");

    const transformed = userTransformAvatarUrl(userTransformStreak(user));
    await cacheUserProfile(redis, transformed);
    return transformed;
};

export const getUserByNickname = async (
    client: Pool,
    nickname: string,
    redis?: RedisClientPoolType
): Promise<dto.UserType> => {
    const normalizedNick = nickname.trim().toLowerCase();
    const nickKey = userByNicknameCacheKey(normalizedNick);
    const cachedUserId = await cacheGetJson<string>(redis, nickKey);

    if (cachedUserId) {
        try {
            const cachedUser = await getUserById(client, cachedUserId, redis);
            if (cachedUser.nickname.toLowerCase() === normalizedNick) {
                return cachedUser;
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

    let user;
    try {
        user = await usersSqlc.getUserByNickname(client, { nickname });
    } catch (e: any) {
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!user) throw UserErrors.error("user-not-found");

    const transformed = userTransformAvatarUrl(userTransformStreak(user));
    await cacheUserProfile(redis, transformed);
    return transformed;
};

export const getPublicUserById = async (
    client: Pool,
    userId: string,
    redis?: RedisClientPoolType
): Promise<dto.PublicUserType> => {
    const user = await getUserById(client, userId, redis);
    return userTransformPublic(user);
};

export const getPublicUserByNickname = async (
    client: Pool,
    nickname: string,
    redis?: RedisClientPoolType
): Promise<dto.PublicUserType> => {
    const user = await getUserByNickname(client, nickname, redis);
    return userTransformPublic(user);
};

// TODO(auth): move getUserByEmail/getUserByGoogleId to an auth module; keep email/googleId out of client-facing errors.
export const getUserByEmail = async (client: Pool, email: string) => {
    let user;
    try {
        user = await usersSqlc.getUserByEmail(client, { email });
    } catch (e) {
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!user) throw UserErrors.error("user-not-found");
    return user;
};

export const getUserByGoogleId = async (client: Pool, googleId: string) => {
    let user;
    try {
        user = await usersSqlc.getUserByGoogleId(client, { googleId });
    } catch (e) {
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!user) throw UserErrors.error("user-not-found");
    return user;
};

export const getUserForLogin = async (
    client: Pool,
    identifier: string
): Promise<{ user: dto.UserType; passwordHash: string | null }> => {
    let user;
    try {
        user = await usersSqlc.getUserByEmailOrNickname(client, { identifier });
    } catch (e) {
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!user) {
        throw UserErrors.error("user-not-found");
    }

    const { passwordHash, ...userFields } = user;
    return {
        user: userTransformAvatarUrl(userTransformStreak(userFields)),
        passwordHash,
    };
};

export const deleteUserById = async (
    client: Pool,
    userId: string,
    redis?: RedisClientPoolType
) => {
    const cachedUser = await cacheGetJson<dto.UserType>(redis, userByIdCacheKey(userId));

    let deleted;
    try {
        deleted = await usersSqlc.deleteUserById(client, { userId });
    } catch (e: any) {
        if (e?.code === "22P02") {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!deleted) throw UserErrors.error("user-not-found");

    const keysToInvalidate = [userByIdCacheKey(userId), userLinksCacheKey(userId)];
    if (cachedUser?.nickname) {
        keysToInvalidate.push(userByNicknameCacheKey(cachedUser.nickname));
    }
    await cacheDel(redis, ...keysToInvalidate);
};

export const updateUserProfile = async (
    client: Pool,
    userId: string,
    data: dto.UpdateUserProfileRequestPayloadType,
    redis?: RedisClientPoolType
): Promise<dto.UserType> => {
    if (!data || Object.keys(data).length === 0) {
        throw UserErrors.error("user-invalid").withMessage("Update payload cannot be empty");
    }

    const previousCached = await cacheGetJson<dto.UserType>(redis, userByIdCacheKey(userId));

    let user;
    try {
        user = await usersSqlc.updateUserProfile(client, {
            userId: userId,
            nickname: data.nickname ?? null,
            fullName: data.fullName ?? null,
            bio: data.bio ?? null,
            timezone: data.timezone ?? null
        });
    } catch (e: any) {
        if (e?.code === "23505") {
            const constraint = e?.constraint ?? "";
            if (constraint.includes("nickname")) {
                throw UserErrors.error("user-nickname-already-taken").withDetails(e);
            }
            throw UserErrors.error("user-already-exists").withDetails(e);
        }
        if (DB_INVALID_INPUT_CODES.includes(e?.code)) {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!user) throw UserErrors.error("user-not-found");

    const transformed = userTransformAvatarUrl(userTransformStreak(user));
    if (previousCached?.nickname && previousCached.nickname.toLowerCase() !== transformed.nickname.toLowerCase()) {
        await cacheDel(redis, userByNicknameCacheKey(previousCached.nickname));
    }
    await cacheUserProfile(redis, transformed);
    return transformed;
};

export const creditUserStreak = async (client: Pool, userId: string): Promise<dto.UserType> => {
    // The streak update is conditional on the values read, so retry if another
    // request changed the row between the read and write.
    for (let attempt = 0; attempt < STREAK_CREDIT_MAX_ATTEMPTS; attempt++) {
        let user: usersSqlc.GetUserByIdRow | null;
        try {
            user = await usersSqlc.getUserById(client, { userId });
        } catch (e: any) {
            if (e?.code === "22P02") {
                throw UserErrors.error("user-db-invalid-error").withDetails(e);
            }
            throw UserErrors.error("user-db-error").withDetails(e);
        }

        if (!user) throw UserErrors.error("user-not-found");

        const todayUtcMs = getTodayUtcMsInTimezone(user.timezone);
        const lastWatchUtcMs = user.lastWatchDate ? parseCalendarDateToUtcMs(user.lastWatchDate) : null;
        const streakStartUtcMs = user.streakStartDate ? parseCalendarDateToUtcMs(user.streakStartDate) : null;
        const daysSinceLastWatch = lastWatchUtcMs === null
            ? null
            : Math.round((todayUtcMs - lastWatchUtcMs) / MS_PER_DAY);

        if (daysSinceLastWatch !== null && daysSinceLastWatch < 0) {
            return userTransformAvatarUrl(userTransformStreak(user));
        }
        if (daysSinceLastWatch === 0 && streakStartUtcMs !== null) {
            return userTransformAvatarUrl(userTransformStreak(user));
        }

        const nextStartUtcMs = daysSinceLastWatch === 1
            ? streakStartUtcMs ?? lastWatchUtcMs ?? todayUtcMs
            : todayUtcMs;
        const nextStreak = Math.max(
            1,
            Math.round((todayUtcMs - nextStartUtcMs) / MS_PER_DAY) + 1
        );
        const nextMaxStreak = Math.max(user.maxStreak, nextStreak);

        let updated: usersSqlc.UpdateUserStreakRow | null;
        try {
            updated = await usersSqlc.updateUserStreak(client, {
                userId,
                maxStreak: nextMaxStreak,
                streakStartDate: toLocalCalendarDate(nextStartUtcMs),
                lastWatchDate: toLocalCalendarDate(todayUtcMs),
                expectedMaxStreak: user.maxStreak,
                expectedStreakStartDate: user.streakStartDate,
                expectedLastWatchDate: user.lastWatchDate,
                expectedTimezone: user.timezone,
            });
        } catch (e: any) {
            if (DB_INVALID_INPUT_CODES.includes(e?.code)) {
                throw UserErrors.error("user-db-invalid-error").withDetails(e);
            }
            throw UserErrors.error("user-db-error").withDetails(e);
        }

        if (updated) return userTransformAvatarUrl(userTransformStreak(updated));
    }

    throw UserErrors.error("user-db-error").withMessage("streak update conflict");
};

export const updateUserCustomization = async (
    client: Pool,
    userId: string,
    data: dto.UpdateUserCustomizationRequestPayloadType,
    redis?: RedisClientPoolType
): Promise<dto.UserType> => {
    const nullFields: string[] = [];
    if (data.profileFrameUrl === null) nullFields.push("profile_frame_url");
    if (data.profileBackgroundUrl === null) nullFields.push("profile_background_url");

    let user;
    try {
        user = await usersSqlc.updateUserCustomization(client, {
            userId,
            nullFields,
            profileFrameUrl: data.profileFrameUrl ?? null,
            profileBackgroundUrl: data.profileBackgroundUrl ?? null
        });
    } catch (e: any) {
        if (DB_INVALID_INPUT_CODES.includes(e?.code)) {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!user) throw UserErrors.error("user-not-found");

    const transformed = userTransformAvatarUrl(userTransformStreak(user));
    await cacheUserProfile(redis, transformed);
    return transformed;
};

export const updateUserPassword = async (
    client: Pool,
    userId: string,
    data: dto.UpdateUserPasswordRequestPayloadType,
    redis?: RedisClientPoolType
) => {
    let user;
    try {
        user = await usersSqlc.getPasswordHashById(client, { userId });
    } catch (e: any) {
        if (e?.code === "22P02") {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!user) throw UserErrors.error("user-not-found");
    if (!user.passwordHash) throw UserErrors.error("user-db-data-not-found");

    const isMatch = await verifyPassword(data.oldPassword, user.passwordHash);
    if (!isMatch) throw UserErrors.error("user-invalid");

    const hashedPassword = await hashPassword(data.newPassword);

    let updated;
    try {
        updated = await usersSqlc.updateUserPassword(client, {
            userId: userId,
            passwordHash: hashedPassword
        });
    } catch (e: any) {
        if (e?.code === "22P02") {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!updated) throw UserErrors.error("user-not-found");

    await cacheDel(redis, userByIdCacheKey(userId));
};

export const updateUserStatus = async (
    client: Pool,
    userId: string,
    status: dto.UserStatusType,
    redis?: RedisClientPoolType
): Promise<dto.UserType> => {
    let user;
    try {
        user = await usersSqlc.updateUserStatus(client, {
            userId: userId,
            userStatus: status
        });
    } catch (e: any) {
        if (DB_INVALID_ENUM_CODES.includes(e?.code)) {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!user) throw UserErrors.error("user-not-found");

    const transformed = userTransformAvatarUrl(userTransformStreak(user));
    await cacheUserProfile(redis, transformed);
    return transformed;
};

// TODO(admin): add check of last-admin rule.
export const updateUserRole = async (
    client: Pool,
    userId: string,
    role: dto.UserRoleType,
    redis?: RedisClientPoolType
): Promise<dto.UserType> => {
    let user;
    try {
        user = await usersSqlc.updateUserRole(client, {
            userId: userId,
            userRole: role
        });
    } catch (e: any) {
        if (DB_INVALID_ENUM_CODES.includes(e?.code)) {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!user) throw UserErrors.error("user-not-found");

    const transformed = userTransformAvatarUrl(userTransformStreak(user));
    await cacheUserProfile(redis, transformed);
    return transformed;
};

export const createUserLink = async (
    client: Pool,
    userId: string,
    url: string,
    redis?: RedisClientPoolType
) => {
    let link;
    try {
        link = await userLinksSqlc.createUserLink(client, {
            userId: userId,
            userLinkUrl: url
        });
    } catch (e: any) {
        if (e?.code === "23505") {
            throw UserErrors.error("user-link-already-exists").withDetails(e);
        }
        if (e?.code === "23503") {
            const constraint = e?.constraint ?? "";
            if (constraint.includes("user_id")) {
                throw UserErrors.error("user-not-found").withDetails(e);
            }
            throw UserErrors.error("user-db-data-not-found").withDetails(e);
        }
        if (DB_INVALID_INPUT_CODES.includes(e?.code)) {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!link) throw UserErrors.error("user-db-error");

    await cacheDel(redis, userLinksCacheKey(userId));
    return link;
};

export const listUserLinksByUserId = async (
    client: Pool,
    userId: string,
    redis?: RedisClientPoolType
) => {
    const key = userLinksCacheKey(userId);
    const cached = await cacheGetJson<userLinksSqlc.ListUserLinksByUserIdRow[]>(redis, key);
    if (cached) return cached;

    let links: userLinksSqlc.ListUserLinksByUserIdRow[];
    try {
        links = await userLinksSqlc.listUserLinksByUserId(client, { userId });
    } catch (e: any) {
        if (e?.code === "22P02") {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    await cacheSetJson(redis, key, links, USER_CACHE_TTL_SECONDS);
    return links;
};

export const updateUserLink = async (
    client: Pool,
    userId: string,
    linkId: string | number | bigint,
    url: string,
    redis?: RedisClientPoolType
) => {
    let link;
    try {
        link = await userLinksSqlc.updateUserLink(client, {
            userId: userId,
            userLinkId: String(linkId),
            userLinkUrl: url
        });
    } catch (e: any) {
        if (e?.code === "23505") {
            throw UserErrors.error("user-link-already-exists").withDetails(e);
        }
        if (DB_INVALID_INPUT_CODES.includes(e?.code)) {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!link) throw UserErrors.error("user-link-not-found");

    await cacheDel(redis, userLinksCacheKey(userId));
    return link;
};

export const deleteUserLinkById = async (
    client: Pool,
    userId: string,
    linkId: string | number | bigint,
    redis?: RedisClientPoolType
) => {
    let deleted;
    try {
        deleted = await userLinksSqlc.deleteUserLink(client, { userId, userLinkId: String(linkId) });
    } catch (e: any) {
        if (e?.code === "22P02") {
            throw UserErrors.error("user-db-invalid-error").withDetails(e);
        }
        throw UserErrors.error("user-db-error").withDetails(e);
    }

    if (!deleted) throw UserErrors.error("user-link-not-found");

    await cacheDel(redis, userLinksCacheKey(userId));
};
