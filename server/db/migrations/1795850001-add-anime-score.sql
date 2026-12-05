-- migrate:up
-- Adds the score column and defensively restores external ids for databases
-- that already applied the earlier destructive version of this migration.
ALTER TABLE public.animes
  ADD COLUMN IF NOT EXISTS mal_id BIGINT UNIQUE,
  ADD COLUMN IF NOT EXISTS anilist_id BIGINT UNIQUE,
  ADD COLUMN IF NOT EXISTS hikka_id TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS imdb_id TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS score REAL;

-- migrate:down
ALTER TABLE public.animes
  DROP COLUMN IF EXISTS score;
