import type { FastifyInstance, FastifyPluginAsync, FastifyPluginOptions } from "fastify";
import "@fastify/websocket";
import * as schemas from "./room.schema";
import * as controllers from "./room.controller";
import { RoomErrors } from "./room.errors";
import { AuthErrors } from "@/api/auth/auth.errors";
import { grantAuthMiddleware } from "@/api/auth/auth.middleware";

const requireAuth = grantAuthMiddleware();

const modulePlugin: FastifyPluginAsync = async (fastify: FastifyInstance, _opts: FastifyPluginOptions) => {
    RoomErrors.setupErrorHandler(fastify, [RoomErrors, AuthErrors], true, true);

    fastify.get(
        "/",
        {
            websocket: true,
            schema: schemas.ConnectRoomSchema,
            preHandler: requireAuth,
        },
        controllers.connectRoom
    );
};

export default modulePlugin;