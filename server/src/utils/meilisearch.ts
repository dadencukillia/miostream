import * as config from "@config";
import { Config, Embedder, Filter, Index, MeilisearchErrorResponse, RecordAny } from "meilisearch";
import { ANIME_SYNC_LOCK } from "./animeSyncLock";
import { Client } from "pg";

export function embedderFromEnv(): Embedder|undefined {
  const embedderUrl = config.EMBEDDER_URL.trim();
  const embedderApiKey = config.EMBEDDER_API_KEY.trim();
  const embedderModel = config.EMBEDDER_MODEL.trim();

  if (embedderUrl === "" || embedderApiKey === "" || embedderModel === "") return undefined;

  return {
    "source": "rest",
    "url": embedderUrl,
    "apiKey": embedderApiKey,
    "request": {
      "model": embedderModel,
      "input": "{{text}}",
      "encoding_format": "float"
    },
    "response": {
      "data": [{ "embedding": "{{embedding}}" }]
    }
  }
}

export function hybridIndexGenerator(config: Config, embedder?: Embedder) {
  return async <T extends RecordAny>(uid: string, primaryKey: string): Promise<HybridIndex<T>> => {
    const embedderIndex = new HybridIndex<T>(config, uid, primaryKey);
    if (embedder) {
      await embedderIndex.setEmbedder(embedder);
    }
    return embedderIndex;
  };
}

export class HybridIndex<T extends RecordAny> extends Index<T> {
  private _embedderSet: boolean = false;
  private _locales: string[] = [];

  public setLocales(locales: string[]) {
    this._locales = locales;
  }

  public async setEmbedder(embedder: Embedder) {
    this._embedderSet = false;
    const task = await this.updateEmbedders({
      default: embedder
    });
    const info = await this.tasks.waitForTask(task.taskUid, { timeout: 0 });
    if (info.status !== "succeeded") throw new Error(info.error?.message ?? info.status);
    this._embedderSet = true;
  }

  public async hybridSearch(query: string, filter?: Filter) {
    return super.search(query, {
      hybrid: this._embedderSet ? {
        embedder: "default"
      } : undefined,
      locales: this._locales.length === 0 ? undefined : this._locales,
      filter,
      rankingScoreThreshold: 0.65,
      showRankingScore: true,
      limit: 10
    });
  }
}

export const envIndexGenerator = hybridIndexGenerator({
  host: config.MEILI_HOST,
  apiKey: config.MEILI_MASTER_KEY
}, embedderFromEnv());

export async function cliAddAnimes(animes: RecordAny[]) {
  if (animes.length === 0) {
    console.log("Nothing added");
    return;
  }

  const CHUNK_SIZE = 20;
  const chunksCount = Math.ceil(animes.length / CHUNK_SIZE);

  console.log(`Found ${animes.length} anime entries`);
  console.log(`Chunk by ${CHUNK_SIZE} anime entries`);

  const index = await envIndexGenerator("animes", "anime_id");

  const writer = Bun.stdout.writer();
  const printProgressLine = async (done: number) => {
    const progressLineLength = 30;
    const progressLineValue = Math.round(done / chunksCount * progressLineLength);
    const paddedDone = done.toString().padStart(progressLineLength.toString().length, "0");
    await writer.write(`  ${paddedDone}/${chunksCount}: [${ "▪".repeat(progressLineValue) }${ "▫".repeat(progressLineLength - progressLineValue) }]\r`);
    await writer.flush();
  };

  let done = 0;
  let failed = 0;
  const taskErrors: MeilisearchErrorResponse[] = [];
  for (let chunkIndex = 0; chunkIndex < chunksCount; chunkIndex++) {
    const chunkContent = animes.slice(chunkIndex * CHUNK_SIZE, (chunkIndex + 1) * CHUNK_SIZE);
    const task = await index.addDocuments(chunkContent);
    await printProgressLine(chunkIndex);

    const info = await index.tasks.waitForTask(task.taskUid, {
      timeout: 0
    });
    if (info.status === "succeeded") {
      done++;
    } else {
      failed++;
      if (info.error) taskErrors.push(info.error);
    }
  }

  await printProgressLine(done + failed);
  console.log("");

  console.log(`${done} chunks added successfully`);
  console.log(`${failed} chunks failed`);
  taskErrors.forEach(e => console.log(e));
  if (failed === chunksCount) throw new Error("All anime indexing chunks failed");
}

export async function cliSyncAnimeMeilisearch() {
  const client = new Client({ connectionString: config.DB_URL });
  await client.connect();

  try {
    await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
    await client.query("SELECT pg_advisory_xact_lock($1)", [ANIME_SYNC_LOCK]);
    const animes = await client.query(`SELECT anime_id AS "animeId", title_ua AS "titleUa", title_en AS "titleEn", title_original AS "titleOriginal", available FROM public.animes;`);
    await cliAddAnimes(animes.rows);
    await client.query("COMMIT");
  } finally {
    // Disconnect also releases the transaction lock on failure.
    await client.end();
  }
}
