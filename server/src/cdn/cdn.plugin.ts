import type { FastifyInstance, FastifyPluginOptions } from "fastify";
import avatar from "./avatar/avatar.plugin";
import animeCover from "./anime/anime.plugin";
import preview from "./preview/preview.plugin";
import personalization from "./personalization/personalization.plugin";

export default async function(fastify: FastifyInstance, _opts: FastifyPluginOptions) {
	fastify.register(preview, { prefix: "/preview" });
	fastify.register(avatar, { prefix: "/avatar" });
  fastify.register(animeCover, { prefix: "/anime" });
  fastify.register(personalization, { prefix: "/personalization" });
}
