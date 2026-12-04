import type { S3Client } from "@aws-sdk/client-s3";
import { getImageCheckETag, getManifest, ManifestEntry, ImageS3Response, removeManifest, removeImagesVariants, generateImageSetManifest, GeneratedImage, setImage, setManifest, removeImage, lockRedis, unlockRedis } from "./personalization.repo";
import { CDNStorageParams, personalizationOptions, supportedFormats } from "./personalization.shared";
import { PersonalizationErrors } from "./personalization.errors";
import { Pool } from "pg";
import { RedisClientPoolType } from "redis";
import { PutImageResponseType } from "./personalization.dto";

// Services

export async function getTheBestPreferedImageOption(
  s3: S3Client,
  type: keyof typeof personalizationOptions,
  slug: string,
  preferedFormat?: typeof supportedFormats,
  preferedSize?: number,
): Promise<ManifestEntry> {
  const opts = personalizationOptions[type];

  let entries: ManifestEntry[]|null = null;
  try {
    entries = await getManifest(s3, type, slug);
  } catch(e) {
    throw PersonalizationErrors.error("s3-read-storage").withDetails(e);
  }

  if (!entries) throw PersonalizationErrors.error("set-not-found");

  const getOriginalSize = () => {
    const entry = entries.filter(v => v.size === "original" || v.size === "half")[0];
    if (!entry) return null;

    return (entry.size === "half") ? entry.realSize * 2 : entry.realSize;
  };

  const getOriginalFormat = () => {
    const entry = entries.filter(v => v.format === "original")[0];
    if (!entry) return null;

    return entry.realFormat;
  };

  const originalSize = getOriginalSize();
  const originalFormat = getOriginalFormat();

  const sizePriorityOrder: number[] = [preferedSize ?? -1].concat(
    opts.sizes.map((e: CDNStorageParams["sizes"][number]) => {
      if (e === "original") return originalSize ?? -1;
      if (e === "half") return originalSize ? originalSize * 2 : -1;
      return e;
    })
  ).filter(e => e > 0);

  const formatPriorityOrder: string[] = [preferedFormat?.toString() ?? null].concat(
    opts.formats.map((e: CDNStorageParams["formats"][number]): string|null => {
      if (e === "original") return originalFormat;
      return e.toString();
    })
  ).filter(e => e !== null);

  const formatPriceToSize = 200; // The correct format cost on comparison with size
  // 200 is blurred difference for image sizes
  const entryScores = entries.map(e => {
    let formatScore = formatPriorityOrder.indexOf(e.realFormat);
    if (formatScore === -1) formatScore = formatPriorityOrder.length;

    const sizeScore = Math.abs(e.realSize - (sizePriorityOrder[0] ?? 0)); // The cheapest size for server on fallback

    return {
      score: sizeScore + formatScore * formatPriceToSize,
      item: e
    };
  });

  const bestResult = entryScores.sort((a, b) => a.score - b.score)[0];
  return bestResult!.item;
}

export async function getImage(
  s3: S3Client,
  etag: string,
  type: keyof typeof personalizationOptions,
  slug: string,
  format: CDNStorageParams["formats"][number],
  size: CDNStorageParams["sizes"][number],
): Promise<ImageS3Response|true> {
  try {
    const image = await getImageCheckETag(s3, etag, type, slug, format, size);
    if (image === null) throw PersonalizationErrors.error("image-not-found");

    return image;
  } catch(e) {
    throw PersonalizationErrors.error("s3-read-storage");
  }
}

export async function fillImageSet(
  s3: S3Client,
  type: keyof typeof personalizationOptions,
  slug: string,
  originalImage: Buffer,
  redis?: RedisClientPoolType,
): Promise<{
  created: boolean,
  variants: PutImageResponseType["variants"]
}> {
  const lockId = redis ? await lockRedis(redis, type, slug) : null;

  try {
    let images: GeneratedImage[] = [];
    try {
      images = await generateImageSetManifest(originalImage, type);
    } catch(e) {
      throw PersonalizationErrors.error("couldnt-generate-image-variants").withDetails(e);
    }

    if (images.length === 0) throw PersonalizationErrors.error("image-doesnt-fit");

    let prevManifest: ManifestEntry[]|null;
    try {
      prevManifest = await getManifest(s3, type, slug);
    } catch(e) {
      throw PersonalizationErrors.error("s3-read-storage").withDetails(e);
    }

    try {
      Promise.all(images.map(async image => {
        return setImage(s3, type, slug, image.manifest.format, image.manifest.size, image.mimetype, image.data);
      }));
    } catch(e) {
      throw PersonalizationErrors.error("s3-write-storage").withDetails(e);
    }

    try {
      await setManifest(s3, type, slug, images.map(v => v.manifest));
    } catch(e) {
      throw PersonalizationErrors.error("s3-write-storage").withDetails(e);
    }

    const variants = images.map(v => ({
      size: v.manifest.realSize,
      format: v.manifest.format,
    }));

    if (prevManifest) {
      try {
        await Promise.all(prevManifest.filter(e => {
          return images.every(i => i.manifest.format !== e.format || i.manifest.size !== e.size);
        }).map(v => removeImage(s3, type, slug, v.format, v.size)));
      } catch(e) {
        throw PersonalizationErrors.error("couldnt-clear-vestiges").withDetails(e);
      }

      return {
        created: false,
        variants
      };
    } else {
      return {
        created: true,
        variants
      };
    }
  } catch(e) {
    throw e;
  } finally {
    if (lockId && redis) unlockRedis(redis, type, slug, lockId);
  }
}

export async function removeImageSet(
  s3: S3Client,
  db: Pool,
  redis: RedisClientPoolType,
  type: keyof typeof personalizationOptions,
  slug: string,
) {
  const lockId = await lockRedis(redis, type, slug);

  try {
    try {
      await personalizationOptions[type].onDelete(slug, db, redis);
    } catch(e) {
      throw PersonalizationErrors.error("cant-reset-profile-fields").withDetails(e);
    }

    let setFound = false;
    try {
      const manifest = await removeManifest(s3, type, slug);
      if (manifest !== null) setFound = true;
    } catch(e) {
      throw PersonalizationErrors.error("set-manifest-remove-failed").withDetails(e);
    }

    if (!setFound) {
      throw PersonalizationErrors.error("set-not-found");
    }

    try {
      await removeImagesVariants(s3, type, slug);
    } catch(e) {
      throw PersonalizationErrors.error("set-images-remove-failed");
    }
  } catch(e) {
    throw e;
  } finally {
    await unlockRedis(redis, type, slug, lockId);
  }
}
