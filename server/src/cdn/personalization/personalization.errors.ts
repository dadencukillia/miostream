import { ErrorsSet } from "@lib/errorsCollection";

export const PersonalizationErrors = new ErrorsSet("personalization", {
  "unreachable-s3-storage": [500, "couldn't reach the file storage"],
  "s3-read-storage": [500, "couldn't read the file storage"],
  "set-not-found": [404, "set is not found"],
  "image-not-found": [404, "image is not found"],
  "invalid-type-name": [400, "invalid personalization type"],
  "invalid-format-name": [400, "unsupported format type"],
});
