import { getTodayUtcMsInTimezone } from "@utils/timezones";
import { generateTransformer } from "@lib/modelTransformer";
import { MS_PER_DAY, parseCalendarDateToUtcMs } from "@utils/time";
import { Plain } from "@utils/types";
import type { personalizationOptions } from "@/cdn/personalization/personalization.shared";

export function calculateUserStreak(
    streakStartDate: string | Date | null,
    lastWatchDate: string | Date | null,
    timezone: string = "UTC"
): number {
    if (streakStartDate == null || lastWatchDate == null) {
        return 0;
    }

    const startUtcMs = parseCalendarDateToUtcMs(streakStartDate);
    const lastUtcMs = parseCalendarDateToUtcMs(lastWatchDate);
    if (startUtcMs === null || lastUtcMs === null || lastUtcMs < startUtcMs) {
        return 0;
    }

    const todayUtcMs = getTodayUtcMsInTimezone(timezone);
    const daysSinceLastWatch = Math.round((todayUtcMs - lastUtcMs) / MS_PER_DAY);
    if (daysSinceLastWatch > 1) {
        return 0;
    }

    return Math.round((lastUtcMs - startUtcMs) / MS_PER_DAY) + 1;
}

// Streak Transformation

export interface UserTransformStreakInput {
    streakStartDate: string | Date | null;
    lastWatchDate: string | Date | null;
    timezone: string;
}

export interface UserTransformStreakOutput {
    streak: number;
}

export const userTransformStreak = generateTransformer({
    delete: ["streakStartDate", "lastWatchDate"],
    map: (user: Plain<UserTransformStreakInput>): Plain<UserTransformStreakOutput> => ({
        streak: calculateUserStreak(user.streakStartDate, user.lastWatchDate, user.timezone),
    }),
});

// Public User Transformation

export interface UserTransformPublicInput {
    email: string;
}

export interface UserTransformPublicOutput { }

export const userTransformPublic = generateTransformer({
    delete: ["email"],
    map: (_user: Plain<UserTransformPublicInput>): Plain<UserTransformPublicOutput> => ({}),
});

// Old Avatar Cleanup Transformation

export interface UserTransformOldAvatarInput {
    oldAvatarId: string | null;
}

export interface UserTransformOldAvatarOutput { }

export const userTransformOldAvatar = generateTransformer({
    delete: ["oldAvatarId"],
    map: (_row: Plain<UserTransformOldAvatarInput>): Plain<UserTransformOldAvatarOutput> => ({}),
});

// Avatar URL Transformation

export interface UserTransformAvatarUrlInput {
    avatarId: string | null;
}

export interface UserTransformAvatarUrlOutput {
    avatarUrl: string | null;
}

export const userTransformAvatarUrl = generateTransformer({
    delete: ["avatarId"],
    map: (user: Plain<UserTransformAvatarUrlInput>): Plain<UserTransformAvatarUrlOutput> => ({
        avatarUrl: user.avatarId ? `/cdn/avatar/${user.avatarId}.webp` : null,
    }),
});

// Stats Transformation

export interface UserTransformStatsInput {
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

export interface UserTransformStatsOutput {
    stats: {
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
    };
}

export const userTransformStats = generateTransformer({
    delete: [
        "finishedAnimeCount",
        "watchingAnimeCount",
        "delayedAnimeCount",
        "droppedAnimeCount",
        "watchedEpisodesCount",
        "watchedMinutesEstimate",
        "ratedAnimeCount",
        "avgGrade",
        "commentsCount",
        "commentedAnimesCount",
        "favoriteGenre",
    ],
    map: (user: Plain<UserTransformStatsInput>): Plain<UserTransformStatsOutput> => ({
        stats: {
            finishedAnimeCount: user.finishedAnimeCount,
            watchingAnimeCount: user.watchingAnimeCount,
            delayedAnimeCount: user.delayedAnimeCount,
            droppedAnimeCount: user.droppedAnimeCount,
            watchedEpisodesCount: user.watchedEpisodesCount,
            watchedMinutesEstimate: user.watchedMinutesEstimate,
            ratedAnimeCount: user.ratedAnimeCount,
            avgGrade: user.avgGrade,
            commentsCount: user.commentsCount,
            commentedAnimesCount: user.commentedAnimesCount,
            favoriteGenre: user.favoriteGenre,
        },
    }),
});
// Customization URL Transformation

export const toPersonalizationUrl = (
    type: keyof typeof personalizationOptions,
    slug: string
): string => `/cdn/personalization/${type}/${slug}`;

export interface UserTransformCustomizationUrlInput {
    profileFrameSlug: string | null;
    profileBackgroundSlug: string | null;
}

export interface UserTransformCustomizationUrlOutput {
    profileFrameUrl: string | null;
    profileBackgroundUrl: string | null;
}

export const userTransformCustomizationUrl = generateTransformer({
    delete: ["profileFrameSlug", "profileBackgroundSlug"],
    map: (user: Plain<UserTransformCustomizationUrlInput>): Plain<UserTransformCustomizationUrlOutput> => ({
        profileFrameUrl: user.profileFrameSlug
            ? toPersonalizationUrl("frame", user.profileFrameSlug)
            : null,
        profileBackgroundUrl: user.profileBackgroundSlug
            ? toPersonalizationUrl("background", user.profileBackgroundSlug)
            : null,
    }),
});

export const toUserModel = <
    T extends Plain<UserTransformStreakInput> &
    Plain<UserTransformAvatarUrlInput> &
    Plain<UserTransformCustomizationUrlInput>
>(row: T) =>
    userTransformCustomizationUrl(userTransformAvatarUrl(userTransformStreak(row)));
