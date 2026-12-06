import type { FastifyPluginAsync } from "fastify";
import room from "./room/room.plugin";

const plugin: FastifyPluginAsync = async (fastify, _opts) => {
    fastify.register(room, { prefix: "/room" });
};

export default plugin;
