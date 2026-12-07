import type { PoolClient } from "pg";
import { RedisClientPoolType } from "redis";
import { checkItemExistence, lockRedis, unlockRedis } from "./personalization.repo";
import { S3Client } from "@aws-sdk/client-s3";
import {
  clearUsersProfileBackgroundBySlug,
  clearUsersProfileFrameBySlug,
} from "@sqlc/users_sql";

export const supportedFormats = ["webp", "png", "jpeg", "gif"] as const;

export interface CDNStorageParams {
  sizes: ("original" | "half" | number)[],
  formats: ("original" | (typeof supportedFormats[number]))[],
  quality: number,
  animated: boolean,
  onDelete: (slug: string, client: PoolClient, redis: RedisClientPoolType) => Promise<void>,
}

export const personalizationOptions = {
  frame: {
    sizes: [384, "original"], // 384 is avatar size multiplied by 1.5
    formats: ["webp"],
    quality: 90,
    animated: true,
    onDelete: (slug, client, _redis) => clearUsersProfileFrameBySlug(client, { slug })
  },
  background: {
    sizes: ["original", 1920, 1280, 640],
    formats: ["webp"],
    quality: 90,
    animated: true,
    onDelete: (slug, client, _redis) => clearUsersProfileBackgroundBySlug(client, { slug })
  }
} as const satisfies Record<string, CDNStorageParams>;

// Helpers

export const lockRedisPersonalization = async <T extends Error>(
  redis: RedisClientPoolType,
  type: string,
  slug: string,
  fallback?: T
): Promise<string> => {
  try {
    return await lockRedis(redis, type, slug);
  } catch (e) {
    if (fallback) throw fallback;
    throw e;
  }
}

export const unlockRedisPersonalization = async <T extends Error>(
  redis: RedisClientPoolType,
  type: string,
  slug: string,
  lockId: string,
  fallback?: T
): Promise<void> => {
  try {
    await unlockRedis(redis, type, slug, lockId);
  } catch (e) {
    if (fallback) throw fallback;
    throw e;
  }
}

export const checkPersonalizationItemExistence = async <T extends Error>(
  s3: S3Client,
  type: string,
  slug: string,
  fallback?: T
) => {
  try {
    return await checkItemExistence(s3, type, slug);
  } catch (e) {
    if (fallback) throw fallback;
    throw e;
  }

}
