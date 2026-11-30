import type { FastifyPluginAsync } from "fastify";
import anime from "./anime/anime.plugin";
import user from "./user/user.plugin";
import list from "./list/list.plugin";
import comment from "./comment/comment.plugin";
import auth from "./auth/auth.plugin";
import schedule from "./schedule/schedule.plugin";
import episode from "./episode/episode.plugin";
import room from "./room/room.plugin";

const plugin: FastifyPluginAsync = async (fastify, _opts) => {
  fastify.register(user, { prefix: "/user" });
  fastify.register(anime, { prefix: "/anime" });
  fastify.register(list, { prefix: "/list" });
  fastify.register(comment, { prefix: "/anime/:animeId/comment" });
  fastify.register(auth, { prefix: "/auth" });
  fastify.register(schedule, { prefix: "/schedule" });
  fastify.register(episode, { prefix: "/anime/:animeId/episode" });
  fastify.register(room, { prefix: "/room" });
};

export default plugin;
