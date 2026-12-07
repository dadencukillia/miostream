import type { RedisClientPoolType } from "redis";
import {
	ANIME_CACHE_JITTER_RATIO,
	ANIME_EXTERNAL_SCORE_TTL_SECONDS,
	ANIME_NEGATIVE_TTL_SECONDS,
	animeCacheKeys,
} from "./anime.cache";
import { cacheGetJsonEntry, cacheSetJson } from "@utils/cache";

const SCORE_LOOKUP_TIMEOUT_MS = 1500;

const anilistQuery = `
query Media($idMal: Int) {
  anime: Media(idMal: $idMal, type: ANIME) {
    meanScore
    status
  }
}`;

/**
 * Uses AniList GraphQL API to get anime's score by it's MAL ID.
 *
 * @param malId - MyAnimeList Anime ID.
 * @param signal - Optional abort signal to cancel the request.
 *
 * @returns score if anime has it or null if anime is not exist or anime hasn't any score.
 */
export async function anilistScoreByMalID(
  malId: number|bigint,
  signal?: AbortSignal,
): Promise<number|null> {
  const response = await fetch("https://graphql.anilist.co/", {
    "method": "POST",
    "headers": {
      "content-type": "application/json",
    },
    "referrer": "https://studio.apollographql.com/",
    "body": JSON.stringify({
      "query": anilistQuery,
      "variables": {
        "idMal": Number(malId)
      },
      "operationName": "Media"
    }),
    signal,
  });

  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Returned HTTP ${response.status} error`);

  const bodyJson = await response.json() as {
    data: {
      anime: {
        meanScore: number|null
        status: string
      }
    }
  };

  const status = bodyJson.data.anime.status;
  if (["NOT_YET_RELEASED", "CANCELLED"].includes(status))
    return null;

  const score = bodyJson.data.anime.meanScore;
  if (score === null) return null;

  return score / 10;
}

/**
 * Uses MyAnimeList website to get anime's score by it's MAL ID.
 *
 * @param malId - MyAnimeList Anime ID.
 * @param signal - Optional abort signal to cancel the request.
 *
 * @returns score if anime has it or null if anime is not exist or anime hasn't any score.
 */
export async function malScoreByMalID(
  malId: number|bigint,
  signal?: AbortSignal,
): Promise<number|null> {
  const response = await fetch(`https://myanimelist.net/anime/${malId}/`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Returned HTTP ${response.status} error`);

  const html = await response.text();
  const regex = /<div class="score-label[^"]*">([0-9.]+)<\/div>/;
  const regexResult = regex.exec(html);

  if (!regexResult) return null;

  const scores = Array.from(regexResult)
    .map(e => parseFloat(e))
    .filter(e => !isNaN(e))
    .filter(e => e >= 0 && e <= 10);

  if (scores[0] === undefined) return null;

  return scores[0];
}

/**
 * Use random score provider to get anime score value.
 *
 * @param malId - MyAnimeList Anime ID.
 * @param signal - Optional abort signal to cancel provider requests.
 *
 * @returns score if anime has it or null if anime is not exist or anime hasn't any score.
 */
export async function scoreByMalID(
  malId: number|bigint,
  signal?: AbortSignal,
): Promise<number|null> {
  const providers = [ anilistScoreByMalID, malScoreByMalID ];
  let nulls = 0;
  
  while (providers.length !== 0) {
    const currentProvider = providers.splice(Math.floor(Math.random() * providers.length), 1)[0];
    if (!currentProvider) break;

    try {
      const score = await currentProvider(malId, signal);
      if (score !== null || ++nulls >= 2) {
        return score;
      }
    } catch(e) {
      console.log(e);
    }
  }

  if (nulls === 0) throw new Error("Couldn't get a score from multiple providers");

  return null;
}

/**
 * Uses a random score provider to get an anime score and caches the result
 * with Redis using the cache-aside pattern.
 *
 * A positive result is cached for a few hours; a missing score is cached for a
 * short time to protect external APIs from repeated requests for the same
 * unknown anime. The optional `fetchScore` argument exists so the cache layer
 * can be tested without making network calls.
 *
 * @param malId - MyAnimeList Anime ID.
 * @param redis - Optional Redis client. Without it the function reads directly
 *                from the external provider.
 * @param fetchScore - Score provider, defaults to `scoreByMalID`.
 * @param signal - Optional abort signal to cancel the external lookup.
 *
 * @returns score if anime has it or null if anime is not exist or anime hasn't any score.
 */
export async function redisCacheScoreByMalID(
  malId: number|bigint,
  redis?: RedisClientPoolType,
  fetchScore: (malId: number|bigint, signal?: AbortSignal) => Promise<number|null> = scoreByMalID,
  signal?: AbortSignal,
): Promise<number|null> {
  const cacheKey = animeCacheKeys.externalScoreByMalId(malId);
  const cached = await cacheGetJsonEntry<number | null>(redis, cacheKey);

  if (cached.hit) return cached.value;

  const score = await fetchScore(malId, signal);
  await cacheSetJson(
    redis,
    cacheKey,
    score,
    score === null ? ANIME_NEGATIVE_TTL_SECONDS : ANIME_EXTERNAL_SCORE_TTL_SECONDS,
    ANIME_CACHE_JITTER_RATIO,
  );

  return score;
}
