import type { Connection } from "@lib/connector";
import * as config from "@config";
import { createClientPool, RedisClientPoolType } from "redis";


export const RedisConnection: Connection<RedisClientPoolType> = {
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
    let hasConnectedOnce = false;
    let maxStartupRetries = 5;

    const client = createClientPool({
      url: `redis://${config.REDIS_HOST}`,
      commandOptions: {
        // Keep cache operations from hanging when Redis is reachable but unresponsive.
        timeout: 250,
      },
      socket: {
        reconnectStrategy(retries) {
          if (hasConnectedOnce) {
            return Math.min(retries * 100, 3000);
          }

          if (retries >= maxStartupRetries) {
            return new Error(`Redis unreachable at startup after ${retries} retries`);
          }

          return Math.min(retries * 100, 1000);
        },
      },
    }).on("error", (err) => fastify.log.error(err));
    await client.connect();

    try {
      const pingResponse = await client?.ping();
      if (!pingResponse) {
        throw new Error("no ping response");
      }
    } catch(e) {
      client.destroy();
      throw e;
    }

    hasConnectedOnce = true;

    return client;
  },

  async dropFunc(_fastify, instance) {
    instance.destroy();
  }
};
