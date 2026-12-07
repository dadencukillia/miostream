-- name: CreateUser :one
INSERT INTO public.users(
    "nickname",
    "full_name",
    "email",
    "password_hash",
    "google_id",
    "timezone"
) VALUES (
    @nickname, 
    @full_name, 
    @email, 
    sqlc.narg('password_hash'),
    sqlc.narg('google_id'),
    coalesce(sqlc.narg('timezone'), 'Europe/Kyiv')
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
    "updated_at";

-- name: GetOrCreateUserByGoogleId :one
WITH inserted AS (
    INSERT INTO public.users(
        "nickname",
        "full_name",
        "email",
        "google_id",
        "timezone"
    ) VALUES (
        @nickname,
        @full_name,
        @email,
        @google_id::text,
        coalesce(sqlc.narg('timezone'), 'Europe/Kyiv')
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
WHERE "google_id" = @google_id::text
    AND NOT EXISTS (SELECT 1 FROM inserted)
LIMIT 1;

-- name: GetUserById :one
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
WHERE "user_id" = @user_id::uuid
LIMIT 1;

-- name: GetUserByEmailOrNickname :one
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
WHERE lower("email") = lower(@identifier::text)
    OR lower("nickname") = lower(@identifier::text)
LIMIT 1;

-- name: GetUserByNickname :one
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
WHERE lower("nickname") = lower(@nickname::text)
LIMIT 1;

-- name: GetUserByEmail :one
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
WHERE lower("email") = lower(@email)
LIMIT 1;

-- name: GetUserByGoogleId :one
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
WHERE "google_id" = @google_id
LIMIT 1;

-- name: GetPasswordHashById :one
SELECT "password_hash"
FROM public.users
WHERE "user_id" = @user_id::uuid
LIMIT 1;

-- name: UpdateUserProfile :one
UPDATE public.users 
SET 
    "nickname"   = COALESCE(sqlc.narg('nickname')::text, nickname),
    "full_name"  = COALESCE(sqlc.narg('full_name')::text, full_name),
    "bio"        = COALESCE(sqlc.narg('bio')::text, bio),
    "timezone"   = COALESCE(sqlc.narg('timezone')::text, timezone),
    "updated_at" = now()
WHERE "user_id" = @user_id::uuid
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
    "updated_at";

-- name: UpdateUserCustomization :one
UPDATE public.users 
SET 
    "profile_frame_slug" = CASE 
        WHEN 'profile_frame_slug' = ANY(sqlc.arg('null_fields')::text[]) THEN NULL
        ELSE COALESCE(sqlc.narg('profile_frame_slug')::text, profile_frame_slug)
    END,
    "profile_background_slug" = CASE 
        WHEN 'profile_background_slug' = ANY(sqlc.arg('null_fields')::text[]) THEN NULL
        ELSE COALESCE(sqlc.narg('profile_background_slug')::text, profile_background_slug)
    END,
    "updated_at" = now()
WHERE "user_id" = @user_id::uuid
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
    "updated_at";

-- name: UpdateUserPassword :one
UPDATE public.users
SET 
    "password_hash" = @password_hash,
    "updated_at"    = now()
WHERE "user_id" = @user_id::uuid
RETURNING "user_id";

-- name: UpdateUserStreak :one
UPDATE public.users
SET 
    "max_streak"        = @max_streak,
    "streak_start_date" = sqlc.narg('streak_start_date'),
    "last_watch_date"   = sqlc.narg('last_watch_date'),
    "updated_at"        = now()
WHERE "user_id" = @user_id::uuid
    AND "max_streak" = @expected_max_streak
    AND "streak_start_date" IS NOT DISTINCT FROM sqlc.narg('expected_streak_start_date')::date
    AND "last_watch_date" IS NOT DISTINCT FROM sqlc.narg('expected_last_watch_date')::date
    AND "timezone" = @expected_timezone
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
    "updated_at";

-- name: UpdateUserStatus :one
UPDATE public.users
SET
    "user_status" = @user_status,
    "updated_at"  = now()
WHERE "user_id" = @user_id::uuid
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
    "updated_at";

-- name: UpdateUserRole :one
UPDATE public.users
SET 
    "user_role"   = @user_role,
    "updated_at"  = now()
WHERE "user_id" = @user_id::uuid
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
    "updated_at";

-- name: DeleteUserById :one
DELETE FROM public.users
WHERE "user_id" = @user_id::uuid
RETURNING "user_id";

-- name: SelectUserById :one
SELECT *
FROM public.users
WHERE "id" = @user_id::uuid
LIMIT 1;

-- name: GetAvatarIdByUserId :one
SELECT avatar_id
FROM public.users
WHERE user_id = $1
LIMIT 1;

-- name: UpdateUserAvatarReturningOld :one
WITH old_vals AS (
  SELECT avatar_id, user_id 
  FROM public.users
  WHERE "user_id" = @user_id::uuid
  FOR UPDATE
) UPDATE public.users u
SET
  "avatar_id" = sqlc.narg('new_avatar_id')::uuid,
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
    u."updated_at";

-- name: GetPublicUserProfileWithStatsById :one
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
    WHERE "user_id" = @user_id::uuid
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
LEFT JOIN genre_stats gs ON gs.user_id = tu.user_id AND gs.rn = 1;

-- name: GetPublicUserProfileWithStatsByNickname :one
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
    WHERE lower("nickname") = lower(@nickname::text)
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
LEFT JOIN genre_stats gs ON gs.user_id = tu.user_id AND gs.rn = 1;

-- name: ClearUsersProfileFrameBySlug :exec
UPDATE public.users
SET
    "profile_frame_slug" = NULL,
    "updated_at" = now()
WHERE "profile_frame_slug" = @slug::text;

-- name: ClearUsersProfileBackgroundBySlug :exec
UPDATE public.users
SET
    "profile_background_slug" = NULL,
    "updated_at" = now()
WHERE "profile_background_slug" = @slug::text;
