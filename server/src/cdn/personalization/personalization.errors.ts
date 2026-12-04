import { ErrorsSet } from "@lib/errorsCollection";

export const PersonalizationErrors = new ErrorsSet("personalization", {
  "unreachable-s3-storage": [500, "couldn't reach the file storage"],
  "unreachable-redis-storage": [500, "couldn't reach the cache storage"],
  "race-condition-conflict": [409, "another request in process"],
  "s3-read-storage": [500, "couldn't read the file storage"],
  "s3-write-storage": [500, "couldn't write into the file storage"],
  "set-not-found": [404, "set is not found"],
  "image-not-found": [404, "image is not found"],
  "unsupported-image-type": [415, "unsupported image content type"],
  "invalid-image-body": [400, "expected a binary image body"],
  "invalid-type-name": [400, "invalid personalization type"],
  "invalid-format-name": [400, "unsupported format type"],
  "cant-reset-profile-fields": [500, "profile fields reset failed"],
  "set-manifest-remove-failed": [500, "set manifest remove failed"],
  "set-images-remove-failed": [500, "set images remove failed"],
  "couldnt-generate-image-variants": [500, "couldn't generate image variants"],
  "image-doesnt-fit": [500, "image is too small or doesn't fit into this personalization type"],
  "couldnt-clear-vestiges": [500, "vestige images clearing failed"]
});
