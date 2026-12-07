import { Pool } from "pg";
import type { RedisClientPoolType } from "redis";
import {
  createEpisode,
  CreateEpisodeArgs,
  CreateEpisodeRow,
  deleteEpisodeById,
  episodeById,
  EpisodeByIdRow,
  episodeSetAfter,
  episodesListByAnimeId,
  EpisodesListByAnimeIdRow,
  lockAnimeEpisodes,
  putEpisode,
  PutEpisodeArgs,
  PutEpisodeRow,
  reorderEpisodes
} from "@sqlc/episodes_sql";
import { EpisodeErrors } from "../episode.errors";
import { type EpisodesTreeRoot, episodeTransformList } from "../episode.model";
import { cacheDel, cacheGetJson, cacheSetJson } from "@utils/cache";

const EPISODE_CACHE_TTL_SECONDS = 300;

const episodesTreeCacheKey = (animeId: string): string =>
  `cache:episodes:tree:${animeId.trim().toLowerCase()}`;

const episodeItemCacheKey = (animeId: string, episodeId: string): string =>
  `cache:episode:${animeId.trim().toLowerCase()}:${episodeId.trim()}`;

export async function getEpisodesTreeByAnime(
  db: Pool,
  animeId: string,
  redis?: RedisClientPoolType
): Promise<EpisodesTreeRoot> {
  const key = episodesTreeCacheKey(animeId);
  const cached = await cacheGetJson<EpisodesTreeRoot>(redis, key);
  if (cached) return cached;

  let episodesList: EpisodesListByAnimeIdRow[];
  try {
    episodesList = await episodesListByAnimeId(db, { animeId });
  } catch (e) {
    throw EpisodeErrors.error("db-read").withDetails(e);
  }

  const tree = episodeTransformList(episodesList);
  await cacheSetJson(redis, key, tree, EPISODE_CACHE_TTL_SECONDS);
  return tree;
}

export async function getEpisodeById(
  db: Pool,
  animeId: string,
  episodeId: string,
  redis?: RedisClientPoolType
): Promise<EpisodeByIdRow> {
  const key = episodeItemCacheKey(animeId, episodeId);
  const cached = await cacheGetJson<EpisodeByIdRow>(redis, key);
  if (cached) return cached;

  let episode: EpisodeByIdRow | null;
  try {
    episode = await episodeById(db, { animeId, episodeId });
  } catch (e) {
    throw EpisodeErrors.error("db-read").withDetails(e);
  }

  if (!episode) {
    throw EpisodeErrors.error("not-found");
  }

  await cacheSetJson(redis, key, episode, EPISODE_CACHE_TTL_SECONDS);
  return episode;
}

export async function safeCreateEpisode(
  db: Pool,
  episode: CreateEpisodeArgs,
  redis?: RedisClientPoolType
): Promise<CreateEpisodeRow> {
  const con = await db.connect();
  let createdEpisode: CreateEpisodeRow | null;

  try {
    await con.query("BEGIN;");
    await lockAnimeEpisodes(con, { animeId: episode.animeId });
    createdEpisode = await createEpisode(con, episode);
    await con.query("COMMIT;");
  } catch (e) {
    await con.query("ROLLBACK;").catch(_ => { });
    throw EpisodeErrors.error("db-create").withDetails(e);
  } finally {
    con.release();
  }

  if (!createdEpisode) throw EpisodeErrors.error("db-create");

  await cacheDel(redis, episodesTreeCacheKey(episode.animeId));
  return createdEpisode;
}

export async function safePutEpisode(
  db: Pool,
  episode: PutEpisodeArgs,
  redis?: RedisClientPoolType
): Promise<PutEpisodeRow> {
  const con = await db.connect();
  let updatedEpisode: PutEpisodeRow | null;

  try {
    await con.query("BEGIN;");
    await lockAnimeEpisodes(con, { animeId: episode.animeId });
    updatedEpisode = await putEpisode(con, episode);
    await con.query("COMMIT;");
  } catch (e) {
    await con.query("ROLLBACK;").catch(_ => { });
    throw EpisodeErrors.error("db-update").withDetails(e);
  } finally {
    con.release();
  }

  if (!updatedEpisode) throw EpisodeErrors.error("not-found");

  await cacheDel(
    redis,
    episodesTreeCacheKey(episode.animeId),
    episodeItemCacheKey(episode.animeId, episode.episodeId)
  );
  return updatedEpisode;
}

export async function safeSetEpisodeAfterEpisode(
  db: Pool,
  episodeId: string,
  prevEpisodeId: string | null,
  animeId: string,
  redis?: RedisClientPoolType
) {
  const con = await db.connect();
  let success = false;

  try {
    await con.query("BEGIN;");
    await lockAnimeEpisodes(con, { animeId });
    success = await episodeSetAfter(con, {
      animeId, prevEpisodeId, episodeId
    }) ? true : false;
    await reorderEpisodes(con, { animeId });
    await con.query("COMMIT;");
  } catch (e) {
    await con.query("ROLLBACK;").catch(_ => { });
    throw EpisodeErrors.error("db-update").withDetails(e);
  } finally {
    con.release();
  }

  if (!success) throw EpisodeErrors.error("not-found");

  await cacheDel(redis, episodesTreeCacheKey(animeId));
}

export async function safeDeleteEpisode(
  db: Pool,
  episodeId: string,
  animeId: string,
  redis?: RedisClientPoolType
) {
  const con = await db.connect();
  let count = 0;

  try {
    await con.query("BEGIN;");
    await lockAnimeEpisodes(con, { animeId });
    count = (await deleteEpisodeById(con, { animeId, episodeId }))?.successFlag ?? 0;
    await con.query("COMMIT;");
  } catch (e) {
    await con.query("ROLLBACK;").catch(_ => { });
    throw EpisodeErrors.error("db-update").withDetails(e);
  } finally {
    con.release();
  }

  if (count === 0) throw EpisodeErrors.error("not-found");

  await cacheDel(
    redis,
    episodesTreeCacheKey(animeId),
    episodeItemCacheKey(animeId, episodeId)
  );
}
