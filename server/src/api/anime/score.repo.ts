import { RedisClientPoolType } from "redis";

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
 *
 * @returns score if anime has it or null if anime is not exist or anime hasn't any score.
 */
export async function anilistScoreByMalID(malId: number|bigint): Promise<number|null> {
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
 *
 * @returns score if anime has it or null if anime is not exist or anime hasn't any score.
 */
export async function malScoreByMalID(malId: number|bigint): Promise<number|null> {
  const response = await fetch(`https://myanimelist.net/anime/${malId}/`);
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
 *
 * @returns score if anime has it or null if anime is not exist or anime hasn't any score.
 */
export async function scoreByMalID(malId: number|bigint): Promise<number|null> {
  const providers = [ anilistScoreByMalID, malScoreByMalID ];
  let nulls = 0;
  
  while (providers.length !== 0) {
    const currentProvider = providers.splice(Math.floor(Math.random() * providers.length), 1)[0];
    if (!currentProvider) break;

    try {
      const score = await currentProvider(malId);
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
 * Use random score provider to get anime score value, applies redis caching to decrease API calls count.
 *
 * @param malId - MyAnimeList Anime ID.
 *
 * @returns score if anime has it or null if anime is not exist or anime hasn't any score.
 */
export async function redisCacheScoreByMalID(malId: number|bigint, redis: RedisClientPoolType): Promise<number|null> {
  const redisScoreKey = `score:anime:${malId}`;
  const redisScoreLastUpdateKey = `scoreUpdate:anime:${malId}`;

  // Get cached value and cache update time

  const [cacheUpdateTime, cachedScore] = await redis
    .multi()
    .get(redisScoreLastUpdateKey)
    .get(redisScoreKey)
    .execTyped();

  if (cacheUpdateTime === undefined || cachedScore === undefined)
    throw new Error("Unexpected redis behavior, no all union values");

  if (cachedScore === null || cacheUpdateTime === null) {
    // Cache not found

    // Get a new value from API
    const apiScore = await scoreByMalID(malId);

    // Put in cache (without waiting)
    redis
      .multi()
      .set(redisScoreLastUpdateKey, Date.now())
      .set(redisScoreKey, JSON.stringify(apiScore))
      .exec()
      .catch(e => console.error(e));

    return apiScore;
  } else {
    // Cache was found

    // Try renew cache or pass
    (async () => {
      const renewTimeMs = 10 * 24 * 60 * 60 * 1_000; // 10 days
      const renewProbability = (Date.now() - parseInt(cacheUpdateTime)) / renewTimeMs;

      if (Math.random() < renewProbability) {
        await scoreByMalID(malId).then(score => {
          return redis
            .multi()
            .set(redisScoreKey, JSON.stringify(score))
            .set(redisScoreLastUpdateKey, Date.now())
            .exec();
        });
      }
    })().catch(e => console.error(e));

    return JSON.parse(cachedScore);
  }
}
