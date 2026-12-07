import Type from "typebox";
import { ErrorResponse } from "@lib/errorsCollection";
import { Nullable, StringEnum, UuidType } from "@utils/types";

export const ANIME_FORMATS = [
	"tv",
	"ova",
	"ona",
	"movie",
	"special",
	"music",
	"other",
] as const;

export const ANIME_STATUSES = [
	"upcoming",
	"ongoing",
	"cancelled",
	"finished",
] as const;

export const MPAA_RATINGS =[
	"g",
	"pg",
	"pg13",
	"r",
	"nc17"
] as const;

export const GENRES = [
	"action",
	"adventure",
	"avant_garde",
	"award_winning",
	"boys_love",
	"comedy",
	"drama",
	"fantasy",
	"girls_love",
	"gourmet",
	"horror",
	"mystery",
	"romance",
	"sci_fi",
	"slice_of_life",
	"sports",
	"supernatural",
	"suspense",
	"ecchi",
	"erotica",
	"hentai",
	"adult_cast",
	"anthropomorphic",
	"cgdct",
	"childcare",
	"combat_sports",
	"crossdressing",
	"delinquents",
	"detective",
	"educational",
	"gag_humor",
	"gore",
	"harem",
	"high_stakes_game",
	"historical",
	"idols_female",
	"idols_male",
	"isekai",
	"iyashikei",
	"love_polygon",
	"love_status_quo",
	"fantasy_sex_shift",
	"mahou_shoujo",
	"martial_arts",
	"mecha",
	"medical",
	"military",
	"music",
	"mythology",
	"organized_crime",
	"otaku_culture",
	"parody",
	"performing_arts",
	"pets",
	"psychological",
	"racing",
	"reincarnation",
	"reverse_harem",
	"samurai",
	"school",
	"showbiz",
	"space",
	"strategy_game",
	"super_power",
	"survival",
	"team_sports",
	"time_travel",
	"urban_fantasy",
	"vampire",
	"video_game",
	"villainess",
	"visual_arts",
	"workplace",
	"josei",
	"kids",
	"seinen",
	"shoujo",
	"shounen",
] as const;

export const ANIME_SORTS = [
	"newest",
	"oldest",
	"title",
	"year_desc",
	"year_asc",
] as const;

const animeIdSchema = UuidType({ description: "Anime UUID" });

const slugSchema = Type.String({
	minLength: 1,
	maxLength: 200,
	pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$",
	description: "URL-friendly unique anime identifier, e.g. `sousou-no-frieren`",
});

const genresSchema = Type.Array(StringEnum(GENRES), {
	uniqueItems: true,
	maxItems: 60,
	description: "Anime genres (in the `genres` table)",
});

export const AnimeItemResponse = Type.Object(
	{
		ok: Type.Literal(true, { description: "Indicates a successful operation" }),
		animeId: Type.String({ format: "uuid", description: "Unique anime identifier (UUID)" }),
		slug: Type.String({ description: "URL-friendly unique anime slug" }),
		titleUa: Type.String({ description: "Anime title in Ukrainian" }),
		titleEn: Type.String({ description: "Anime title in English" }),
		titleOriginal: Type.String({ description: "Original anime title" }),
		animeDescription: Type.String({ description: "Anime synopsis/description" }),
		coverUrl: Type.String({ description: "URL to anime cover image" }),
		productionStudio: Type.String({ description: "Production studio name" }),
		malId: Nullable(Type.Integer({ description: "MyAnimeList ID" })),
		anilistId: Nullable(Type.Integer({ description: "AniList ID" })),
		hikkaId: Nullable(Type.String({ description: "Hikka ID" })),
		imdbId: Nullable(Type.String({ description: "IMDb ID" })),
		score: Nullable(Type.Number({ minimum: 0, maximum: 10, description: "Anime score (0-10)" })),
		yearReleased: Nullable(Type.Integer({ description: "Year of release" })),
		avgEpisodeDuration: Type.Integer({ minimum: 0, description: "Average episode duration in minutes" }),
		episodesCount: Type.Integer({ minimum: 0, description: "Total number of episodes" }),
		ageRestriction: Nullable(StringEnum(MPAA_RATINGS, { description: "MPAA age rating" })),
		animeStatus: Nullable(StringEnum(ANIME_STATUSES, { description: "Anime release status" })),
		animeFormat: StringEnum(ANIME_FORMATS, { description: "Anime format" }),
		available: Type.Boolean({ description: "Whether anime is visible/available" }),
		genres: genresSchema,
	},
	{
		additionalProperties: false,
		description: "Anime catalog entry",
		examples: [
			{
				ok: true,
				animeId: "018f23ab-1234-7123-8123-123456789abc",
				slug: "sample-anime",
				titleUa: "Назва",
				titleEn: "Title",
				titleOriginal: "Original",
				animeDescription: "Description",
				coverUrl: "",
				productionStudio: "Studio",
				malId: 123,
				anilistId: null,
				hikkaId: null,
				imdbId: null,
				score: null,
				yearReleased: 2020,
				avgEpisodeDuration: 24,
				episodesCount: 12,
				ageRestriction: "pg13",
				animeStatus: "ongoing",
				animeFormat: "tv",
				available: true,
				genres: ["action"],
			},
		],
	},
);

export const AnimeResponse = Type.Object(
	{
		ok: Type.Literal(true, { description: "Indicates a successful operation" }),
		...AnimeItemResponse.properties,
	},
	{
		additionalProperties: false,
		description: "Successful anime response",
	},
);

export const AnimeSearchResponseItem = Type.Object({
		animeId: Type.String({ format: "uuid", description: "Unique anime identifier (UUID)" }),
		slug: Type.String({ description: "URL-friendly unique anime slug" }),
		titleUa: Type.String({ description: "Anime title in Ukrainian" }),
		titleEn: Type.String({ description: "Anime title in English" }),
		titleOriginal: Type.String({ description: "Original anime title" }),
		coverUrl: Type.String({ description: "Reserved for cover delivery; currently always an empty string, even when a cover ID exists." }),
		yearReleased: Nullable(Type.Integer({ description: "Year of release" })),
		ageRestriction: Nullable(StringEnum(MPAA_RATINGS, { description: "MPAA age rating" })),
		animeStatus: Nullable(StringEnum(ANIME_STATUSES, { description: "Anime release status" })),
		animeFormat: StringEnum(ANIME_FORMATS, { description: "Anime format" }),
	}, { additionalProperties: false });

export const AnimeSearchResponse = Type.Object({
  ok: Type.Literal(true),
  items: Type.Array(AnimeSearchResponseItem)
});

export const OkResponse = Type.Object({
	ok: Type.Literal(true),
});

export const StatusStatResponse = Type.Object({ ok: Type.Literal(true, { description: "Indicates a successful operation" }), items: Type.Array(Type.Object({
	animeStatus: Nullable(StringEnum(ANIME_STATUSES)),
	total: Type.Integer({ minimum: 0 }),
}, { additionalProperties: false })) }, { additionalProperties: false });

export const StudioStatResponse = Type.Object({ ok: Type.Literal(true, { description: "Indicates a successful operation" }), items: Type.Array(Type.Object({
	studio: Type.String(),
	titlesCount: Type.Integer({ minimum: 0 }),
	totalEpisodes: Type.Integer({ minimum: 0 }),
	avgEpisodeDuration: Type.Number(),
}, { additionalProperties: false })) }, { additionalProperties: false });

export const FormatStatResponse = Type.Object({ ok: Type.Literal(true, { description: "Indicates a successful operation" }), items: Type.Array(Type.Object({
	animeFormat: StringEnum(ANIME_FORMATS),
	titlesCount: Type.Integer({ minimum: 0 }),
	avgEpisodes: Type.Number(),
	maxEpisodes: Type.Integer({ minimum: 0 }),
	minEpisodes: Type.Integer({ minimum: 0 }),
}, { additionalProperties: false })) }, { additionalProperties: false });

export const StudiosAboveAverageResponse = Type.Object({ ok: Type.Literal(true, { description: "Indicates a successful operation" }), items: Type.Array(Type.Object({
	studio: Type.String(),
	avgEpisodes: Type.Number(),
}, { additionalProperties: false })) }, { additionalProperties: false });

export const OngoingAnimesResponse = Type.Object({ ok: Type.Literal(true, { description: "Indicates a successful operation" }), items: Type.Array(Type.Object({
	animeId: Type.String({ format: "uuid" }),
	slug: Type.String(),
	titleUa: Type.String(),
	titleEn: Type.String(),
	episodesCount: Type.Integer({ minimum: 0 }),
}, { additionalProperties: false })) }, { additionalProperties: false });

export const AvailableAnimesResponse = Type.Object({ ok: Type.Literal(true, { description: "Indicates a successful operation" }), items: Type.Array(Type.Object({
	animeId: Type.String({ format: "uuid" }),
	slug: Type.String(),
	titleUa: Type.String(),
	yearReleased: Nullable(Type.Integer()),
	coverUrl: Type.String(),
	episodesCount: Type.Integer({ minimum: 0 }),
}, { additionalProperties: false })) }, { additionalProperties: false });

export const AnimeIdOrSlugRequestParams = Type.Object({
  identifier: Type.Union([
    animeIdSchema,
    Type.String({ description: "URL-friendly anime slug", minLength: 1, maxLength: 200, examples: [ "jujutsu-kaisen-season-1-24242" ] })
  ]),
});

export const SearchQueryRequestParams = Type.Object({
  query: Type.String({
    minLength: 1, maxLength: 100,
    description: "Keywords used to search for anime",
    examples: ["One Pease"]
  }),
});

export const AnimeIdRequestParams = Type.Object({
  id: animeIdSchema,
});

export const AnimeIdRequestQueries = Type.Object({
	animeId: animeIdSchema,
}, {
	additionalProperties: false,
});

export const AnimeCoverImagePayload = Type.String({
	contentEncoding: "base64",
	description: "Raw image bytes encoded as a base64 string. Converted to WebP without resizing.",
});

export const CreateAnimeRequestPayload = Type.Object(
	{
		slug: slugSchema,
		titleUa: Type.Optional(Type.String({ minLength: 1, description: "Anime title in Ukrainian" })),
		titleEn: Type.Optional(Type.String({ minLength: 1, description: "Anime title in English" })),
		titleOriginal: Type.Optional(Type.String({ minLength: 1, description: "Original anime title" })),
		animeDescription: Type.Optional(Type.String({ description: "Anime synopsis/description" })),
		productionStudio: Type.Optional(Type.String({ description: "Production studio name" })),
		malId: Type.Optional(Nullable(Type.Integer({ minimum: 1 }))),
		anilistId: Type.Optional(Nullable(Type.Integer({ minimum: 1 }))),
		hikkaId: Type.Optional(Nullable(Type.String({ minLength: 1 }))),
		imdbId: Type.Optional(Nullable(Type.String({ minLength: 1, maxLength: 32 }))),
		yearReleased: Type.Optional(
			Nullable(Type.Integer({ minimum: 1900 })),
		),
		avgEpisodeDuration: Type.Optional(
			Type.Integer({ minimum: 0}),
		),
		episodesCount: Type.Optional(Type.Integer({ minimum: 0})),
		ageRestriction: Type.Optional(Nullable(StringEnum(MPAA_RATINGS))),
		animeStatus: Type.Optional(Nullable(StringEnum(ANIME_STATUSES))),
		animeFormat: Type.Optional(StringEnum(ANIME_FORMATS)),
		available: Type.Optional(Type.Boolean()),
		genres: Type.Optional(genresSchema),
	},
	{
		additionalProperties: false,
		description: "Payload for creating a new anime entry",
		examples: [
			{
				slug: "sample-anime",
				titleEn: "Title",
				animeFormat: "tv",
				available: true,
				genres: ["action"],
			},
		],
	},
);

export const UpdateAnimeRequestPayload = Type.Partial(CreateAnimeRequestPayload, {
	additionalProperties: false,
});

export const ListAnimesRequestQueries = Type.Object(
	{
		page: Type.Optional(Type.Integer({ minimum: 1, default: 1, description: "Page number (1-based)" })),
		limit: Type.Optional(
			Type.Integer({ minimum: 1, maximum: 100, default: 20, description: "Number of items per page" }),
		),
		genre: Type.Optional(StringEnum(GENRES, { description: "Filter by genre" })),
		status: Type.Optional(StringEnum(ANIME_STATUSES, { description: "Filter by anime status" })),
		format: Type.Optional(StringEnum(ANIME_FORMATS, { description: "Filter by anime format" })),
		year: Type.Optional(Type.Integer({ minimum: 1900, maximum: 2100, description: "Filter by release year" })),
		available: Type.Optional(
			Type.Boolean({
				default: true,
				description: "Defaults to `true`; pass `false` to show hidden animes",
			}),
		),
		sort: Type.Optional(StringEnum(ANIME_SORTS, { default: "newest", description: "Sort order" })),
	},
	{
		additionalProperties: false,
		description: "Query parameters for listing animes",
		examples: [{ page: 1, limit: 20, sort: "newest" }],
	},
);

export const PaginationResponse = Type.Object(
	{
		page: Type.Integer({ minimum: 1, description: "Current page number" }),
		limit: Type.Integer({ minimum: 1, description: "Items per page" }),
		total: Type.Integer({ minimum: 0, description: "Total number of items" }),
		total_pages: Type.Integer({ minimum: 0, description: "Total number of pages" }),
	},
	{
		additionalProperties: false,
		description: "Pagination metadata",
		examples: [{ page: 1, limit: 20, total: 1, total_pages: 1 }],
	},
);

export const AnimeListResponse = Type.Object(
	{
	ok: Type.Literal(true, { description: "Indicates a successful operation" }),
		items: Type.Array(AnimeItemResponse, { description: "List of anime entries" }),
		pagination: PaginationResponse,
	},
	{
		additionalProperties: false,
		description: "Paginated anime list response",
		examples: [
			{
				ok: true,
				items: [],
				pagination: { page: 1, limit: 20, total: 0, total_pages: 0 },
			},
		],
	},
);


// Route schemas passed directly to Fastify.

export const ListAnimesSchema = {
	tags: ["Anime"],
	summary: "List animes",
	description: "Returns a paginated list of animes with optional filtering and sorting.",
	querystring: ListAnimesRequestQueries,
	response: {
		200: AnimeListResponse,
		400: ErrorResponse,
		500: ErrorResponse,
	},
} as const;

export const GetAnimeRouteSchema = {
	tags: ["Anime"],
	summary: "Get anime by id or slug",
	description: "Fetches a single anime by its UUID or slug.",
	params: Type.Union([
    AnimeIdOrSlugRequestParams,
    Type.String({ description: "Anime slug", examples: [ "jujutsu-kaisen-season-1-24242" ] })
  ]),
	response: {
		200: AnimeResponse,
		400: ErrorResponse,
		404: ErrorResponse,
		500: ErrorResponse,
	},
} as const;

export const CreateAnimeSchema = {
	tags: ["Anime"],
	summary: "Create anime",
	description: "Creates a new anime entry with the provided data.",
	body: CreateAnimeRequestPayload,
	response: {
		201: AnimeResponse,
		400: ErrorResponse,
		409: ErrorResponse,
		500: ErrorResponse,
	},
} as const;

export const UpdateAnimeSchema = {
	tags: ["Anime"],
	summary: "Update anime",
	description: "Updates an existing anime by its UUID.",
	params: AnimeIdRequestParams,
	body: UpdateAnimeRequestPayload,
	response: {
		200: AnimeResponse,
		400: ErrorResponse,
		404: ErrorResponse,
		409: ErrorResponse,
		500: ErrorResponse,
	},
} as const;

export const DeleteAnimeSchema = {
	tags: ["Anime"],
	summary: "Delete anime",
	description: "Marks an anime as unavailable (soft delete) by its UUID.",
	params: AnimeIdRequestParams,
	response: {
		200: OkResponse,
		400: ErrorResponse,
		404: ErrorResponse,
		500: ErrorResponse,
	},
} as const;

export const PutAnimeCoverSchema = {
	tags: ["Anime"],
	summary: "Upload anime cover",
	description: "Converts image bytes to WebP, stores it in S3 as {animeId}.webp and sets cover_id to the anime ID.",
	querystring: AnimeIdRequestQueries,
	body: AnimeCoverImagePayload,
	response: {
		200: OkResponse,
		400: ErrorResponse,
		404: ErrorResponse,
		500: ErrorResponse,
	},
} as const;

export const DeleteAnimeCoverSchema = {
	tags: ["Anime"],
	summary: "Delete anime cover",
	description: "Removes the anime cover image from S3 and clears cover_id in the database.",
	querystring: AnimeIdRequestQueries,
	response: {
		200: OkResponse,
		404: ErrorResponse,
		500: ErrorResponse,
	},
} as const;

export const CountByStatusSchema = {
	tags: ["Anime"],
	summary: "Anime counts by status",
	description: "Returns the number of available animes grouped by status.",
	response: {
		200: StatusStatResponse,
		500: ErrorResponse,
	},
} as const;

export const StudioStatsSchema = {
	tags: ["Anime"],
	summary: "Anime stats by studio",
	description: "Returns aggregate statistics grouped by production studio.",
	response: {
		200: StudioStatResponse,
		500: ErrorResponse,
	},
} as const;

export const FormatStatsSchema = {
	tags: ["Anime"],
	summary: "Anime stats by format",
	description: "Returns aggregate statistics grouped by anime format.",
	response: {
		200: FormatStatResponse,
		500: ErrorResponse,
	},
} as const;

export const StudiosAboveAverageSchema = {
	tags: ["Anime"],
	summary: "Studios above average episodes",
	description: "Returns studios whose average episode count is above the global average.",
	response: {
		200: StudiosAboveAverageResponse,
		500: ErrorResponse,
	},
} as const;

export const AboveAverageEpisodesSchema = {
	tags: ["Anime"],
	summary: "Ongoing animes",
	description: "Returns ongoing animes ordered by episode count.",
	response: {
		200: OngoingAnimesResponse,
		500: ErrorResponse,
	},
} as const;

export const MaxEpisodesSchema = {
	tags: ["Anime"],
	summary: "Available animes of the current year",
	description: "Returns available animes released in the current year.",
	response: {
		200: AvailableAnimesResponse,
		500: ErrorResponse,
	},
} as const;

export const AnimeSearchSchema = {
	tags: ["Anime"],
	summary: "Proccesses a search across all available animes by the query",
	description: "Returns available animes that fits into the query.",
  params: SearchQueryRequestParams,
	response: {
		200: AnimeSearchResponse,
		500: ErrorResponse,
	},
} as const;
