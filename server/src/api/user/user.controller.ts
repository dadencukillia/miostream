import type { FastifyRequest, FastifyReply } from "fastify";
import { UserErrors } from "./user.errors";
import type * as dto from "./user.dto";
import * as services from "./services/user.service";
import * as avatarServices from "./services/avatar.service";
import * as userStatsServices from "./services/userStats.service";
import { isSafeHttpUrl } from "@utils/urls";
import { isValidTimezone } from "@utils/timezones";
import { isUuid, normalizeUuid } from "@utils/uuid";
import { isReservedNickname } from "@utils/nickname";
import { transformOk } from "@utils/transformers";
import {
    checkPersonalizationItemExistence,
    lockRedisPersonalization,
    unlockRedisPersonalization,
} from "@/cdn/personalization/personalization.shared";

export const createUser = async (
    request: FastifyRequest<{ Body: dto.CreateUserRequestPayloadType }>,
    reply: FastifyReply<{ Body: dto.CreateUserRequestPayloadType; Reply: dto.CreateUserReturnType }>
) => {
    // TODO(auth): take googleId/email from a verified Google ID token, not from body.
    const { password, googleId, timezone, nickname } = request.body;

    if (!password && !googleId) throw UserErrors.error("user-invalid");
    if (timezone && !isValidTimezone(timezone)) throw UserErrors.error("user-invalid");
    if (isUuid(nickname) || isReservedNickname(nickname)) throw UserErrors.error("user-invalid");

    const user = await services.createUser(request.server.pg, request.body, request.server.redis);
    return reply.status(201).send(transformOk(user));
};

export const getUser = async (
    request: FastifyRequest<{ Params: dto.UserIdentifierRequestParamsType }>,
    reply: FastifyReply<{ Params: dto.UserIdentifierRequestParamsType; Reply: dto.GetUserReturnType }>
) => {
    const { identifier } = request.params;

    const user = isUuid(identifier)
        ? await services.getPublicUserById(request.server.pg, normalizeUuid(identifier)!, request.server.redis)
        : await services.getPublicUserByNickname(request.server.pg, identifier, request.server.redis);

    return reply.status(200).send(transformOk(user));
};

export const getUserStats = async (
    request: FastifyRequest<{ Params: dto.UserIdentifierRequestParamsType }>,
    reply: FastifyReply<{
        Params: dto.UserIdentifierRequestParamsType;
        Reply: dto.GetUserStatsReturnType;
    }>
) => {
    const { identifier } = request.params;

    const profile = isUuid(identifier)
        ? await userStatsServices.getPublicUserStatsById(
            request.server.pg,
            normalizeUuid(identifier)!,
            request.server.redis
        )
        : await userStatsServices.getPublicUserStatsByNickname(
            request.server.pg,
            identifier,
            request.server.redis
        );

    return reply.status(200).send(transformOk(profile));
};

export const getMe = async (
    request: FastifyRequest<{}>,
    reply: FastifyReply<{ Reply: dto.GetMeUserReturnType }>
) => {
    const user = await services.getUserById(request.server.pg, request.auth!.userId, request.server.redis);
    return reply.status(200).send(transformOk(user));
};

export const deleteUser = async (
    request: FastifyRequest<{}>,
    reply: FastifyReply<{ Reply: dto.DeleteUserReturnType }>
) => {
    await services.deleteUserById(request.server.pg, request.auth!.userId, request.server.redis);
    return reply.status(204).send(null);
};

export const deleteUserById = async (
    request: FastifyRequest<{ Params: dto.UserIdRequestParamsType }>,
    reply: FastifyReply<{ Params: dto.UserIdRequestParamsType; Reply: dto.DeleteUserByIdReturnType }>
) => {
    await services.deleteUserById(request.server.pg, request.params.userId, request.server.redis);
    return reply.status(204).send(null);
};

export const updateUserProfile = async (
    request: FastifyRequest<{ Body: dto.UpdateUserProfileRequestPayloadType }>,
    reply: FastifyReply<{ Body: dto.UpdateUserProfileRequestPayloadType; Reply: dto.UpdateUserProfileReturnType }>
) => {
    const { timezone, nickname, fullName } = request.body;

    if (timezone !== undefined && !isValidTimezone(timezone)) throw UserErrors.error("user-invalid");
    if (nickname !== undefined && (nickname.trim().length === 0 || isUuid(nickname) || isReservedNickname(nickname))) {
        throw UserErrors.error("user-invalid");
    }
    if (fullName !== undefined && fullName.trim().length === 0) throw UserErrors.error("user-invalid");

    const user = await services.updateUserProfile(
        request.server.pg,
        request.auth!.userId,
        request.body,
        request.server.redis
    );
    return reply.status(200).send(transformOk(user));
};

export const updateUserAvatar = async (
    request: FastifyRequest<{ Body: dto.UpdateUserAvatarRequestPayloadType }>,
    reply: FastifyReply<{ Body: dto.UpdateUserAvatarRequestPayloadType; Reply: dto.UpdateUserAvatarReturnType }>
) => {
    const user = await avatarServices.updateUserAvatarImage(
        request.server.s3,
        request.server.pg,
        request.log,
        request.auth!.userId,
        Buffer.from(request.body, "base64"),
        request.server.redis
    );
    return reply.status(200).send(transformOk(user));
};

export const deleteUserAvatar = async (
    request: FastifyRequest<{}>,
    reply: FastifyReply<{ Reply: dto.DeleteUserAvatarReturnType }>
) => {
    await avatarServices.resetUserAvatar(
        request.server.s3,
        request.server.pg,
        request.log,
        request.auth!.userId,
        request.server.redis
    );
    return reply.status(204).send(null);
};

export const creditUserStreak = async (
    request: FastifyRequest<{}>,
    reply: FastifyReply<{ Reply: dto.CreditUserStreakReturnType }>
) => {
    const user = await services.creditUserStreak(
        request.server.pg,
        request.auth!.userId,
        request.server.redis
    );
    return reply.status(200).send(transformOk(user));
};

export const updateUserCustomization = async (
    request: FastifyRequest<{ Body: dto.UpdateUserCustomizationRequestPayloadType }>,
    reply: FastifyReply<{ Body: dto.UpdateUserCustomizationRequestPayloadType; Reply: dto.UpdateUserCustomizationReturnType }>
) => {
    const { profileFrameSlug, profileBackgroundSlug } = request.body;

    if (profileFrameSlug === undefined && profileBackgroundSlug === undefined) {
        throw UserErrors.error("user-invalid");
    }

    const assets: Array<{
        type: "background" | "frame";
        slug: string;
        notFoundMessage: string;
    }> = [];

    if (profileBackgroundSlug != null) {
        assets.push({
            type: "background",
            slug: profileBackgroundSlug,
            notFoundMessage: "profile background not found",
        });
    }

    if (profileFrameSlug != null) {
        assets.push({
            type: "frame",
            slug: profileFrameSlug,
            notFoundMessage: "profile frame not found",
        });
    }

    const acquiredLocks: Array<{ type: "background" | "frame"; slug: string; lockId: string }> = [];

    try {
        for (const asset of assets) {
            const lockId = await lockRedisPersonalization(
                request.server.redis,
                asset.type,
                asset.slug
            );
            acquiredLocks.push({ type: asset.type, slug: asset.slug, lockId });
        }

        for (const asset of assets) {
            const exists = await checkPersonalizationItemExistence(
                request.server.s3,
                asset.type,
                asset.slug,
                UserErrors.error("user-storage-error")
            );
            if (!exists) {
                throw UserErrors.error("user-customization-not-found")
                    .withMessage(asset.notFoundMessage);
            }
        }

        const user = await services.updateUserCustomization(
            request.server.pg,
            request.auth!.userId,
            request.body,
            request.server.redis
        );
        return reply.status(200).send(transformOk(user));
    } finally {
        for (const lock of acquiredLocks.reverse()) {
            try {
                await unlockRedisPersonalization(
                    request.server.redis,
                    lock.type,
                    lock.slug,
                    lock.lockId
                );
            } catch (e) {
                request.log.error(e);
            }
        }
    }
};

export const updateUserStatus = async (
    request: FastifyRequest<{ Params: dto.UserIdRequestParamsType; Body: dto.UpdateUserStatusRequestPayloadType }>,
    reply: FastifyReply<{ Params: dto.UserIdRequestParamsType; Body: dto.UpdateUserStatusRequestPayloadType; Reply: dto.UpdateUserStatusReturnType }>
) => {
    const user = await services.updateUserStatus(
        request.server.pg,
        request.params.userId,
        request.body.userStatus,
        request.server.redis
    );
    return reply.status(200).send(transformOk(user));
};

export const updateUserRole = async (
    request: FastifyRequest<{ Params: dto.UserIdRequestParamsType; Body: dto.UpdateUserRoleRequestPayloadType }>,
    reply: FastifyReply<{ Params: dto.UserIdRequestParamsType; Body: dto.UpdateUserRoleRequestPayloadType; Reply: dto.UpdateUserRoleReturnType }>
) => {
    const user = await services.updateUserRole(
        request.server.pg,
        request.params.userId,
        request.body.userRole,
        request.server.redis
    );
    return reply.status(200).send(transformOk(user));
};

export const createUserLink = async (
    request: FastifyRequest<{ Body: dto.CreateUserLinkRequestPayloadType }>,
    reply: FastifyReply<{ Body: dto.CreateUserLinkRequestPayloadType; Reply: dto.CreateUserLinkReturnType }>
) => {
    const { userLinkUrl } = request.body;

    if (!isSafeHttpUrl(userLinkUrl)) throw UserErrors.error("user-invalid");

    const link = await services.createUserLink(
        request.server.pg,
        request.auth!.userId,
        userLinkUrl,
        request.server.redis
    );
    return reply.status(201).send(transformOk(link));
};

export const listUserLinks = async (
    request: FastifyRequest<{}>,
    reply: FastifyReply<{ Reply: dto.ListUserLinksReturnType }>
) => {
    const links = await services.listUserLinksByUserId(request.server.pg, request.auth!.userId, request.server.redis);
    return reply.status(200).send(transformOk({ links }));
};

export const listUserLinksByUserId = async (
    request: FastifyRequest<{ Params: dto.UserIdRequestParamsType }>,
    reply: FastifyReply<{ Params: dto.UserIdRequestParamsType; Reply: dto.ListUserLinksReturnType }>
) => {
    const links = await services.listUserLinksByUserId(request.server.pg, request.params.userId, request.server.redis);
    return reply.status(200).send(transformOk({ links }));
};

export const updateUserLink = async (
    request: FastifyRequest<{ Params: dto.UserLinkIdRequestParamsType; Body: dto.UpdateUserLinkRequestPayloadType }>,
    reply: FastifyReply<{ Params: dto.UserLinkIdRequestParamsType; Body: dto.UpdateUserLinkRequestPayloadType; Reply: dto.UpdateUserLinkReturnType }>
) => {
    const { userLinkUrl } = request.body;

    if (!isSafeHttpUrl(userLinkUrl)) throw UserErrors.error("user-invalid");

    const link = await services.updateUserLink(
        request.server.pg,
        request.auth!.userId,
        request.params.userLinkId,
        userLinkUrl,
        request.server.redis
    );
    return reply.status(200).send(transformOk(link));
};

export const deleteUserLink = async (
    request: FastifyRequest<{ Params: dto.UserLinkIdRequestParamsType }>,
    reply: FastifyReply<{ Params: dto.UserLinkIdRequestParamsType; Reply: dto.DeleteUserLinkReturnType }>
) => {
    await services.deleteUserLinkById(
        request.server.pg,
        request.auth!.userId,
        request.params.userLinkId,
        request.server.redis
    );
    return reply.status(204).send(null);
};
