import { deleteHTTPOutbox, failedHTTPOutbox, getHTTPOutboxList, GetHTTPOutboxListRow } from "@sqlc/http_outbox_sql";
import * as config from "@config";
import { Meilisearch } from "meilisearch";
import { ANIME_SYNC_LOCK } from "./animeSyncLock";
import { Pool } from "pg"

const MAX_TASK_RETRY_TIME_MS = 5 * 60 * 1_000; // 5 minutes

interface Logger {
  info(msg: string): void,
  warn(msg: string): void,
  error(msg: string): void,
}

const meili = new Meilisearch({ host: config.MEILI_HOST, apiKey: config.MEILI_MASTER_KEY });

async function dispatchHttpOutboxUnit(httpTask: GetHTTPOutboxListRow): Promise<boolean> {
  const url = new URL(httpTask.url);
  const isMeili = url.host === config.MEILI_HOST;
  const hasBody = httpTask.method !== "GET" && httpTask.method !== "HEAD" && httpTask.body != null;

  const headers: Record<string, string> = {};
  if (httpTask.contentType) {
    headers["Content-Type"] = httpTask.contentType;
  }
  if (isMeili) {
    headers["Authorization"] = `Bearer ${config.MEILI_MASTER_KEY}`;
  }

  const response = await fetch(url, {
    method: httpTask.method,
    headers: headers,
    body: hasBody ? httpTask.body : undefined
  });
  if (!response.ok || !isMeili || ["GET", "HEAD"].includes(httpTask.method)) return response.ok;

  const body = await response.json();
  if (!body || typeof body !== "object" || !("taskUid" in body)) return false;
  const { taskUid } = body;
  if (typeof taskUid !== "number" || !Number.isSafeInteger(taskUid) || taskUid < 0) return false;
  const task = await meili.tasks.waitForTask(taskUid, { timeout: 3 * 60 * 1_000 }); // 3 minutes
  return task.status === "succeeded";
}

export const workerTick = <LOGGER extends Logger>(pg: Pool, log: LOGGER) => async () => {
  if (pg.ending || pg.ended) return;

  try {
    const con = await pg.connect();

    try {
      await con.query("BEGIN;");

      const lock = await con.query("SELECT pg_try_advisory_xact_lock_shared($1) AS acquired", [ANIME_SYNC_LOCK]);
      if (!lock.rows[0].acquired) {
        await con.query("ROLLBACK");
        return;
      }

      const outboxTasksList = await getHTTPOutboxList(con);
      if (outboxTasksList.length > 0) log.info(`got ${outboxTasksList.length} tasks`);

      const tasksExecutionResults = await Promise.all(
        outboxTasksList.map(e => dispatchHttpOutboxUnit(e)
          .catch((e) => {
            log.error(e);
            return false;
          })
        )
      );

      let success = 0;
      let failed = 0;
      for (let taskResultIndex = 0; taskResultIndex < outboxTasksList.length; taskResultIndex++) {
        const outboxTask = outboxTasksList[taskResultIndex];
        const outboxTaskResult = tasksExecutionResults[taskResultIndex];
        if (!outboxTask || outboxTaskResult === undefined) continue;

        try {
          if (outboxTaskResult) {
            await deleteHTTPOutbox(con, { outboxId: outboxTask.outboxId });
            success++;
          } else if (outboxTask.attempts > 100) {
            await deleteHTTPOutbox(con, { outboxId: outboxTask.outboxId });
            log.warn(`removed outbox ${ outboxTask.outboxId } due to tries exceed`);
            failed++;
          } else {
            await failedHTTPOutbox(con, {
              outboxId: outboxTask.outboxId,
              nextTryMs: Math.floor(Math.min(MAX_TASK_RETRY_TIME_MS, Math.pow(2, outboxTask.attempts) * 1_000))
            });
            failed++;
          }
        } catch(e) {
          log.error(String(e));
        }
      }

      if (success + failed > 0)
        log.info(`${success + failed} processed: ${success} succeeded, ${failed} failed`);

      await con.query("COMMIT;");
    } catch(e) {
      await con.query("ROLLBACK;").catch(_ => {});
      throw e;
    } finally {
      con.release();
    }
  } catch(e) {
    log.error(String(e));
  }
};

export const runHttpOutboxCron = <LOGGER extends Logger>(pg: Pool, log: LOGGER, intervalMs: number) => {
  const interval = setInterval(async () => {
    if (pg.ending || pg.ended) {
      clearInterval(interval);
      return;
    }

    await workerTick(pg, log)();
  }, intervalMs)
}
