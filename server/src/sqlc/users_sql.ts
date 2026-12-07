import { QueryArrayConfig, QueryArrayResult } from "pg";

interface Client {
    query: (config: QueryArrayConfig) => Promise<QueryArrayResult>;
}

export const createUserQuery = `-- name: CreateUser :one
INSERT INTO public.users(
    "nickname",
    "full_name",
    "email",
    "password_hash",
    "google_id",
    "timezone"
) VALUES (
    $1, 
    $2, 
    $3, 
    $4,
    $5,
    coalesce($6, 'Europe/Kyiv')
)
RETURNING 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"`;

export interface CreateUserArgs {
    nickname: string;
    fullName: string;
    email: string;
    passwordHash: string | null;
    googleId: string | null;
    timezone: string | null;
}

export interface CreateUserRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function createUser(client: Client, args: CreateUserArgs): Promise<CreateUserRow | null> {
    const result = await client.query({
        text: createUserQuery,
        values: [args.nickname, args.fullName, args.email, args.passwordHash, args.googleId, args.timezone],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        maxStreak: row[6],
        timezone: row[7],
        streakStartDate: row[8],
        lastWatchDate: row[9],
        profileFrameSlug: row[10],
        profileBackgroundSlug: row[11],
        userRole: row[12],
        userStatus: row[13],
        createdAt: row[14],
        updatedAt: row[15]
    };
}

export const getOrCreateUserByGoogleIdQuery = `-- name: GetOrCreateUserByGoogleId :one
WITH inserted AS (
    INSERT INTO public.users(
        "nickname",
        "full_name",
        "email",
        "google_id",
        "timezone"
    ) VALUES (
        $1,
        $2,
        $3,
        $4::text,
        coalesce($5, 'Europe/Kyiv')
    )
    ON CONFLICT ("google_id") DO NOTHING
    RETURNING 
        "user_id",
        "nickname",
        "full_name",
        "email",
        "bio",
        "avatar_id",
        "max_streak",
        "timezone",
        "streak_start_date",
        "last_watch_date",
        "profile_frame_slug",
        "profile_background_slug",
        "user_role",
        "user_status",
        "created_at",
        "updated_at"
)
SELECT 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"
FROM inserted
UNION ALL
SELECT 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"
FROM public.users
WHERE "google_id" = $4::text
    AND NOT EXISTS (SELECT 1 FROM inserted)
LIMIT 1`;

export interface GetOrCreateUserByGoogleIdArgs {
    nickname: string;
    fullName: string;
    email: string;
    googleId: string;
    timezone: string | null;
}

export interface GetOrCreateUserByGoogleIdRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function getOrCreateUserByGoogleId(client: Client, args: GetOrCreateUserByGoogleIdArgs): Promise<GetOrCreateUserByGoogleIdRow | null> {
    const result = await client.query({
        text: getOrCreateUserByGoogleIdQuery,
        values: [args.nickname, args.fullName, args.email, args.googleId, args.timezone],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        maxStreak: row[6],
        timezone: row[7],
        streakStartDate: row[8],
        lastWatchDate: row[9],
        profileFrameSlug: row[10],
        profileBackgroundSlug: row[11],
        userRole: row[12],
        userStatus: row[13],
        createdAt: row[14],
        updatedAt: row[15]
    };
}

export const getUserByIdQuery = `-- name: GetUserById :one
SELECT 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"
FROM public.users
WHERE "user_id" = $1::uuid
LIMIT 1`;

export interface GetUserByIdArgs {
    userId: string;
}

export interface GetUserByIdRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function getUserById(client: Client, args: GetUserByIdArgs): Promise<GetUserByIdRow | null> {
    const result = await client.query({
        text: getUserByIdQuery,
        values: [args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        maxStreak: row[6],
        timezone: row[7],
        streakStartDate: row[8],
        lastWatchDate: row[9],
        profileFrameSlug: row[10],
        profileBackgroundSlug: row[11],
        userRole: row[12],
        userStatus: row[13],
        createdAt: row[14],
        updatedAt: row[15]
    };
}

export const getUserByEmailOrNicknameQuery = `-- name: GetUserByEmailOrNickname :one
SELECT 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "password_hash",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"
FROM public.users
WHERE lower("email") = lower($1::text)
    OR lower("nickname") = lower($1::text)
LIMIT 1`;

export interface GetUserByEmailOrNicknameArgs {
    identifier: string;
}

export interface GetUserByEmailOrNicknameRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    passwordHash: string | null;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function getUserByEmailOrNickname(client: Client, args: GetUserByEmailOrNicknameArgs): Promise<GetUserByEmailOrNicknameRow | null> {
    const result = await client.query({
        text: getUserByEmailOrNicknameQuery,
        values: [args.identifier],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        passwordHash: row[4],
        bio: row[5],
        avatarId: row[6],
        maxStreak: row[7],
        timezone: row[8],
        streakStartDate: row[9],
        lastWatchDate: row[10],
        profileFrameSlug: row[11],
        profileBackgroundSlug: row[12],
        userRole: row[13],
        userStatus: row[14],
        createdAt: row[15],
        updatedAt: row[16]
    };
}

export const getUserByNicknameQuery = `-- name: GetUserByNickname :one
SELECT 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"
FROM public.users
WHERE lower("nickname") = lower($1::text)
LIMIT 1`;

export interface GetUserByNicknameArgs {
    nickname: string;
}

export interface GetUserByNicknameRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function getUserByNickname(client: Client, args: GetUserByNicknameArgs): Promise<GetUserByNicknameRow | null> {
    const result = await client.query({
        text: getUserByNicknameQuery,
        values: [args.nickname],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        maxStreak: row[6],
        timezone: row[7],
        streakStartDate: row[8],
        lastWatchDate: row[9],
        profileFrameSlug: row[10],
        profileBackgroundSlug: row[11],
        userRole: row[12],
        userStatus: row[13],
        createdAt: row[14],
        updatedAt: row[15]
    };
}

export const getUserByEmailQuery = `-- name: GetUserByEmail :one
SELECT 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"
FROM public.users
WHERE lower("email") = lower($1)
LIMIT 1`;

export interface GetUserByEmailArgs {
    email: string;
}

export interface GetUserByEmailRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function getUserByEmail(client: Client, args: GetUserByEmailArgs): Promise<GetUserByEmailRow | null> {
    const result = await client.query({
        text: getUserByEmailQuery,
        values: [args.email],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        maxStreak: row[6],
        timezone: row[7],
        streakStartDate: row[8],
        lastWatchDate: row[9],
        profileFrameSlug: row[10],
        profileBackgroundSlug: row[11],
        userRole: row[12],
        userStatus: row[13],
        createdAt: row[14],
        updatedAt: row[15]
    };
}

export const getUserByGoogleIdQuery = `-- name: GetUserByGoogleId :one
SELECT 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"
FROM public.users
WHERE "google_id" = $1
LIMIT 1`;

export interface GetUserByGoogleIdArgs {
    googleId: string | null;
}

export interface GetUserByGoogleIdRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function getUserByGoogleId(client: Client, args: GetUserByGoogleIdArgs): Promise<GetUserByGoogleIdRow | null> {
    const result = await client.query({
        text: getUserByGoogleIdQuery,
        values: [args.googleId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        maxStreak: row[6],
        timezone: row[7],
        streakStartDate: row[8],
        lastWatchDate: row[9],
        profileFrameSlug: row[10],
        profileBackgroundSlug: row[11],
        userRole: row[12],
        userStatus: row[13],
        createdAt: row[14],
        updatedAt: row[15]
    };
}

export const getPasswordHashByIdQuery = `-- name: GetPasswordHashById :one
SELECT "password_hash"
FROM public.users
WHERE "user_id" = $1::uuid
LIMIT 1`;

export interface GetPasswordHashByIdArgs {
    userId: string;
}

export interface GetPasswordHashByIdRow {
    passwordHash: string | null;
}

export async function getPasswordHashById(client: Client, args: GetPasswordHashByIdArgs): Promise<GetPasswordHashByIdRow | null> {
    const result = await client.query({
        text: getPasswordHashByIdQuery,
        values: [args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        passwordHash: row[0]
    };
}

export const updateUserProfileQuery = `-- name: UpdateUserProfile :one
UPDATE public.users 
SET 
    "nickname"   = COALESCE($1::text, nickname),
    "full_name"  = COALESCE($2::text, full_name),
    "bio"        = COALESCE($3::text, bio),
    "timezone"   = COALESCE($4::text, timezone),
    "updated_at" = now()
WHERE "user_id" = $5::uuid
RETURNING 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"`;

export interface UpdateUserProfileArgs {
    nickname: string | null;
    fullName: string | null;
    bio: string | null;
    timezone: string | null;
    userId: string;
}

export interface UpdateUserProfileRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function updateUserProfile(client: Client, args: UpdateUserProfileArgs): Promise<UpdateUserProfileRow | null> {
    const result = await client.query({
        text: updateUserProfileQuery,
        values: [args.nickname, args.fullName, args.bio, args.timezone, args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        maxStreak: row[6],
        timezone: row[7],
        streakStartDate: row[8],
        lastWatchDate: row[9],
        profileFrameSlug: row[10],
        profileBackgroundSlug: row[11],
        userRole: row[12],
        userStatus: row[13],
        createdAt: row[14],
        updatedAt: row[15]
    };
}

export const updateUserCustomizationQuery = `-- name: UpdateUserCustomization :one
UPDATE public.users 
SET 
    "profile_frame_slug" = CASE 
        WHEN 'profile_frame_slug' = ANY($1::text[]) THEN NULL
        ELSE COALESCE($2::text, profile_frame_slug)
    END,
    "profile_background_slug" = CASE 
        WHEN 'profile_background_slug' = ANY($1::text[]) THEN NULL
        ELSE COALESCE($3::text, profile_background_slug)
    END,
    "updated_at" = now()
WHERE "user_id" = $4::uuid
RETURNING 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"`;

export interface UpdateUserCustomizationArgs {
    nullFields: string[];
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userId: string;
}

export interface UpdateUserCustomizationRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function updateUserCustomization(client: Client, args: UpdateUserCustomizationArgs): Promise<UpdateUserCustomizationRow | null> {
    const result = await client.query({
        text: updateUserCustomizationQuery,
        values: [args.nullFields, args.profileFrameSlug, args.profileBackgroundSlug, args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        maxStreak: row[6],
        timezone: row[7],
        streakStartDate: row[8],
        lastWatchDate: row[9],
        profileFrameSlug: row[10],
        profileBackgroundSlug: row[11],
        userRole: row[12],
        userStatus: row[13],
        createdAt: row[14],
        updatedAt: row[15]
    };
}

export const updateUserPasswordQuery = `-- name: UpdateUserPassword :one
UPDATE public.users
SET 
    "password_hash" = $1,
    "updated_at"    = now()
WHERE "user_id" = $2::uuid
RETURNING "user_id"`;

export interface UpdateUserPasswordArgs {
    passwordHash: string | null;
    userId: string;
}

export interface UpdateUserPasswordRow {
    userId: string;
}

export async function updateUserPassword(client: Client, args: UpdateUserPasswordArgs): Promise<UpdateUserPasswordRow | null> {
    const result = await client.query({
        text: updateUserPasswordQuery,
        values: [args.passwordHash, args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0]
    };
}

export const updateUserStreakQuery = `-- name: UpdateUserStreak :one
UPDATE public.users
SET 
    "max_streak"        = $1,
    "streak_start_date" = $2,
    "last_watch_date"   = $3,
    "updated_at"        = now()
WHERE "user_id" = $4::uuid
    AND "max_streak" = $5
    AND "streak_start_date" IS NOT DISTINCT FROM $6::date
    AND "last_watch_date" IS NOT DISTINCT FROM $7::date
    AND "timezone" = $8
RETURNING 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"`;

export interface UpdateUserStreakArgs {
    maxStreak: number;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    userId: string;
    expectedMaxStreak: number;
    expectedStreakStartDate: Date | null;
    expectedLastWatchDate: Date | null;
    expectedTimezone: string;
}

export interface UpdateUserStreakRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function updateUserStreak(client: Client, args: UpdateUserStreakArgs): Promise<UpdateUserStreakRow | null> {
    const result = await client.query({
        text: updateUserStreakQuery,
        values: [args.maxStreak, args.streakStartDate, args.lastWatchDate, args.userId, args.expectedMaxStreak, args.expectedStreakStartDate, args.expectedLastWatchDate, args.expectedTimezone],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        maxStreak: row[6],
        timezone: row[7],
        streakStartDate: row[8],
        lastWatchDate: row[9],
        profileFrameSlug: row[10],
        profileBackgroundSlug: row[11],
        userRole: row[12],
        userStatus: row[13],
        createdAt: row[14],
        updatedAt: row[15]
    };
}

export const updateUserStatusQuery = `-- name: UpdateUserStatus :one
UPDATE public.users
SET
    "user_status" = $1,
    "updated_at"  = now()
WHERE "user_id" = $2::uuid
RETURNING 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"`;

export interface UpdateUserStatusArgs {
    userStatus: string;
    userId: string;
}

export interface UpdateUserStatusRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function updateUserStatus(client: Client, args: UpdateUserStatusArgs): Promise<UpdateUserStatusRow | null> {
    const result = await client.query({
        text: updateUserStatusQuery,
        values: [args.userStatus, args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        maxStreak: row[6],
        timezone: row[7],
        streakStartDate: row[8],
        lastWatchDate: row[9],
        profileFrameSlug: row[10],
        profileBackgroundSlug: row[11],
        userRole: row[12],
        userStatus: row[13],
        createdAt: row[14],
        updatedAt: row[15]
    };
}

export const updateUserRoleQuery = `-- name: UpdateUserRole :one
UPDATE public.users
SET 
    "user_role"   = $1,
    "updated_at"  = now()
WHERE "user_id" = $2::uuid
RETURNING 
    "user_id",
    "nickname",
    "full_name",
    "email",
    "bio",
    "avatar_id",
    "max_streak",
    "timezone",
    "streak_start_date",
    "last_watch_date",
    "profile_frame_slug",
    "profile_background_slug",
    "user_role",
    "user_status",
    "created_at",
    "updated_at"`;

export interface UpdateUserRoleArgs {
    userRole: string;
    userId: string;
}

export interface UpdateUserRoleRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function updateUserRole(client: Client, args: UpdateUserRoleArgs): Promise<UpdateUserRoleRow | null> {
    const result = await client.query({
        text: updateUserRoleQuery,
        values: [args.userRole, args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        maxStreak: row[6],
        timezone: row[7],
        streakStartDate: row[8],
        lastWatchDate: row[9],
        profileFrameSlug: row[10],
        profileBackgroundSlug: row[11],
        userRole: row[12],
        userStatus: row[13],
        createdAt: row[14],
        updatedAt: row[15]
    };
}

export const deleteUserByIdQuery = `-- name: DeleteUserById :one
DELETE FROM public.users
WHERE "user_id" = $1::uuid
RETURNING "user_id"`;

export interface DeleteUserByIdArgs {
    userId: string;
}

export interface DeleteUserByIdRow {
    userId: string;
}

export async function deleteUserById(client: Client, args: DeleteUserByIdArgs): Promise<DeleteUserByIdRow | null> {
    const result = await client.query({
        text: deleteUserByIdQuery,
        values: [args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0]
    };
}

export const selectUserByIdQuery = `-- name: SelectUserById :one
SELECT user_id, nickname, full_name, email, google_id, bio, password_hash, max_streak, timezone, streak_start_date, last_watch_date, user_role, user_status, created_at, updated_at, avatar_id, profile_frame_slug, profile_background_slug
FROM public.users
WHERE "id" = $1::uuid
LIMIT 1`;

export interface SelectUserByIdArgs {
    userId: string;
}

export interface SelectUserByIdRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    googleId: string | null;
    bio: string;
    passwordHash: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
    avatarId: string | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
}

export async function selectUserById(client: Client, args: SelectUserByIdArgs): Promise<SelectUserByIdRow | null> {
    const result = await client.query({
        text: selectUserByIdQuery,
        values: [args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        googleId: row[4],
        bio: row[5],
        passwordHash: row[6],
        maxStreak: row[7],
        timezone: row[8],
        streakStartDate: row[9],
        lastWatchDate: row[10],
        userRole: row[11],
        userStatus: row[12],
        createdAt: row[13],
        updatedAt: row[14],
        avatarId: row[15],
        profileFrameSlug: row[16],
        profileBackgroundSlug: row[17]
    };
}

export const getAvatarIdByUserIdQuery = `-- name: GetAvatarIdByUserId :one
SELECT avatar_id
FROM public.users
WHERE user_id = $1
LIMIT 1`;

export interface GetAvatarIdByUserIdArgs {
    userId: string;
}

export interface GetAvatarIdByUserIdRow {
    avatarId: string | null;
}

export async function getAvatarIdByUserId(client: Client, args: GetAvatarIdByUserIdArgs): Promise<GetAvatarIdByUserIdRow | null> {
    const result = await client.query({
        text: getAvatarIdByUserIdQuery,
        values: [args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        avatarId: row[0]
    };
}

export const updateUserAvatarReturningOldQuery = `-- name: UpdateUserAvatarReturningOld :one
WITH old_vals AS (
  SELECT avatar_id, user_id 
  FROM public.users
  WHERE "user_id" = $2::uuid
  FOR UPDATE
) UPDATE public.users u
SET
  "avatar_id" = $1::uuid,
  "updated_at" = now()
FROM old_vals o
WHERE u.user_id = o.user_id
RETURNING
    o."user_id",
    u."nickname",
    u."full_name",
    u."email",
    u."bio",
    u."avatar_id",
    o."avatar_id" AS old_avatar_id,
    u."max_streak",
    u."timezone",
    u."streak_start_date",
    u."last_watch_date",
    u."profile_frame_slug",
    u."profile_background_slug",
    u."user_role",
    u."user_status",
    u."created_at",
    u."updated_at"`;

export interface UpdateUserAvatarReturningOldArgs {
    newAvatarId: string | null;
    userId: string;
}

export interface UpdateUserAvatarReturningOldRow {
    userId: string;
    nickname: string;
    fullName: string;
    email: string;
    bio: string;
    avatarId: string | null;
    oldAvatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function updateUserAvatarReturningOld(client: Client, args: UpdateUserAvatarReturningOldArgs): Promise<UpdateUserAvatarReturningOldRow | null> {
    const result = await client.query({
        text: updateUserAvatarReturningOldQuery,
        values: [args.newAvatarId, args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        email: row[3],
        bio: row[4],
        avatarId: row[5],
        oldAvatarId: row[6],
        maxStreak: row[7],
        timezone: row[8],
        streakStartDate: row[9],
        lastWatchDate: row[10],
        profileFrameSlug: row[11],
        profileBackgroundSlug: row[12],
        userRole: row[13],
        userStatus: row[14],
        createdAt: row[15],
        updatedAt: row[16]
    };
}

export const getPublicUserProfileWithStatsByIdQuery = `-- name: GetPublicUserProfileWithStatsById :one
WITH target_user AS (
    SELECT
        "user_id",
        "nickname",
        "full_name",
        "bio",
        "avatar_id",
        "max_streak",
        "timezone",
        "streak_start_date",
        "last_watch_date",
        "profile_frame_slug",
        "profile_background_slug",
        "user_role",
        "user_status",
        "created_at",
        "updated_at"
    FROM public.users
    WHERE "user_id" = $1::uuid
    LIMIT 1
),
list_stats AS (
    SELECT
        lu.user_id,
        count(*) FILTER (WHERE lu.list_unit_status = 'finished')::int AS finished_anime_count,
        count(*) FILTER (WHERE lu.list_unit_status = 'watching')::int AS watching_anime_count,
        count(*) FILTER (WHERE lu.list_unit_status = 'delayed')::int AS delayed_anime_count,
        count(*) FILTER (WHERE lu.list_unit_status = 'dropped')::int AS dropped_anime_count,
        coalesce(sum(lu.watched_episodes), 0)::int AS watched_episodes_count,
        coalesce(sum(lu.watched_episodes * a.avg_episode_duration), 0)::int AS watched_minutes_estimate,
        count(lu.grade)::int AS rated_anime_count,
        round(avg(lu.grade)::numeric, 2)::float8 AS avg_grade
    FROM target_user tu
    INNER JOIN public.anime_list_units lu ON lu.user_id = tu.user_id
    LEFT JOIN public.animes a ON a.anime_id = lu.anime_id
    GROUP BY lu.user_id
),
comment_stats AS (
    SELECT
        c.author_id AS user_id,
        count(*)::int AS comments_count,
        count(DISTINCT c.anime_id)::int AS commented_animes_count
    FROM target_user tu
    INNER JOIN public.comments c ON c.author_id = tu.user_id
    GROUP BY c.author_id
),
genre_stats AS (
    SELECT
        lu.user_id,
        g.genre_type::text AS favorite_genre,
        row_number() OVER (
            PARTITION BY lu.user_id
            ORDER BY count(*) DESC, g.genre_type ASC
        ) AS rn
    FROM target_user tu
    INNER JOIN public.anime_list_units lu ON lu.user_id = tu.user_id
    INNER JOIN public.genres g ON g.anime_id = lu.anime_id
    WHERE lu.list_unit_status IN ('finished', 'watching')
    GROUP BY lu.user_id, g.genre_type
)
SELECT
    tu."user_id",
    tu."nickname",
    tu."full_name",
    tu."bio",
    tu."avatar_id",
    tu."max_streak",
    tu."timezone",
    tu."streak_start_date",
    tu."last_watch_date",
    tu."profile_frame_slug",
    tu."profile_background_slug",
    tu."user_role",
    tu."user_status",
    tu."created_at",
    tu."updated_at",
    coalesce(ls.finished_anime_count, 0)::int AS finished_anime_count,
    coalesce(ls.watching_anime_count, 0)::int AS watching_anime_count,
    coalesce(ls.delayed_anime_count, 0)::int AS delayed_anime_count,
    coalesce(ls.dropped_anime_count, 0)::int AS dropped_anime_count,
    coalesce(ls.watched_episodes_count, 0)::int AS watched_episodes_count,
    coalesce(ls.watched_minutes_estimate, 0)::int AS watched_minutes_estimate,
    coalesce(ls.rated_anime_count, 0)::int AS rated_anime_count,
    ls.avg_grade,
    coalesce(cs.comments_count, 0)::int AS comments_count,
    coalesce(cs.commented_animes_count, 0)::int AS commented_animes_count,
    gs.favorite_genre
FROM target_user tu
LEFT JOIN list_stats ls ON ls.user_id = tu.user_id
LEFT JOIN comment_stats cs ON cs.user_id = tu.user_id
LEFT JOIN genre_stats gs ON gs.user_id = tu.user_id AND gs.rn = 1`;

export interface GetPublicUserProfileWithStatsByIdArgs {
    userId: string;
}

export interface GetPublicUserProfileWithStatsByIdRow {
    userId: string;
    nickname: string;
    fullName: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
    finishedAnimeCount: number;
    watchingAnimeCount: number;
    delayedAnimeCount: number;
    droppedAnimeCount: number;
    watchedEpisodesCount: number;
    watchedMinutesEstimate: number;
    ratedAnimeCount: number;
    avgGrade: number | null;
    commentsCount: number;
    commentedAnimesCount: number;
    favoriteGenre: string | null;
}

export async function getPublicUserProfileWithStatsById(client: Client, args: GetPublicUserProfileWithStatsByIdArgs): Promise<GetPublicUserProfileWithStatsByIdRow | null> {
    const result = await client.query({
        text: getPublicUserProfileWithStatsByIdQuery,
        values: [args.userId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        bio: row[3],
        avatarId: row[4],
        maxStreak: row[5],
        timezone: row[6],
        streakStartDate: row[7],
        lastWatchDate: row[8],
        profileFrameSlug: row[9],
        profileBackgroundSlug: row[10],
        userRole: row[11],
        userStatus: row[12],
        createdAt: row[13],
        updatedAt: row[14],
        finishedAnimeCount: row[15],
        watchingAnimeCount: row[16],
        delayedAnimeCount: row[17],
        droppedAnimeCount: row[18],
        watchedEpisodesCount: row[19],
        watchedMinutesEstimate: row[20],
        ratedAnimeCount: row[21],
        avgGrade: row[22],
        commentsCount: row[23],
        commentedAnimesCount: row[24],
        favoriteGenre: row[25]
    };
}

export const getPublicUserProfileWithStatsByNicknameQuery = `-- name: GetPublicUserProfileWithStatsByNickname :one
WITH target_user AS (
    SELECT
        "user_id",
        "nickname",
        "full_name",
        "bio",
        "avatar_id",
        "max_streak",
        "timezone",
        "streak_start_date",
        "last_watch_date",
        "profile_frame_slug",
        "profile_background_slug",
        "user_role",
        "user_status",
        "created_at",
        "updated_at"
    FROM public.users
    WHERE lower("nickname") = lower($1::text)
    LIMIT 1
),
list_stats AS (
    SELECT
        lu.user_id,
        count(*) FILTER (WHERE lu.list_unit_status = 'finished')::int AS finished_anime_count,
        count(*) FILTER (WHERE lu.list_unit_status = 'watching')::int AS watching_anime_count,
        count(*) FILTER (WHERE lu.list_unit_status = 'delayed')::int AS delayed_anime_count,
        count(*) FILTER (WHERE lu.list_unit_status = 'dropped')::int AS dropped_anime_count,
        coalesce(sum(lu.watched_episodes), 0)::int AS watched_episodes_count,
        coalesce(sum(lu.watched_episodes * a.avg_episode_duration), 0)::int AS watched_minutes_estimate,
        count(lu.grade)::int AS rated_anime_count,
        round(avg(lu.grade)::numeric, 2)::float8 AS avg_grade
    FROM target_user tu
    INNER JOIN public.anime_list_units lu ON lu.user_id = tu.user_id
    LEFT JOIN public.animes a ON a.anime_id = lu.anime_id
    GROUP BY lu.user_id
),
comment_stats AS (
    SELECT
        c.author_id AS user_id,
        count(*)::int AS comments_count,
        count(DISTINCT c.anime_id)::int AS commented_animes_count
    FROM target_user tu
    INNER JOIN public.comments c ON c.author_id = tu.user_id
    GROUP BY c.author_id
),
genre_stats AS (
    SELECT
        lu.user_id,
        g.genre_type::text AS favorite_genre,
        row_number() OVER (
            PARTITION BY lu.user_id
            ORDER BY count(*) DESC, g.genre_type ASC
        ) AS rn
    FROM target_user tu
    INNER JOIN public.anime_list_units lu ON lu.user_id = tu.user_id
    INNER JOIN public.genres g ON g.anime_id = lu.anime_id
    WHERE lu.list_unit_status IN ('finished', 'watching')
    GROUP BY lu.user_id, g.genre_type
)
SELECT
    tu."user_id",
    tu."nickname",
    tu."full_name",
    tu."bio",
    tu."avatar_id",
    tu."max_streak",
    tu."timezone",
    tu."streak_start_date",
    tu."last_watch_date",
    tu."profile_frame_slug",
    tu."profile_background_slug",
    tu."user_role",
    tu."user_status",
    tu."created_at",
    tu."updated_at",
    coalesce(ls.finished_anime_count, 0)::int AS finished_anime_count,
    coalesce(ls.watching_anime_count, 0)::int AS watching_anime_count,
    coalesce(ls.delayed_anime_count, 0)::int AS delayed_anime_count,
    coalesce(ls.dropped_anime_count, 0)::int AS dropped_anime_count,
    coalesce(ls.watched_episodes_count, 0)::int AS watched_episodes_count,
    coalesce(ls.watched_minutes_estimate, 0)::int AS watched_minutes_estimate,
    coalesce(ls.rated_anime_count, 0)::int AS rated_anime_count,
    ls.avg_grade,
    coalesce(cs.comments_count, 0)::int AS comments_count,
    coalesce(cs.commented_animes_count, 0)::int AS commented_animes_count,
    gs.favorite_genre
FROM target_user tu
LEFT JOIN list_stats ls ON ls.user_id = tu.user_id
LEFT JOIN comment_stats cs ON cs.user_id = tu.user_id
LEFT JOIN genre_stats gs ON gs.user_id = tu.user_id AND gs.rn = 1`;

export interface GetPublicUserProfileWithStatsByNicknameArgs {
    nickname: string;
}

export interface GetPublicUserProfileWithStatsByNicknameRow {
    userId: string;
    nickname: string;
    fullName: string;
    bio: string;
    avatarId: string | null;
    maxStreak: number;
    timezone: string;
    streakStartDate: Date | null;
    lastWatchDate: Date | null;
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
    userRole: string;
    userStatus: string;
    createdAt: Date;
    updatedAt: Date;
    finishedAnimeCount: number;
    watchingAnimeCount: number;
    delayedAnimeCount: number;
    droppedAnimeCount: number;
    watchedEpisodesCount: number;
    watchedMinutesEstimate: number;
    ratedAnimeCount: number;
    avgGrade: number | null;
    commentsCount: number;
    commentedAnimesCount: number;
    favoriteGenre: string | null;
}

export async function getPublicUserProfileWithStatsByNickname(client: Client, args: GetPublicUserProfileWithStatsByNicknameArgs): Promise<GetPublicUserProfileWithStatsByNicknameRow | null> {
    const result = await client.query({
        text: getPublicUserProfileWithStatsByNicknameQuery,
        values: [args.nickname],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        userId: row[0],
        nickname: row[1],
        fullName: row[2],
        bio: row[3],
        avatarId: row[4],
        maxStreak: row[5],
        timezone: row[6],
        streakStartDate: row[7],
        lastWatchDate: row[8],
        profileFrameSlug: row[9],
        profileBackgroundSlug: row[10],
        userRole: row[11],
        userStatus: row[12],
        createdAt: row[13],
        updatedAt: row[14],
        finishedAnimeCount: row[15],
        watchingAnimeCount: row[16],
        delayedAnimeCount: row[17],
        droppedAnimeCount: row[18],
        watchedEpisodesCount: row[19],
        watchedMinutesEstimate: row[20],
        ratedAnimeCount: row[21],
        avgGrade: row[22],
        commentsCount: row[23],
        commentedAnimesCount: row[24],
        favoriteGenre: row[25]
    };
}

export const clearUsersProfileFrameBySlugQuery = `-- name: ClearUsersProfileFrameBySlug :exec
UPDATE public.users
SET
    "profile_frame_slug" = NULL,
    "updated_at" = now()
WHERE "profile_frame_slug" = $1::text`;

export interface ClearUsersProfileFrameBySlugArgs {
    slug: string;
}

export async function clearUsersProfileFrameBySlug(client: Client, args: ClearUsersProfileFrameBySlugArgs): Promise<void> {
    await client.query({
        text: clearUsersProfileFrameBySlugQuery,
        values: [args.slug],
        rowMode: "array"
    });
}

export const clearUsersProfileBackgroundBySlugQuery = `-- name: ClearUsersProfileBackgroundBySlug :exec
UPDATE public.users
SET
    "profile_background_slug" = NULL,
    "updated_at" = now()
WHERE "profile_background_slug" = $1::text`;

export interface ClearUsersProfileBackgroundBySlugArgs {
    slug: string;
}

export async function clearUsersProfileBackgroundBySlug(client: Client, args: ClearUsersProfileBackgroundBySlugArgs): Promise<void> {
    await client.query({
        text: clearUsersProfileBackgroundBySlugQuery,
        values: [args.slug],
        rowMode: "array"
    });
}

