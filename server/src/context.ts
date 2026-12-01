import type { AuthContext } from "@/api/auth/auth.middleware";
import type { RedisConnection, PostgresConnection, S3Connection } from "./connections/prelude";
import type { ConnectionClient } from "@lib/connector";

declare module 'fastify' {
  interface FastifyInstance {
    s3: ConnectionClient<typeof S3Connection>;
    pg: ConnectionClient<typeof PostgresConnection>;
    redis: ConnectionClient<typeof RedisConnection>;
  }
  
  interface FastifyRequest {
		auth?: AuthContext;
	}
}
