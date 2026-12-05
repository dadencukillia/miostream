import type { Static } from "typebox";
import type * as schemas from "./personalization.schema";
import type { ErrorResponseReturnType } from "@lib/errorsCollection";

export type GetImageRequestQueriesType = Static<typeof schemas.GetImageRequestQueries>;
export type ImageRequestParamsType = Static<typeof schemas.ImageRequestParams>;
export type ImageBinaryDataType = Buffer;
export type PutImageResponseType = Static<typeof schemas.PutImageResponse>;
export type GetImageReturnType = null|ImageBinaryDataType|ErrorResponseReturnType;
export type PutImageReturnType = PutImageResponseType|ErrorResponseReturnType;
export type DeleteImageReturnType = null|ErrorResponseReturnType;
