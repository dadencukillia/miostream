import type { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions } from "fastify";
import * as schemas from "./personalization.schema";
import * as controllers from "./personalization.controller";
import { AvatarErrors } from "./personalization.errors";
import { Pool } from "pg";
import { RedisClientPoolType } from "@redis/client";
import { grantAuthMiddleware } from "@/api/auth/auth.middleware";

export const supportedFormats = ["webp", "png", "avif", "gif"] as const;

export interface CDNStorageParams {
  sizes: ("original"|"half"|number)[],
  formats: ("original"|(typeof supportedFormats[number]))[],
  quality: number,
  animated: boolean,
  onDelete: (slug: string, db: Pool, redis: RedisClientPoolType) => Promise<void>,
}

export const personalizationOptions = {
  frame: {
    sizes: [384, "original"], // 384 is avatar size multiplied by 1.5
    formats: ["webp"],
    quality: 0.9,
    animated: true,
    onDelete: async (_a, _b, _c) => {}
  },
  background: {
    sizes: ["original", 1920, 1280, 640],
    formats: ["webp"],
    quality: 0.9,
    animated: true,
    onDelete: async (_a, _b, _c) => {}
  }
} as const satisfies Record<string, CDNStorageParams>;

const requireAdmin = grantAuthMiddleware({ userHasRole: ["admin"] });

const modulePlugin: FastifyPluginAsync = async (fastify: FastifyInstance, _opts: FastifyPluginOptions) => {
  AvatarErrors.setupErrorHandler(fastify);

  fastify.get('/:type/:slug', { schema: schemas.GetImageSchema }, controllers.getImageController);
  fastify.put('/:type/:slug', { schema: schemas.PutImageSchema, preHandler: requireAdmin }, controllers.putImageController);
  fastify.delete('/:type/:slug', { schema: schemas.DeleteImageSchema, preHandler: requireAdmin }, controllers.deleteImageController);
};

export default modulePlugin;
