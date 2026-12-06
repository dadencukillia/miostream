import { generateTransformer } from "@lib/modelTransformer";
import type { RedisClientPoolType } from "redis";
import type {
	AgeRestrictionType,
	AnimeFormatType,
	AnimeSearchResponseItemType,
	AnimeStatusType,
	GenreType,
} from "./anime.dto";
import {
	ANIME_FORMATS,
	ANIME_STATUSES,
	GENRES,
	MPAA_RATINGS,
} from "./anime.schema";
import { redisCacheScoreByMalID } from "./score.repo";

const includes = (values: readonly string[], value: string) =>
	values.includes(value);

export const toCoverUrl = (animeId: string): string => {
	return `/cdn/anime/${animeId}.webp`;

};

const toAgeRestriction = (value: string | null): AgeRestrictionType | null =>
	value !== null && includes(MPAA_RATINGS, value)
		? (value as AgeRestrictionType)
		: null;

const toAnimeStatus = (value: string | null): AnimeStatusType | null =>
	value !== null && includes(ANIME_STATUSES, value)
		? (value as AnimeStatusType)
		: null;

const toAnimeFormat = (value: string): AnimeFormatType =>
	includes(ANIME_FORMATS, value) ? (value as AnimeFormatType) : "other";

const toExternalId = (value: string | null): string | null =>
	value === null ? null : value.trim() || null;

const toGenres = (values: string[] | null): GenreType[] =>
	(values ?? []).filter((value): value is GenreType => includes(GENRES, value));

export type AnimeTransformInput = {
	animeId: string;
	coverId: string | null;
	malId: string | null;
	anilistId: string | null;
	hikkaId: string | null;
	imdbId: string | null;
	ageRestriction: string | null;
	animeStatus: string | null;
	animeFormat: string;
	genres: string[] | null;
};

const toAnimeModelBase = generateTransformer({
	delete: ["coverId"],
	map: (row: AnimeTransformInput) => ({
		coverUrl: toCoverUrl(row.animeId),
		malId: row.malId === null ? null : Number(row.malId),
		anilistId: row.anilistId === null ? null : Number(row.anilistId),
		hikkaId: toExternalId(row.hikkaId),
		imdbId: toExternalId(row.imdbId),
		score: null as number | null,
		ageRestriction: toAgeRestriction(row.ageRestriction),
		animeStatus: toAnimeStatus(row.animeStatus),
		animeFormat: toAnimeFormat(row.animeFormat),
		genres: toGenres(row.genres),
	}),
});

// Keep external score enrichment within the anime detail/list latency budget.
const SCORE_LOOKUP_TIMEOUT_MS = 1500;

export async function toAnimeModel<T extends AnimeTransformInput>(
	row: T,
	redis?: RedisClientPoolType,
): Promise<ReturnType<typeof toAnimeModelBase<T>>> {
	const anime = toAnimeModelBase(row);
	if (anime.malId === null || !redis) return anime;

	try {
		return {
			...anime,
			score: await redisCacheScoreByMalID(
				anime.malId,
				redis,
				undefined,
				AbortSignal.timeout(SCORE_LOOKUP_TIMEOUT_MS),
			),
		};
	} catch {
		return anime;
	}
}

export type AnimeTransformSearchResultInput = {
  animeId: string,
  slug: string,
  titleUa: string,
  titleEn: string,
  titleOriginal: string,
  coverId: string | null,
  yearReleased: number | null,
  ageRestriction: string | null,
  animeStatus: string | null,
  animeFormat: string;
};

export type AnimeTransformSearchResultOutput = AnimeSearchResponseItemType;

export const toAnimeSearchModel = <T extends AnimeTransformSearchResultInput>(input: T): AnimeTransformSearchResultOutput => {
  return {
    animeId: input.animeId,
    slug: input.slug,
    titleUa: input.titleUa,
    titleEn: input.titleEn,
    titleOriginal: input.titleOriginal,
    coverUrl: input.coverId ? toCoverUrl(input.coverId) : "",
    yearReleased: input.yearReleased,
    ageRestriction: toAgeRestriction(input.ageRestriction),
    animeStatus: toAnimeStatus(input.animeStatus),
    animeFormat: toAnimeFormat(input.animeFormat),
  };
};
