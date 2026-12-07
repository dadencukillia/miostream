import { expect, test } from "bun:test";
import { HeadObjectCommand, NotFound, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import type { RedisClientPoolType } from "redis";
import sharp from "sharp";
import { getDatabasePool } from "../dbHelper";
import { getImage, fillImageSet, removeImageSet } from "@/cdn/personalization/personalization.service";
import { checkPersonalizationItemExistence } from "@/cdn/personalization/personalization.shared";
import { putImageController } from "@/cdn/personalization/personalization.controller";

type Command = HeadObjectCommand | GetObjectCommand | PutObjectCommand | DeleteObjectCommand;
const storage = (send: (command: Command) => Promise<unknown>) => ({ send }) as S3Client;
const missing = () => new NotFound({ $metadata: { httpStatusCode: 404 }, message: "missing" });
const db = getDatabasePool();

function lease() {
  let owner: string | undefined;
  return {
    expire: () => { owner = undefined; },
    redis: {
      set: async (_: string, id: string) => { if (owner) return null; owner = id; return "OK"; },
      eval: async (script: string, opts: { arguments: string[] }) => {
        if (owner !== opts.arguments[0]) return 0;
        if (script.includes('"del"')) owner = undefined;
        return 1;
      },
    } as unknown as RedisClientPoolType,
  };
}

test("invalid uploads fail before storage access", async () => {
  for (const [body, contentType, statusCode] of [
    [Buffer.from("data"), "image/unknown", 415],
    [{}, "application/json", 415],
    [{}, "image/png", 400],
  ] as const) {
    const request = { params: { type: "frame", slug: "test" }, headers: { "content-type": contentType }, body };
    await expect(putImageController(request as never, {} as never)).rejects.toMatchObject({ statusCode });
  }
});

test("missing image, storage failure, unchanged and modified images stay distinct", async () => {
  const read = (s3: S3Client) => getImage(s3, "cached", "frame", "test", "webp", "original");
  const failure = storage(async () => { throw new Error("permission denied"); });
  await expect(read(storage(async () => { throw missing(); }))).rejects.toMatchObject({ slug: "image-not-found" });
  await expect(read(failure)).rejects.toMatchObject({ slug: "s3-read-storage" });
  await expect(checkPersonalizationItemExistence(failure, "frame", "test", new Error("fallback"))).rejects.toThrow("fallback");
  expect(await read(storage(async () => ({ ETag: "cached" })))).toBe(true);
  const body = new Uint8Array([7]);
  expect(await read(storage(async () => ({ ETag: "new", ContentType: "image/png", Body: { transformToByteArray: async () => body } })))).toEqual({ etag: "new", body, mimetype: "image/png" });
});

test("an expired lease during an upload cannot let DELETE overtake it or publish a manifest", async () => {
  const { redis, expire } = lease();
  const started = Promise.withResolvers<void>(), finish = Promise.withResolvers<void>();
  const writes: string[] = [];
  const s3 = storage(async cmd => {
    if (cmd instanceof GetObjectCommand) return { Body: { transformToString: async () => "[]" } };
    if (cmd instanceof PutObjectCommand) {
      writes.push(cmd.input.Key!);
      started.resolve();
      await finish.promise;
    }
    return {};
  });
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } }).png().toBuffer();
  const upload = fillImageSet(s3, "frame", "race", png, db, redis);
  await Promise.race([started.promise, upload]);
  expire();
  try {
    await expect(removeImageSet(s3, db, redis, "frame", "race")).rejects.toMatchObject({ statusCode: 409 });
  } finally {
    finish.resolve();
  }
  await expect(upload).rejects.toMatchObject({ statusCode: 409 });
  expect(writes).toEqual(["frame.race.original.webp"]);
  await removeImageSet(s3, db, redis, "frame", "race");
});

test("an upload failure does not publish a manifest", async () => {
  const keys: string[] = [];
  const s3 = storage(async cmd => {
    if (cmd instanceof GetObjectCommand) return { Body: { transformToString: async () => "[]" } };
    keys.push(cmd.input.Key!);
    throw new Error("upload failed");
  });
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } }).png().toBuffer();
  await expect(fillImageSet(s3, "frame", "failed", png, db, lease().redis)).rejects.toMatchObject({ slug: "s3-write-storage" });
  expect(keys).toEqual(["frame.failed.original.webp"]);
});

test("DELETE retains the manifest on cleanup failure and removes it last on retry", async () => {
  const { redis } = lease();
  let exists = true, fail = true;
  const keys: string[] = [];
  const s3 = storage(async cmd => {
    if (cmd instanceof HeadObjectCommand && !exists) throw missing();
    if (cmd instanceof DeleteObjectCommand) {
      keys.push(cmd.input.Key!);
      if (cmd.input.Key === "frame.retry") exists = false;
      else if (fail) throw new Error("delete failed");
    }
    return {};
  });
  const remove = () => removeImageSet(s3, db, redis, "frame", "retry");
  await expect(remove()).rejects.toMatchObject({ slug: "set-images-remove-failed" });
  expect(exists).toBe(true);
  fail = false;
  await remove();
  expect(keys.at(-1)).toBe("frame.retry");
  await expect(remove()).rejects.toMatchObject({ slug: "set-not-found" });
});
