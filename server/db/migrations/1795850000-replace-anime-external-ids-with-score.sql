-- migrate:up
ALTER TABLE public.animes
  DROP COLUMN IF EXISTS mal_id,
  DROP COLUMN IF EXISTS anilist_id,
  DROP COLUMN IF EXISTS hikka_id,
  DROP COLUMN IF EXISTS imdb_id,
  ADD COLUMN score REAL;

-- migrate:down
ALTER TABLE public.animes
  DROP COLUMN IF EXISTS score,
  ADD COLUMN mal_id BIGINT UNIQUE,
  ADD COLUMN anilist_id BIGINT UNIQUE,
  ADD COLUMN hikka_id TEXT UNIQUE,
  ADD COLUMN imdb_id TEXT UNIQUE;
