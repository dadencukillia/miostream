import type { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions, FastifyRequest } from "fastify";
import * as schemas from "./personalization.schema";
import * as controllers from "./personalization.controller";
import { grantAuthMiddleware } from "@/api/auth/auth.middleware";
import { PersonalizationErrors } from "./personalization.errors";

const requireAdmin = grantAuthMiddleware({ userHasRole: ["admin"] });

const modulePlugin: FastifyPluginAsync = async (fastify: FastifyInstance, _opts: FastifyPluginOptions) => {
  PersonalizationErrors.setupErrorHandler(fastify, [PersonalizationErrors], true, true);

  fastify.addContentTypeParser(
    /^image\/.*/,
    { parseAs: "buffer" },
    async (_request: FastifyRequest, body: Buffer) => {
      return body;
    },
  );

  fastify.get('/:type/:slug', { schema: schemas.GetImageSchema }, controllers.getImageController);
  fastify.put('/:type/:slug', { schema: schemas.PutImageSchema, preHandler: requireAdmin }, controllers.putImageController);
  fastify.delete('/:type/:slug', { schema: schemas.DeleteImageSchema, preHandler: requireAdmin }, controllers.deleteImageController);
};

export default modulePlugin;
