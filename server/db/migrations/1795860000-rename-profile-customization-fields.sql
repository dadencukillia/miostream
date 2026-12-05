-- migrate:up
ALTER TABLE public.users
ADD COLUMN profile_frame_slug TEXT,
ADD COLUMN profile_background_slug TEXT;

UPDATE public.users
SET
    profile_frame_slug = NULLIF(
        regexp_replace (profile_frame_url, '^.*/', ''),
        ''
    ),
    profile_background_slug = NULLIF(
        regexp_replace (profile_background_url, '^.*/', ''),
        ''
    )
WHERE
    profile_frame_url IS NOT NULL
    OR profile_background_url IS NOT NULL;

ALTER TABLE public.users
DROP COLUMN profile_frame_url,
DROP COLUMN profile_background_url;

-- migrate:down
ALTER TABLE public.users
ADD COLUMN profile_frame_url TEXT,
ADD COLUMN profile_background_url TEXT;

UPDATE public.users
SET
    profile_frame_url = CASE
        WHEN profile_frame_slug IS NOT NULL THEN '/cdn/personalization/frame/' || profile_frame_slug
        ELSE NULL
    END,
    profile_background_url = CASE
        WHEN profile_background_slug IS NOT NULL THEN '/cdn/personalization/background/' || profile_background_slug
        ELSE NULL
    END
WHERE
    profile_frame_slug IS NOT NULL
    OR profile_background_slug IS NOT NULL;

ALTER TABLE public.users
DROP COLUMN profile_frame_slug,
DROP COLUMN profile_background_slug;