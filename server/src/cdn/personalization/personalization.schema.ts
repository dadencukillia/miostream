import { Type } from "typebox";
import type { FastifySchema } from "fastify";
import { ErrorResponse } from "@lib/errorsCollection";
import { StringEnum } from "@utils/types";
import { personalizationOptions, supportedFormats } from "./personalization.shared";

const CDN_TAG = "CDN";

export const GetImageRequestQueries = Type.Object({
  format: Type.Optional(StringEnum(supportedFormats, {
    description: "Image return format (in case if the personalization type supports it)",
  })),
  width: Type.Optional(Type.Number({
    minimum: 1,
    description: "Chooses the closest image to the specified width (px)",
    examples: [1280],
  }))
}, { additionalProperties: false });

export const ImageRequestParams = Type.Object({
  type: StringEnum(Object.getOwnPropertyNames(personalizationOptions), {
    description: "Personalization type identifier",
    minLength: 1
  }),
  slug: Type.String({
    description: "Personalization art object identifier",
    examples: [ "beach-wars" ],
    minLength: 1,
    maxLength: 255,
    pattern: "^[-a-z]+$"
  }),
}, { additionalProperties: false });

export const ImageBinaryData = Type.Any({ description: "Image binary data" });

export const PutImageResponse = Type.Object({
  ok: Type.Literal(true),
  url: Type.String({
    format: "url",
    description: "URL to view the stored image",
    examples: ["/cdn/personalization/frame/beach-wars"]
  }),
  variants: Type.Array(Type.Object({
    format: Type.String({
      description: "Available image formats",
      examples: ["webp", "png"]
    }),
    size: Type.Number({
      minimum: 1,
      description: "Available image sizes",
      examples: [1920, 1280, 640]
    }),
  }))
});

export const GetImageSchema: FastifySchema = {
  tags: [CDN_TAG],
  summary: "Returns personalization art image",
  params: ImageRequestParams,
  querystring: GetImageRequestQueries,
  response: {
    200: ImageBinaryData,
    304: Type.Null(),
    404: ErrorResponse,
    500: ErrorResponse,
  }
};

export const PutImageSchema: FastifySchema = {
  tags: [CDN_TAG],
  summary: "Replaces personalization art image",
  params: ImageRequestParams,
  body: ImageBinaryData,
  response: {
    200: PutImageResponse,
    201: PutImageResponse,
    400: ErrorResponse,
    415: ErrorResponse,
    500: ErrorResponse,
  }
};

export const DeleteImageSchema: FastifySchema = {
  tags: [CDN_TAG],
  summary: "Removes personalization art image",
  params: ImageRequestParams,
  response: {
    204: Type.Null(),
    404: ErrorResponse,
    500: ErrorResponse,
  }
};
