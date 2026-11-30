import type { S3Client } from "@aws-sdk/client-s3";
import type { Pool } from 'pg';
import type { AuthContext } from "@/api/auth/auth.middleware";
import { RedisClientPool } from "redis";

declare module 'fastify' {
  interface FastifyInstance {
    s3: S3Client;
    pg: Pool;
    redis: RedisClientPool;
  }
  
  interface FastifyRequest {
		auth?: AuthContext;
	}
}
