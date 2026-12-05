import { expect, test } from "bun:test";
import {
  createAnime,
  deleteAnimeCover,
  getAnime,
  getAnimeBySlug,
  setAnimeCover,
  updateAnime,
} from "@/api/anime/anime.service";
import { getDatabasePool } from "../dbHelper";

const db = getDatabasePool();

test("preserves external ids and score through create, read, and update", async () => {
  const suffix = crypto.randomUUID();
  const slug = `external-ids-${suffix}`;
  const malId = 1_000_000_000 + Math.floor(Math.random() * 1_000_000_000);
  const anilistId = 1_000_000_000 + Math.floor(Math.random() * 1_000_000_000);
  let animeId: string | undefined;

  try {
    const created = await createAnime(db, {
      slug,
      malId,
      anilistId,
      hikkaId: `hikka-${suffix}`,
      imdbId: "tt1234567",
      score: 8.5,
    });
    animeId = created.animeId;

    expect(created).toMatchObject({
      malId,
      anilistId,
      hikkaId: `hikka-${suffix}`,
      imdbId: "tt1234567",
      score: 8.5,
    });

    await expect(getAnime(db, created.animeId)).resolves.toMatchObject({
      malId,
      anilistId,
      hikkaId: `hikka-${suffix}`,
      imdbId: "tt1234567",
      score: 8.5,
    });
    await expect(getAnimeBySlug(db, slug)).resolves.toMatchObject({
      malId,
      anilistId,
      score: 8.5,
    });

    const updated = await updateAnime(db, created.animeId, {
      malId: null,
      imdbId: "tt7654321",
      score: 9.1,
    });

    expect(updated).toMatchObject({
      malId: null,
      anilistId,
      imdbId: "tt7654321",
      score: 9.1,
    });
  } finally {
    if (animeId) {
      await db.query("DELETE FROM outbox.http_outbox WHERE outbox_group = $1", [`anime:${animeId}`]);
      await db.query("DELETE FROM animes WHERE anime_id = $1", [animeId]);
    }
  }
});

test.each([
  { name: "anime patch", apply: (id: string) => updateAnime(db, id, { yearReleased: null }), cover: "keep" },
  { name: "set cover", apply: (id: string) => setAnimeCover(db, id), cover: "set" },
  { name: "delete cover", apply: (id: string) => deleteAnimeCover(db, id), cover: "clear" },
])("$name preserves fields changed by a concurrent edit", async ({ apply, cover }) => {
  const animeId = crypto.randomUUID();
  const initialCover = cover === "set" ? null : animeId;
  await db.query(
    "INSERT INTO animes (anime_id, slug, cover_id, year_released) VALUES ($1::uuid, $1::uuid::text, $2, 2020)",
    [animeId, initialCover],
  );

  const editor = await db.connect();
  let committed = false;
  let pending: Promise<unknown> | undefined;
  try {
    await editor.query("BEGIN");
    const { rows: [owner] } = await editor.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
    await editor.query(
      `UPDATE animes
       SET slug = 'edited-' || anime_id::text,
           title_ua = 'Edited UA', title_en = 'Edited EN', title_original = 'Edited original',
           anime_description = 'Edited description', production_studio = 'Edited studio',
           avg_episode_duration = 42, episodes_count = 6, anime_format = 'movie', available = false
       WHERE anime_id = $1`,
      [animeId],
    );
    pending = apply(animeId);
    void pending.catch(() => {});
    // Wait for PostgreSQL to confirm the second edit is blocked on the first.
    const deadline = Date.now() + 2_000;
    for (;;) {
      const { rows: [row] } = await db.query<{ blocked: boolean }>(
        "SELECT EXISTS (SELECT FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))) AS blocked",
        [owner.pid],
      );
      if (row.blocked) break;
      if (Date.now() >= deadline) throw new Error("Anime update did not wait for the concurrent edit");
      await Bun.sleep(10);
    }
    await editor.query("COMMIT");
    committed = true;
    await pending;

    const { rows: [anime] } = await db.query("SELECT * FROM animes WHERE anime_id = $1", [animeId]);
    expect(anime).toMatchObject({
      slug: `edited-${animeId}`,
      title_ua: "Edited UA",
      title_en: "Edited EN",
      title_original: "Edited original",
      anime_description: "Edited description",
      production_studio: "Edited studio",
      avg_episode_duration: 42,
      episodes_count: 6,
      anime_format: "movie",
      available: false,
      cover_id: cover === "clear" ? null : animeId,
      year_released: cover === "keep" ? null : 2020,
    });
  } finally {
    if (!committed) await editor.query("ROLLBACK");
    editor.release();
    await pending?.catch(() => {});
    await db.query("DELETE FROM outbox.http_outbox WHERE outbox_group = $1", [`anime:${animeId}`]);
    await db.query("DELETE FROM animes WHERE anime_id = $1", [animeId]);
  }
});
