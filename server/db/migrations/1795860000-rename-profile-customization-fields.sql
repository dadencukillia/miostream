-- migrate:up
ALTER TABLE public.users
    DROP COLUMN profile_frame_url,
    DROP COLUMN profile_background_url,
    ADD COLUMN profile_frame_slug TEXT,
    ADD COLUMN profile_background_slug TEXT;

-- migrate:down
ALTER TABLE public.users
    DROP COLUMN profile_frame_slug,
    DROP COLUMN profile_background_slug,
    ADD COLUMN profile_frame_url TEXT,
    ADD COLUMN profile_background_url TEXT;