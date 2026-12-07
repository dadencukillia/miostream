import type { Pool } from "pg";
import type { RedisClientPoolType } from "redis";
import * as commentsSqlc from "@sqlc/comments_sql";
import { CommentErrors } from "./comment.errors";
import type * as dto from "./comment.dto";
import { commentTransformAuthor } from "./comment.model";
import { cacheBumpVersion, cacheGetJson, cacheGetVersion, cacheSetJson } from "@utils/cache";

const DB_INVALID_ID_CODES: readonly string[] = ["22P02", "22003"];
const DB_INVALID_INPUT_CODES: readonly string[] = ["23514", "22P02", "22003", "22001"];
const COMMENTS_CACHE_TTL_SECONDS = 120;

const commentsVersionKey = (animeId: string): string =>
    `cache:comments:ver:${animeId.trim().toLowerCase()}`;

const commentsPageKey = (
    animeId: string,
    version: string,
    cursor: string,
    limit: number
): string => `cache:comments:${animeId.trim().toLowerCase()}:v${version}:c${cursor}:l${limit}`;

export const getComments = async (
    client: Pool,
    animeId: string,
    query: dto.GetCommentsRequestQueriesType,
    redis?: RedisClientPoolType
): Promise<dto.CommentsType> => {
    const maxCount = query.limit ?? 20;
    const lastLoadedId = query.cursor ?? "0";

    const version = await cacheGetVersion(redis, commentsVersionKey(animeId));
    const cacheKey = version ? commentsPageKey(animeId, version, lastLoadedId, maxCount) : null;

    const cached = cacheKey ? await cacheGetJson<dto.CommentsType>(redis, cacheKey) : null;
    if (cached) return cached;

    let commentsRaw: commentsSqlc.GetCommentsByAnimeIdRow[];

    try {
        commentsRaw = await commentsSqlc.getCommentsByAnimeId(client, {
            animeId,
            lastLoadedId,
            maxCount,
        });
    } catch (e: any) {
        if (DB_INVALID_ID_CODES.includes(e?.code)) {
            throw CommentErrors.error("comment-db-invalid-error").withDetails(e);
        }
        throw CommentErrors.error("comment-db-error").withDetails(e);
    }

    const comments: dto.CommentType[] = commentsRaw.map(commentTransformAuthor);

    const lastComment = commentsRaw.length === maxCount ? commentsRaw[commentsRaw.length - 1] : undefined;
    const nextCursor = lastComment ? String(lastComment.commentId) : null;

    const result: dto.CommentsType = {
        comments,
        nextCursor,
    };

    if (cacheKey) await cacheSetJson(redis, cacheKey, result, COMMENTS_CACHE_TTL_SECONDS);
    return result;
};

export const postComment = async (
    client: Pool,
    animeId: string,
    authorId: string,
    data: dto.PostCommentRequestPayloadType,
    redis?: RedisClientPoolType
): Promise<dto.CommentType> => {
    let created: commentsSqlc.CreateCommentRow | null;

    try {
        created = await commentsSqlc.createComment(client, {
            animeId,
            authorId,
            content: data.content.trim(),
        });
    } catch (e: any) {
        if (e?.code === "23503") {
            throw CommentErrors.error("comment-db-data-not-found").withDetails(e);
        }
        if (DB_INVALID_INPUT_CODES.includes(e?.code)) {
            throw CommentErrors.error("comment-db-invalid-error").withDetails(e);
        }
        throw CommentErrors.error("comment-db-error").withDetails(e);
    }

    if (!created) {
        throw CommentErrors.error("comment-db-error");
    }

    await cacheBumpVersion(redis, commentsVersionKey(animeId));
    return commentTransformAuthor(created);
};

export const updateComment = async (
    client: Pool,
    animeId: string,
    commentId: string,
    authorId: string,
    data: dto.UpdateCommentRequestPayloadType,
    redis?: RedisClientPoolType
): Promise<dto.CommentType> => {
    let updated: commentsSqlc.UpdateCommentRow | null;

    try {
        updated = await commentsSqlc.updateComment(client, {
            commentId,
            animeId,
            authorId,
            content: data.content.trim(),
        });
    } catch (e: any) {
        if (DB_INVALID_INPUT_CODES.includes(e?.code)) {
            throw CommentErrors.error("comment-db-invalid-error").withDetails(e);
        }
        throw CommentErrors.error("comment-db-error").withDetails(e);
    }

    if (!updated) {
        throw CommentErrors.error("comment-not-found");
    }

    await cacheBumpVersion(redis, commentsVersionKey(animeId));
    return commentTransformAuthor(updated);
};

export const deleteComment = async (
    client: Pool,
    animeId: string,
    commentId: string,
    userId: string,
    isPrivileged: boolean,
    redis?: RedisClientPoolType
): Promise<void> => {
    let deleted: commentsSqlc.DeleteCommentRow | null;

    try {
        deleted = await commentsSqlc.deleteComment(client, {
            commentId,
            animeId,
            authorId: userId,
            isPrivileged,
        });
    } catch (e: any) {
        if (DB_INVALID_ID_CODES.includes(e?.code)) {
            throw CommentErrors.error("comment-db-invalid-error").withDetails(e);
        }
        throw CommentErrors.error("comment-db-error").withDetails(e);
    }

    if (!deleted) {
        throw CommentErrors.error("comment-not-found");
    }

    await cacheBumpVersion(redis, commentsVersionKey(animeId));
};
