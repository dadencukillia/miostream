import { QueryArrayConfig, QueryArrayResult } from "pg";

interface Client {
    query: (config: QueryArrayConfig) => Promise<QueryArrayResult>;
}

export const createAnimeQuery = `-- name: CreateAnime :one
INSERT INTO public.animes (
    slug,
    title_ua,
    title_en,
    title_original,
    anime_description,
    cover_id,
    production_studio,
    mal_id,
    anilist_id,
    hikka_id,
    imdb_id,
    score,
    year_released,
    avg_episode_duration,
    episodes_count,
    age_restriction,
    anime_status,
    anime_format,
    available
) VALUES (
    $1::text,
    $2::text,
    $3::text,
    $4::text,
    $5::text,
    $6::uuid,
    $7::text,
    $8::bigint,
    $9::bigint,
    $10::text,
    $11::text,
    $12::real,
    $13::smallint,
    $14::smallint,
    $15::smallint,
    $16::mpaa_rating_enum,
    $17::anime_status_enum,
    $18::anime_format_enum,
    $19::boolean
)
RETURNING anime_id, slug, title_ua, title_en, title_original, anime_description, production_studio, mal_id, anilist_id, hikka_id, imdb_id, year_released, avg_episode_duration, episodes_count, age_restriction, anime_status, anime_format, available, cover_id, score`;

export interface CreateAnimeArgs {
    slug: string;
    titleUa: string;
    titleEn: string;
    titleOriginal: string;
    animeDescription: string;
    coverId: string | null;
    productionStudio: string;
    malId: string | null;
    anilistId: string | null;
    hikkaId: string | null;
    imdbId: string | null;
    score: number | null;
    yearReleased: number | null;
    avgEpisodeDuration: number;
    episodesCount: number;
    ageRestriction: string | null;
    animeStatus: string | null;
    animeFormat: string;
    available: boolean;
}

export interface CreateAnimeRow {
    animeId: string;
    slug: string;
    titleUa: string;
    titleEn: string;
    titleOriginal: string;
    animeDescription: string;
    productionStudio: string;
    malId: string | null;
    anilistId: string | null;
    hikkaId: string | null;
    imdbId: string | null;
    yearReleased: number | null;
    avgEpisodeDuration: number;
    episodesCount: number;
    ageRestriction: string | null;
    animeStatus: string | null;
    animeFormat: string;
    available: boolean;
    coverId: string | null;
    score: number | null;
}

export async function createAnime(client: Client, args: CreateAnimeArgs): Promise<CreateAnimeRow | null> {
    const result = await client.query({
        text: createAnimeQuery,
        values: [args.slug, args.titleUa, args.titleEn, args.titleOriginal, args.animeDescription, args.coverId, args.productionStudio, args.malId, args.anilistId, args.hikkaId, args.imdbId, args.score, args.yearReleased, args.avgEpisodeDuration, args.episodesCount, args.ageRestriction, args.animeStatus, args.animeFormat, args.available],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        animeId: row[0],
        slug: row[1],
        titleUa: row[2],
        titleEn: row[3],
        titleOriginal: row[4],
        animeDescription: row[5],
        productionStudio: row[6],
        malId: row[7],
        anilistId: row[8],
        hikkaId: row[9],
        imdbId: row[10],
        yearReleased: row[11],
        avgEpisodeDuration: row[12],
        episodesCount: row[13],
        ageRestriction: row[14],
        animeStatus: row[15],
        animeFormat: row[16],
        available: row[17],
        coverId: row[18],
        score: row[19]
    };
}

export const createAnimeGenresQuery = `-- name: CreateAnimeGenres :exec
INSERT INTO public.genres (anime_id, genre_type)
SELECT $1::uuid, g
FROM unnest($2::genre_type_enum[]) AS g
ON CONFLICT DO NOTHING`;

export interface CreateAnimeGenresArgs {
    animeId: string;
    genres: string[];
}

export async function createAnimeGenres(client: Client, args: CreateAnimeGenresArgs): Promise<void> {
    await client.query({
        text: createAnimeGenresQuery,
        values: [args.animeId, args.genres],
        rowMode: "array"
    });
}

export const listAnimesQuery = `-- name: ListAnimes :many
SELECT
    a.anime_id,
    a.slug,
    a.title_ua,
    a.title_en,
    a.title_original,
    a.anime_description,
    a.cover_id,
    a.production_studio,
    a.mal_id,
    a.anilist_id,
    a.hikka_id,
    a.imdb_id,
    a.score,
    a.year_released,
    a.avg_episode_duration,
    a.episodes_count,
    a.age_restriction,
    a.anime_status,
    a.anime_format,
    a.available,
    ARRAY(
        SELECT g.genre_type
        FROM public.genres g
        WHERE g.anime_id = a.anime_id
        ORDER BY g.genre_type
    )::text[] AS genres
FROM public.animes a
WHERE
    ($1::genre_type_enum IS NULL OR EXISTS (
        SELECT 1
        FROM public.genres fg
        WHERE fg.anime_id = a.anime_id
          AND fg.genre_type = $1::genre_type_enum
    ))
    AND ($2::anime_status_enum IS NULL OR a.anime_status = $2::anime_status_enum)
    AND ($3::anime_format_enum IS NULL OR a.anime_format = $3::anime_format_enum)
    AND ($4::smallint IS NULL OR a.year_released = $4::smallint)
    AND ($5::boolean IS NULL OR a.available = $5::boolean)
ORDER BY
    CASE WHEN $6::text = 'oldest' THEN a.anime_id END ASC,
    CASE WHEN $6::text = 'title' THEN lower(a.title_ua) END ASC,
    CASE WHEN $6::text = 'year_desc' THEN a.year_released END DESC NULLS LAST,
    CASE WHEN $6::text = 'year_asc' THEN a.year_released END ASC NULLS LAST,
    a.anime_id DESC
LIMIT $8::int OFFSET $7::int`;

export interface ListAnimesArgs {
    genre: string | null;
    status: string | null;
    format: string | null;
    year: number | null;
    available: boolean | null;
    sort: string;
    offset: number;
    limit: number;
}

export interface ListAnimesRow {
    animeId: string;
    slug: string;
    titleUa: string;
    titleEn: string;
    titleOriginal: string;
    animeDescription: string;
    coverId: string | null;
    productionStudio: string;
    malId: string | null;
    anilistId: string | null;
    hikkaId: string | null;
    imdbId: string | null;
    score: number | null;
    yearReleased: number | null;
    avgEpisodeDuration: number;
    episodesCount: number;
    ageRestriction: string | null;
    animeStatus: string | null;
    animeFormat: string;
    available: boolean;
    genres: string[];
}

export async function listAnimes(client: Client, args: ListAnimesArgs): Promise<ListAnimesRow[]> {
    const result = await client.query({
        text: listAnimesQuery,
        values: [args.genre, args.status, args.format, args.year, args.available, args.sort, args.offset, args.limit],
        rowMode: "array"
    });
    return result.rows.map(row => {
        return {
            animeId: row[0],
            slug: row[1],
            titleUa: row[2],
            titleEn: row[3],
            titleOriginal: row[4],
            animeDescription: row[5],
            coverId: row[6],
            productionStudio: row[7],
            malId: row[8],
            anilistId: row[9],
            hikkaId: row[10],
            imdbId: row[11],
            score: row[12],
            yearReleased: row[13],
            avgEpisodeDuration: row[14],
            episodesCount: row[15],
            ageRestriction: row[16],
            animeStatus: row[17],
            animeFormat: row[18],
            available: row[19],
            genres: row[20]
        };
    });
}

export const getAnimesByIdsQuery = `-- name: GetAnimesByIds :many
SELECT anime_id, slug, title_ua, title_en, title_original, anime_description, production_studio, mal_id, anilist_id, hikka_id, imdb_id, year_released, avg_episode_duration, episodes_count, age_restriction, anime_status, anime_format, available, cover_id, score FROM public.animes
WHERE anime_id = ANY($1::uuid[])`;

export interface GetAnimesByIdsArgs {
    idsList: string[];
}

export interface GetAnimesByIdsRow {
    animeId: string;
    slug: string;
    titleUa: string;
    titleEn: string;
    titleOriginal: string;
    animeDescription: string;
    productionStudio: string;
    malId: string | null;
    anilistId: string | null;
    hikkaId: string | null;
    imdbId: string | null;
    yearReleased: number | null;
    avgEpisodeDuration: number;
    episodesCount: number;
    ageRestriction: string | null;
    animeStatus: string | null;
    animeFormat: string;
    available: boolean;
    coverId: string | null;
    score: number | null;
}

export async function getAnimesByIds(client: Client, args: GetAnimesByIdsArgs): Promise<GetAnimesByIdsRow[]> {
    const result = await client.query({
        text: getAnimesByIdsQuery,
        values: [args.idsList],
        rowMode: "array"
    });
    return result.rows.map(row => {
        return {
            animeId: row[0],
            slug: row[1],
            titleUa: row[2],
            titleEn: row[3],
            titleOriginal: row[4],
            animeDescription: row[5],
            productionStudio: row[6],
            malId: row[7],
            anilistId: row[8],
            hikkaId: row[9],
            imdbId: row[10],
            yearReleased: row[11],
            avgEpisodeDuration: row[12],
            episodesCount: row[13],
            ageRestriction: row[14],
            animeStatus: row[15],
            animeFormat: row[16],
            available: row[17],
            coverId: row[18],
            score: row[19]
        };
    });
}

export const countAnimesQuery = `-- name: CountAnimes :one
SELECT COUNT(*)::int AS total
FROM public.animes a
WHERE
    ($1::genre_type_enum IS NULL OR EXISTS (
        SELECT 1
        FROM public.genres fg
        WHERE fg.anime_id = a.anime_id
          AND fg.genre_type = $1::genre_type_enum
    ))
    AND ($2::anime_status_enum IS NULL OR a.anime_status = $2::anime_status_enum)
    AND ($3::anime_format_enum IS NULL OR a.anime_format = $3::anime_format_enum)
    AND ($4::smallint IS NULL OR a.year_released = $4::smallint)
    AND ($5::boolean IS NULL OR a.available = $5::boolean)`;

export interface CountAnimesArgs {
    genre: string | null;
    status: string | null;
    format: string | null;
    year: number | null;
    available: boolean | null;
}

export interface CountAnimesRow {
    total: number;
}

export async function countAnimes(client: Client, args: CountAnimesArgs): Promise<CountAnimesRow | null> {
    const result = await client.query({
        text: countAnimesQuery,
        values: [args.genre, args.status, args.format, args.year, args.available],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        total: row[0]
    };
}

export const getAnimeByIdQuery = `-- name: GetAnimeById :one
SELECT
    a.anime_id,
    a.slug,
    a.title_ua,
    a.title_en,
    a.title_original,
    a.anime_description,
    a.cover_id,
    a.production_studio,
    a.mal_id,
    a.anilist_id,
    a.hikka_id,
    a.imdb_id,
    a.score,
    a.year_released,
    a.avg_episode_duration,
    a.episodes_count,
    a.age_restriction,
    a.anime_status,
    a.anime_format,
    a.available,
    ARRAY(
        SELECT g.genre_type
        FROM public.genres g
        WHERE g.anime_id = a.anime_id
        ORDER BY g.genre_type
    )::text[] AS genres
FROM public.animes a
WHERE a.anime_id = $1::uuid`;

export interface GetAnimeByIdArgs {
    animeId: string;
}

export interface GetAnimeByIdRow {
    animeId: string;
    slug: string;
    titleUa: string;
    titleEn: string;
    titleOriginal: string;
    animeDescription: string;
    coverId: string | null;
    productionStudio: string;
    malId: string | null;
    anilistId: string | null;
    hikkaId: string | null;
    imdbId: string | null;
    score: number | null;
    yearReleased: number | null;
    avgEpisodeDuration: number;
    episodesCount: number;
    ageRestriction: string | null;
    animeStatus: string | null;
    animeFormat: string;
    available: boolean;
    genres: string[];
}

export async function getAnimeById(client: Client, args: GetAnimeByIdArgs): Promise<GetAnimeByIdRow | null> {
    const result = await client.query({
        text: getAnimeByIdQuery,
        values: [args.animeId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        animeId: row[0],
        slug: row[1],
        titleUa: row[2],
        titleEn: row[3],
        titleOriginal: row[4],
        animeDescription: row[5],
        coverId: row[6],
        productionStudio: row[7],
        malId: row[8],
        anilistId: row[9],
        hikkaId: row[10],
        imdbId: row[11],
        score: row[12],
        yearReleased: row[13],
        avgEpisodeDuration: row[14],
        episodesCount: row[15],
        ageRestriction: row[16],
        animeStatus: row[17],
        animeFormat: row[18],
        available: row[19],
        genres: row[20]
    };
}

export const getAnimeBySlugQuery = `-- name: GetAnimeBySlug :one
SELECT
    a.anime_id,
    a.slug,
    a.title_ua,
    a.title_en,
    a.title_original,
    a.anime_description,
    a.cover_id,
    a.production_studio,
    a.mal_id,
    a.anilist_id,
    a.hikka_id,
    a.imdb_id,
    a.score,
    a.year_released,
    a.avg_episode_duration,
    a.episodes_count,
    a.age_restriction,
    a.anime_status,
    a.anime_format,
    a.available,
    ARRAY(
        SELECT g.genre_type
        FROM public.genres g
        WHERE g.anime_id = a.anime_id
        ORDER BY g.genre_type
    )::text[] AS genres
FROM public.animes a
WHERE a.slug = $1::text`;

export interface GetAnimeBySlugArgs {
    slug: string;
}

export interface GetAnimeBySlugRow {
    animeId: string;
    slug: string;
    titleUa: string;
    titleEn: string;
    titleOriginal: string;
    animeDescription: string;
    coverId: string | null;
    productionStudio: string;
    malId: string | null;
    anilistId: string | null;
    hikkaId: string | null;
    imdbId: string | null;
    score: number | null;
    yearReleased: number | null;
    avgEpisodeDuration: number;
    episodesCount: number;
    ageRestriction: string | null;
    animeStatus: string | null;
    animeFormat: string;
    available: boolean;
    genres: string[];
}

export async function getAnimeBySlug(client: Client, args: GetAnimeBySlugArgs): Promise<GetAnimeBySlugRow | null> {
    const result = await client.query({
        text: getAnimeBySlugQuery,
        values: [args.slug],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        animeId: row[0],
        slug: row[1],
        titleUa: row[2],
        titleEn: row[3],
        titleOriginal: row[4],
        animeDescription: row[5],
        coverId: row[6],
        productionStudio: row[7],
        malId: row[8],
        anilistId: row[9],
        hikkaId: row[10],
        imdbId: row[11],
        score: row[12],
        yearReleased: row[13],
        avgEpisodeDuration: row[14],
        episodesCount: row[15],
        ageRestriction: row[16],
        animeStatus: row[17],
        animeFormat: row[18],
        available: row[19],
        genres: row[20]
    };
}

export const countAnimesByStatusQuery = `-- name: CountAnimesByStatus :many
SELECT
    a.anime_status,
    COUNT(*)::int AS total
FROM public.animes a
WHERE a.available = TRUE
  AND a.anime_status IS NOT NULL
GROUP BY a.anime_status
ORDER BY total DESC`;

export interface CountAnimesByStatusRow {
    animeStatus: string | null;
    total: number;
}

export async function countAnimesByStatus(client: Client): Promise<CountAnimesByStatusRow[]> {
    const result = await client.query({
        text: countAnimesByStatusQuery,
        values: [],
        rowMode: "array"
    });
    return result.rows.map(row => {
        return {
            animeStatus: row[0],
            total: row[1]
        };
    });
}

export const getStudioStatsQuery = `-- name: GetStudioStats :many
SELECT
    a.production_studio AS studio,
    COUNT(*)::int AS titles_count,
    COALESCE(SUM(a.episodes_count), 0)::int AS total_episodes,
    ROUND(AVG(NULLIF(a.avg_episode_duration, 0))::numeric, 1)::float8 AS avg_episode_duration
FROM public.animes a
WHERE a.production_studio <> ''
GROUP BY a.production_studio
ORDER BY total_episodes DESC, a.production_studio`;

export interface GetStudioStatsRow {
    studio: string;
    titlesCount: number;
    totalEpisodes: number;
    avgEpisodeDuration: number;
}

export async function getStudioStats(client: Client): Promise<GetStudioStatsRow[]> {
    const result = await client.query({
        text: getStudioStatsQuery,
        values: [],
        rowMode: "array"
    });
    return result.rows.map(row => {
        return {
            studio: row[0],
            titlesCount: row[1],
            totalEpisodes: row[2],
            avgEpisodeDuration: row[3]
        };
    });
}

export const getFormatStatsQuery = `-- name: GetFormatStats :many
SELECT
    a.anime_format,
    COUNT(*)::int AS titles_count,
    ROUND(AVG(a.episodes_count)::numeric, 1)::float8 AS avg_episodes,
    MAX(a.episodes_count)::int AS max_episodes,
    MIN(a.episodes_count)::int AS min_episodes
FROM public.animes a
GROUP BY a.anime_format
ORDER BY titles_count DESC`;

export interface GetFormatStatsRow {
    animeFormat: string;
    titlesCount: number;
    avgEpisodes: number;
    maxEpisodes: number;
    minEpisodes: number;
}

export async function getFormatStats(client: Client): Promise<GetFormatStatsRow[]> {
    const result = await client.query({
        text: getFormatStatsQuery,
        values: [],
        rowMode: "array"
    });
    return result.rows.map(row => {
        return {
            animeFormat: row[0],
            titlesCount: row[1],
            avgEpisodes: row[2],
            maxEpisodes: row[3],
            minEpisodes: row[4]
        };
    });
}

export const getStudiosAboveAverageEpisodesQuery = `-- name: GetStudiosAboveAverageEpisodes :many
SELECT
    a.production_studio AS studio,
    ROUND(AVG(a.episodes_count)::numeric, 1)::float8 AS avg_episodes
FROM public.animes a
WHERE a.production_studio <> ''
GROUP BY a.production_studio
HAVING AVG(a.episodes_count) > (
    SELECT AVG(episodes_count)
    FROM public.animes
    WHERE episodes_count > 0
)
ORDER BY avg_episodes DESC`;

export interface GetStudiosAboveAverageEpisodesRow {
    studio: string;
    avgEpisodes: number;
}

export async function getStudiosAboveAverageEpisodes(client: Client): Promise<GetStudiosAboveAverageEpisodesRow[]> {
    const result = await client.query({
        text: getStudiosAboveAverageEpisodesQuery,
        values: [],
        rowMode: "array"
    });
    return result.rows.map(row => {
        return {
            studio: row[0],
            avgEpisodes: row[1]
        };
    });
}

export const getOngoingAnimesQuery = `-- name: GetOngoingAnimes :many
SELECT
    a.anime_id,
    a.slug,
    a.title_ua,
    a.title_en,
    a.episodes_count
FROM public.animes a
WHERE a.anime_status = 'ongoing'::anime_status_enum
ORDER BY a.episodes_count DESC, a.title_ua`;

export interface GetOngoingAnimesRow {
    animeId: string;
    slug: string;
    titleUa: string;
    titleEn: string;
    episodesCount: number;
}

export async function getOngoingAnimes(client: Client): Promise<GetOngoingAnimesRow[]> {
    const result = await client.query({
        text: getOngoingAnimesQuery,
        values: [],
        rowMode: "array"
    });
    return result.rows.map(row => {
        return {
            animeId: row[0],
            slug: row[1],
            titleUa: row[2],
            titleEn: row[3],
            episodesCount: row[4]
        };
    });
}

export const getAvailableAnimesByCurrentYearQuery = `-- name: GetAvailableAnimesByCurrentYear :many
SELECT
    "anime_id",
    "slug",
    "title_ua",
    "year_released",
    "cover_id",
    "episodes_count"
FROM public.animes
WHERE
    "available" = TRUE
    AND "year_released" = EXTRACT(YEAR FROM NOW()::date)::smallint
ORDER BY "year_released" DESC`;

export interface GetAvailableAnimesByCurrentYearRow {
    animeId: string;
    slug: string;
    titleUa: string;
    yearReleased: number | null;
    coverId: string | null;
    episodesCount: number;
}

export async function getAvailableAnimesByCurrentYear(client: Client): Promise<GetAvailableAnimesByCurrentYearRow[]> {
    const result = await client.query({
        text: getAvailableAnimesByCurrentYearQuery,
        values: [],
        rowMode: "array"
    });
    return result.rows.map(row => {
        return {
            animeId: row[0],
            slug: row[1],
            titleUa: row[2],
            yearReleased: row[3],
            coverId: row[4],
            episodesCount: row[5]
        };
    });
}

export const updateAnimeByIdQuery = `-- name: UpdateAnimeById :one
UPDATE public.animes
SET
    "slug"                 = COALESCE($1::text, slug),
    "title_ua"             = COALESCE($2::text, title_ua),
    "title_en"             = COALESCE($3::text, title_en),
    "title_original"       = COALESCE($4::text, title_original),
    "anime_description"    = COALESCE($5::text, anime_description),
    "cover_id"             = CASE
        WHEN 'cover_id' = ANY($6::text[]) THEN NULL
        ELSE COALESCE($7::uuid, cover_id)
    END,
    "production_studio"    = COALESCE($8::text, production_studio),
    "mal_id"               = CASE
        WHEN 'mal_id' = ANY($6::text[]) THEN NULL
        ELSE COALESCE($9::bigint, mal_id)
    END,
    "anilist_id"           = CASE
        WHEN 'anilist_id' = ANY($6::text[]) THEN NULL
        ELSE COALESCE($10::bigint, anilist_id)
    END,
    "hikka_id"             = CASE
        WHEN 'hikka_id' = ANY($6::text[]) THEN NULL
        ELSE COALESCE($11::text, hikka_id)
    END,
    "imdb_id"              = CASE
        WHEN 'imdb_id' = ANY($6::text[]) THEN NULL
        ELSE COALESCE($12::text, imdb_id)
    END,
    "score"                = CASE
        WHEN 'score' = ANY($6::text[]) THEN NULL
        ELSE COALESCE($13::real, score)
    END,
    "year_released"        = CASE
        WHEN 'year_released' = ANY($6::text[]) THEN NULL
        ELSE COALESCE($14::smallint, year_released)
    END,
    "avg_episode_duration" = COALESCE($15::smallint, avg_episode_duration),
    "episodes_count"       = COALESCE($16::smallint, episodes_count),
    "age_restriction"      = CASE
        WHEN 'age_restriction' = ANY($6::text[]) THEN NULL
        ELSE COALESCE($17::mpaa_rating_enum, age_restriction)
    END,
    "anime_status"         = CASE
        WHEN 'anime_status' = ANY($6::text[]) THEN NULL
        ELSE COALESCE($18::anime_status_enum, anime_status)
    END,
    "anime_format"         = COALESCE($19::anime_format_enum, anime_format),
    "available"            = COALESCE($20::boolean, available)
WHERE "anime_id" = $21::uuid
RETURNING anime_id, slug, title_ua, title_en, title_original, anime_description, production_studio, mal_id, anilist_id, hikka_id, imdb_id, year_released, avg_episode_duration, episodes_count, age_restriction, anime_status, anime_format, available, cover_id, score`;

export interface UpdateAnimeByIdArgs {
    slug: string | null;
    titleUa: string | null;
    titleEn: string | null;
    titleOriginal: string | null;
    animeDescription: string | null;
    nullFields: string[];
    coverId: string | null;
    productionStudio: string | null;
    malId: string | null;
    anilistId: string | null;
    hikkaId: string | null;
    imdbId: string | null;
    score: number | null;
    yearReleased: number | null;
    avgEpisodeDuration: number | null;
    episodesCount: number | null;
    ageRestriction: string | null;
    animeStatus: string | null;
    animeFormat: string | null;
    available: boolean | null;
    animeId: string;
}

export interface UpdateAnimeByIdRow {
    animeId: string;
    slug: string;
    titleUa: string;
    titleEn: string;
    titleOriginal: string;
    animeDescription: string;
    productionStudio: string;
    malId: string | null;
    anilistId: string | null;
    hikkaId: string | null;
    imdbId: string | null;
    yearReleased: number | null;
    avgEpisodeDuration: number;
    episodesCount: number;
    ageRestriction: string | null;
    animeStatus: string | null;
    animeFormat: string;
    available: boolean;
    coverId: string | null;
    score: number | null;
}

export async function updateAnimeById(client: Client, args: UpdateAnimeByIdArgs): Promise<UpdateAnimeByIdRow | null> {
    const result = await client.query({
        text: updateAnimeByIdQuery,
        values: [args.slug, args.titleUa, args.titleEn, args.titleOriginal, args.animeDescription, args.nullFields, args.coverId, args.productionStudio, args.malId, args.anilistId, args.hikkaId, args.imdbId, args.score, args.yearReleased, args.avgEpisodeDuration, args.episodesCount, args.ageRestriction, args.animeStatus, args.animeFormat, args.available, args.animeId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        animeId: row[0],
        slug: row[1],
        titleUa: row[2],
        titleEn: row[3],
        titleOriginal: row[4],
        animeDescription: row[5],
        productionStudio: row[6],
        malId: row[7],
        anilistId: row[8],
        hikkaId: row[9],
        imdbId: row[10],
        yearReleased: row[11],
        avgEpisodeDuration: row[12],
        episodesCount: row[13],
        ageRestriction: row[14],
        animeStatus: row[15],
        animeFormat: row[16],
        available: row[17],
        coverId: row[18],
        score: row[19]
    };
}

export const updateAnimeStatusByIdQuery = `-- name: UpdateAnimeStatusById :one
UPDATE public.animes
SET
    "anime_status" = $1::anime_status_enum
WHERE "anime_id" = $2::uuid
RETURNING anime_id, slug, title_ua, title_en, title_original, anime_description, production_studio, mal_id, anilist_id, hikka_id, imdb_id, year_released, avg_episode_duration, episodes_count, age_restriction, anime_status, anime_format, available, cover_id, score`;

export interface UpdateAnimeStatusByIdArgs {
    animeStatus: string;
    animeId: string;
}

export interface UpdateAnimeStatusByIdRow {
    animeId: string;
    slug: string;
    titleUa: string;
    titleEn: string;
    titleOriginal: string;
    animeDescription: string;
    productionStudio: string;
    malId: string | null;
    anilistId: string | null;
    hikkaId: string | null;
    imdbId: string | null;
    yearReleased: number | null;
    avgEpisodeDuration: number;
    episodesCount: number;
    ageRestriction: string | null;
    animeStatus: string | null;
    animeFormat: string;
    available: boolean;
    coverId: string | null;
    score: number | null;
}

export async function updateAnimeStatusById(client: Client, args: UpdateAnimeStatusByIdArgs): Promise<UpdateAnimeStatusByIdRow | null> {
    const result = await client.query({
        text: updateAnimeStatusByIdQuery,
        values: [args.animeStatus, args.animeId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        animeId: row[0],
        slug: row[1],
        titleUa: row[2],
        titleEn: row[3],
        titleOriginal: row[4],
        animeDescription: row[5],
        productionStudio: row[6],
        malId: row[7],
        anilistId: row[8],
        hikkaId: row[9],
        imdbId: row[10],
        yearReleased: row[11],
        avgEpisodeDuration: row[12],
        episodesCount: row[13],
        ageRestriction: row[14],
        animeStatus: row[15],
        animeFormat: row[16],
        available: row[17],
        coverId: row[18],
        score: row[19]
    };
}

export const updateAnimeAvailableByIdQuery = `-- name: UpdateAnimeAvailableById :one
UPDATE public.animes
SET
    "available"  = $1::boolean
WHERE "anime_id" = $2::uuid
RETURNING anime_id, slug, title_ua, title_en, title_original, anime_description, production_studio, mal_id, anilist_id, hikka_id, imdb_id, year_released, avg_episode_duration, episodes_count, age_restriction, anime_status, anime_format, available, cover_id, score`;

export interface UpdateAnimeAvailableByIdArgs {
    available: boolean;
    animeId: string;
}

export interface UpdateAnimeAvailableByIdRow {
    animeId: string;
    slug: string;
    titleUa: string;
    titleEn: string;
    titleOriginal: string;
    animeDescription: string;
    productionStudio: string;
    malId: string | null;
    anilistId: string | null;
    hikkaId: string | null;
    imdbId: string | null;
    yearReleased: number | null;
    avgEpisodeDuration: number;
    episodesCount: number;
    ageRestriction: string | null;
    animeStatus: string | null;
    animeFormat: string;
    available: boolean;
    coverId: string | null;
    score: number | null;
}

export async function updateAnimeAvailableById(client: Client, args: UpdateAnimeAvailableByIdArgs): Promise<UpdateAnimeAvailableByIdRow | null> {
    const result = await client.query({
        text: updateAnimeAvailableByIdQuery,
        values: [args.available, args.animeId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        animeId: row[0],
        slug: row[1],
        titleUa: row[2],
        titleEn: row[3],
        titleOriginal: row[4],
        animeDescription: row[5],
        productionStudio: row[6],
        malId: row[7],
        anilistId: row[8],
        hikkaId: row[9],
        imdbId: row[10],
        yearReleased: row[11],
        avgEpisodeDuration: row[12],
        episodesCount: row[13],
        ageRestriction: row[14],
        animeStatus: row[15],
        animeFormat: row[16],
        available: row[17],
        coverId: row[18],
        score: row[19]
    };
}

export const incrementAnimeEpisodesByIdQuery = `-- name: IncrementAnimeEpisodesById :one
UPDATE public.animes
SET
    "episodes_count" = GREATEST(episodes_count, $1::smallint)
WHERE "anime_id" = $2::uuid
RETURNING anime_id, slug, title_ua, title_en, title_original, anime_description, production_studio, mal_id, anilist_id, hikka_id, imdb_id, year_released, avg_episode_duration, episodes_count, age_restriction, anime_status, anime_format, available, cover_id, score`;

export interface IncrementAnimeEpisodesByIdArgs {
    episodesCount: number;
    animeId: string;
}

export interface IncrementAnimeEpisodesByIdRow {
    animeId: string;
    slug: string;
    titleUa: string;
    titleEn: string;
    titleOriginal: string;
    animeDescription: string;
    productionStudio: string;
    malId: string | null;
    anilistId: string | null;
    hikkaId: string | null;
    imdbId: string | null;
    yearReleased: number | null;
    avgEpisodeDuration: number;
    episodesCount: number;
    ageRestriction: string | null;
    animeStatus: string | null;
    animeFormat: string;
    available: boolean;
    coverId: string | null;
    score: number | null;
}

export async function incrementAnimeEpisodesById(client: Client, args: IncrementAnimeEpisodesByIdArgs): Promise<IncrementAnimeEpisodesByIdRow | null> {
    const result = await client.query({
        text: incrementAnimeEpisodesByIdQuery,
        values: [args.episodesCount, args.animeId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        animeId: row[0],
        slug: row[1],
        titleUa: row[2],
        titleEn: row[3],
        titleOriginal: row[4],
        animeDescription: row[5],
        productionStudio: row[6],
        malId: row[7],
        anilistId: row[8],
        hikkaId: row[9],
        imdbId: row[10],
        yearReleased: row[11],
        avgEpisodeDuration: row[12],
        episodesCount: row[13],
        ageRestriction: row[14],
        animeStatus: row[15],
        animeFormat: row[16],
        available: row[17],
        coverId: row[18],
        score: row[19]
    };
}

export const deleteAnimeGenresQuery = `-- name: DeleteAnimeGenres :exec
DELETE FROM public.genres
WHERE anime_id = $1::uuid`;

export interface DeleteAnimeGenresArgs {
    animeId: string;
}

export async function deleteAnimeGenres(client: Client, args: DeleteAnimeGenresArgs): Promise<void> {
    await client.query({
        text: deleteAnimeGenresQuery,
        values: [args.animeId],
        rowMode: "array"
    });
}

