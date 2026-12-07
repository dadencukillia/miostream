import sharp from "sharp";
import type { Pool } from "pg";
import type { FastifyBaseLogger } from "fastify";
import type { S3Client } from "@aws-sdk/client-s3";
import type { RedisClientPoolType } from "redis";
import { AvatarErrors, UserErrors } from "../user.errors";
import {
    removeAvatarById,
    setAvatarById
} from "@/cdn/avatar/avatar.shared";
import {
    updateUserAvatarReturningOld,
    type UpdateUserAvatarReturningOldRow
} from "@sqlc/users_sql";
import type * as dto from "../user.dto";
import { toUserModel, userTransformOldAvatar } from "../user.model";
import { cacheDel } from "@utils/cache";
import { userByIdCacheKey } from "./user.service";
import { userStatsByIdCacheKey } from "./userStats.service";

const AVATAR_WIDTH = 256;
const AVATAR_HEIGHT = 256;
const WEBP_QUALITY = 80;

export async function updateUserAvatarImage(
    s3: S3Client,
    db: Pool,
    logger: FastifyBaseLogger,
    userId: string,
    imageContent: Buffer,
    redis?: RedisClientPoolType
): Promise<dto.UserType> {
    const newAvatarId = crypto.randomUUID();

    // Process image

    let webpImage: Buffer;

    try {
        webpImage = await sharp(imageContent)
            .resize(AVATAR_WIDTH, AVATAR_HEIGHT, { fit: "cover" })
            .webp({ quality: WEBP_QUALITY })
            .toBuffer();
    } catch (e) {
        logger.error(e);
        throw AvatarErrors.error("invalid-image").withDetails(e);
    }

    // Store new avatar file

    try {
        await setAvatarById(s3, newAvatarId, webpImage);
    } catch (e) {
        logger.error(e);
        throw AvatarErrors.error("new-avatar-s3-store").withDetails(e);
    }

    // Update avatar in the database

    let dbResponse: UpdateUserAvatarReturningOldRow | null;

    try {
        dbResponse = await updateUserAvatarReturningOld(db, {
            userId: userId,
            newAvatarId: newAvatarId
        });
    } catch (e) {
        logger.error(e);
        await removeAvatarById(s3, newAvatarId);
        throw AvatarErrors.error("update-avatar-db").withDetails(e);
    }

    if (dbResponse == null) {
        await removeAvatarById(s3, newAvatarId);
        throw UserErrors.error("user-not-found");
    }

    await cacheDel(redis, userByIdCacheKey(userId), userStatsByIdCacheKey(userId));

    // Remove old avatar file

    if (dbResponse.oldAvatarId) {
        try {
            await removeAvatarById(s3, dbResponse.oldAvatarId);
        } catch (e) {
            logger.error(e);
            throw AvatarErrors.error("avatar-s3-remove").withDetails(e);
        }
    }

    return toUserModel(userTransformOldAvatar(dbResponse));
}

export async function resetUserAvatar(
    s3: S3Client,
    db: Pool,
    logger: FastifyBaseLogger,
    userId: string,
    redis?: RedisClientPoolType
): Promise<dto.UserType> {
    // Update avatar id in database, return old

    let dbResponse: UpdateUserAvatarReturningOldRow | null;

    try {
        dbResponse = await updateUserAvatarReturningOld(db, {
            userId: userId,
            newAvatarId: null
        });
    } catch (e) {
        logger.error(e);
        throw AvatarErrors.error("update-avatar-db").withDetails(e);
    }

    if (dbResponse == null) {
        throw UserErrors.error("user-not-found");
    }

    if (dbResponse.oldAvatarId == null) {
        throw AvatarErrors.error("already-no-avatar");
    }

    await cacheDel(redis, userByIdCacheKey(userId), userStatsByIdCacheKey(userId));

    // Remove old avatar image file in S3

    try {
        await removeAvatarById(s3, dbResponse.oldAvatarId);
    } catch (e) {
        logger.error(e);
        throw AvatarErrors.error("avatar-s3-remove").withDetails(e);
    }

    return toUserModel(userTransformOldAvatar(dbResponse));
}
