import { QueryArrayConfig, QueryArrayResult } from "pg";

interface Client {
    query: (config: QueryArrayConfig) => Promise<QueryArrayResult>;
}

export const createUpcomingEpisodeQuery = `-- name: CreateUpcomingEpisode :one
INSERT INTO public.upcoming_episodes(
    anime_id,
    episode_name,
    episode_date
) VALUES (
    $1::uuid,
    $2::text,
    $3::timestamptz
)
RETURNING
    upcoming_episode_id,
    anime_id,
    episode_name,
    episode_date`;

export interface CreateUpcomingEpisodeArgs {
    animeId: string;
    episodeName: string;
    episodeDate: Date;
}

export interface CreateUpcomingEpisodeRow {
    upcomingEpisodeId: string;
    animeId: string;
    episodeName: string;
    episodeDate: Date;
}

export async function createUpcomingEpisode(client: Client, args: CreateUpcomingEpisodeArgs): Promise<CreateUpcomingEpisodeRow | null> {
    const result = await client.query({
        text: createUpcomingEpisodeQuery,
        values: [args.animeId, args.episodeName, args.episodeDate],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        upcomingEpisodeId: row[0],
        animeId: row[1],
        episodeName: row[2],
        episodeDate: row[3]
    };
}

export const getUpcomingEpisodesByDateQuery = `-- name: GetUpcomingEpisodesByDate :many
SELECT
    ue.upcoming_episode_id,
    ue.episode_name,
    ue.episode_date,
    a.anime_id,
    a.slug,
    a.title_ua,
    a.title_en,
    a.title_original,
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
    ARRAY(
        SELECT g.genre_type
        FROM public.genres g
        WHERE g.anime_id = a.anime_id
        ORDER BY g.genre_type
    )::text[] AS genres
FROM public.upcoming_episodes ue
INNER JOIN public.animes a ON a.anime_id = ue.anime_id
WHERE ue.episode_date >= $1::timestamptz
  AND ue.episode_date < $2::timestamptz
ORDER BY ue.episode_date ASC, ue.upcoming_episode_id ASC`;

export interface GetUpcomingEpisodesByDateArgs {
    fromDate: Date;
    toDate: Date;
}

export interface GetUpcomingEpisodesByDateRow {
    upcomingEpisodeId: string;
    episodeName: string;
    episodeDate: Date;
    animeId: string;
    slug: string;
    titleUa: string;
    titleEn: string;
    titleOriginal: string;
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
    genres: string[];
}

export async function getUpcomingEpisodesByDate(client: Client, args: GetUpcomingEpisodesByDateArgs): Promise<GetUpcomingEpisodesByDateRow[]> {
    const result = await client.query({
        text: getUpcomingEpisodesByDateQuery,
        values: [args.fromDate, args.toDate],
        rowMode: "array"
    });
    return result.rows.map(row => {
        return {
            upcomingEpisodeId: row[0],
            episodeName: row[1],
            episodeDate: row[2],
            animeId: row[3],
            slug: row[4],
            titleUa: row[5],
            titleEn: row[6],
            titleOriginal: row[7],
            coverId: row[8],
            productionStudio: row[9],
            malId: row[10],
            anilistId: row[11],
            hikkaId: row[12],
            imdbId: row[13],
            score: row[14],
            yearReleased: row[15],
            avgEpisodeDuration: row[16],
            episodesCount: row[17],
            ageRestriction: row[18],
            animeStatus: row[19],
            animeFormat: row[20],
            genres: row[21]
        };
    });
}

export const deleteUpcomingEpisodeQuery = `-- name: DeleteUpcomingEpisode :one
DELETE FROM public.upcoming_episodes
WHERE upcoming_episode_id = $1::uuid
RETURNING upcoming_episode_id`;

export interface DeleteUpcomingEpisodeArgs {
    upcomingEpisodeId: string;
}

export interface DeleteUpcomingEpisodeRow {
    upcomingEpisodeId: string;
}

export async function deleteUpcomingEpisode(client: Client, args: DeleteUpcomingEpisodeArgs): Promise<DeleteUpcomingEpisodeRow | null> {
    const result = await client.query({
        text: deleteUpcomingEpisodeQuery,
        values: [args.upcomingEpisodeId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        upcomingEpisodeId: row[0]
    };
}

export const updateUpcomingEpisodeQuery = `-- name: UpdateUpcomingEpisode :one
UPDATE public.upcoming_episodes
SET
    episode_name = COALESCE($1::text, episode_name),
    episode_date = CASE
        WHEN $2::timestamptz IS NULL THEN episode_date
        ELSE $2::timestamptz
    END
WHERE upcoming_episode_id = $3::uuid
RETURNING
    upcoming_episode_id,
    anime_id,
    episode_name,
    episode_date`;

export interface UpdateUpcomingEpisodeArgs {
    episodeName: string | null;
    episodeDate: Date | null;
    upcomingEpisodeId: string;
}

export interface UpdateUpcomingEpisodeRow {
    upcomingEpisodeId: string;
    animeId: string;
    episodeName: string;
    episodeDate: Date;
}

export async function updateUpcomingEpisode(client: Client, args: UpdateUpcomingEpisodeArgs): Promise<UpdateUpcomingEpisodeRow | null> {
    const result = await client.query({
        text: updateUpcomingEpisodeQuery,
        values: [args.episodeName, args.episodeDate, args.upcomingEpisodeId],
        rowMode: "array"
    });
    if (result.rows.length !== 1) {
        return null;
    }
    const row = result.rows[0];
    return {
        upcomingEpisodeId: row[0],
        animeId: row[1],
        episodeName: row[2],
        episodeDate: row[3]
    };
}

export const deleteExpiredUpcomingEpisodesQuery = `-- name: DeleteExpiredUpcomingEpisodes :exec
DELETE FROM public.upcoming_episodes
WHERE episode_date < CURRENT_TIMESTAMP - INTERVAL '1 month'`;

export async function deleteExpiredUpcomingEpisodes(client: Client): Promise<void> {
    await client.query({
        text: deleteExpiredUpcomingEpisodesQuery,
        values: [],
        rowMode: "array"
    });
}

