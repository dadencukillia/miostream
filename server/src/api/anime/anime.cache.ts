import { cacheBumpVersion } from "@utils/cache";
import type { RedisClientPoolType } from "redis";
import type { AnimeListFilterType } from "./anime.dto";

const ANIME_CACHE_NAMESPACE = "anime:v1";

export const ANIME_CACHE_VERSION_KEY = `${ANIME_CACHE_NAMESPACE}:version`;
export const ANIME_CACHE_VERSION_TTL_SECONDS = 24 * 60 * 60;

/** List results are cheap to rebuild and change more often. */
export const ANIME_LIST_TTL_SECONDS = 2 * 60;
/** Detail results are more stable, but still allowed to be a few minutes stale. */
export const ANIME_DETAIL_TTL_SECONDS = 5 * 60;
/** Negative cache is intentionally short so newly created records appear quickly. */
export const ANIME_NEGATIVE_TTL_SECONDS = 30;
/** External ratings are refreshed less often than catalogue data. */
export const ANIME_EXTERNAL_SCORE_TTL_SECONDS = 6 * 60 * 60;

export const ANIME_CACHE_JITTER_RATIO = 0.1;

const keyPart = (value: string | number | null | undefined): string =>
	value === null || value === undefined ? "all" : String(value);

export const animeCacheKeys = {
	version: (): string => ANIME_CACHE_VERSION_KEY,

	list: (version: string, filter: AnimeListFilterType): string =>
		[
			ANIME_CACHE_NAMESPACE,
			"list",
			`v${version}`,
			keyPart(filter.genre),
			keyPart(filter.status),
			keyPart(filter.format),
			keyPart(filter.year),
			filter.available === null ? "all" : filter.available ? "1" : "0",
			filter.sort,
			filter.limit,
			filter.offset,
		].join(":"),

	detailById: (version: string, animeId: string): string =>
		`${ANIME_CACHE_NAMESPACE}:detail:id:${animeId}:v${version}`,

	detailBySlug: (version: string, slug: string): string =>
		`${ANIME_CACHE_NAMESPACE}:detail:slug:${slug}:v${version}`,

	externalScoreByMalId: (malId: number | bigint): string =>
		`${ANIME_CACHE_NAMESPACE}:external:score:mal:${malId}`,
};

export function bumpAnimeCacheVersion(
	redis?: RedisClientPoolType,
): Promise<void> {
	return cacheBumpVersion(
		redis,
		ANIME_CACHE_VERSION_KEY,
		ANIME_CACHE_VERSION_TTL_SECONDS,
	);
}
