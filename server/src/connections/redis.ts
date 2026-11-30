import type { Connection } from "@lib/connector";
import * as config from "@config";
import { createClientPool, RedisClientPool } from "redis";


export const RedisConnection: Connection<RedisClientPool> = {
  /**
    * An Redis connection establisher for fastify-connector-plugin
    * Adds an "redis" decorator for the fastify instance
    *
    * @example
    * ```typescript
    * // fastify-connector-plugin adjustments
    * fastify.register(connector, {
    *   retries: 3,
    *   interval: 15 * 1000, // 15 seconds
    *   connections: [
    *     RedisConnection
    *   ],
    * });
    *
    * await fastify.ready();
    *
    * const result = await fastify.redis.get("counter:hits");
    * ```
    */

  name: "redis",

  async initFunc(fastify) {
    const client = createClientPool({
      url: config.REDIS_HOST
    });
    
    client.on("error", (err) => fastify.log.error(err));
    await client.connect();

    const pingResponse = await client?.ping();
    if (!pingResponse) throw new Error("no ping response");

    return client;
  },

  async dropFunc(_fastify, instance) {
    instance.destroy();
  }
};
