/**
 * The checks of the answers of the store. A network can cut an answer, and a transport then gives the text of the cut
 * body and no error. Such an answer gets a new try, as a cut of the connection does.
 *
 * The checks look only at the fields that the upload reads, so a page does not load the schemas of the procedures.
 */

import { isRecord } from "@mark1russell7/optional/read";
import type { MediaChunkOutput, MediaPutOutput, MediaStatusOutput } from "./types.js";

/** The error of an answer with a wrong form. `isRetryableUploadError()` gives true for it. */
class MediaAnswerError extends Error {
  override readonly name = "MediaAnswerError";
  readonly code = "BAD_ANSWER";
  readonly retryable = true;

  constructor(procedure: string) {
    super(`The answer of media.${procedure} does not have the form of the procedure`);
  }
}

const isTexts = (value: unknown): boolean => Array.isArray(value) && value.every((text) => typeof text === "string");

const isRange = (value: unknown): boolean => isRecord(value) && Number.isSafeInteger(value["start"]) && Number.isSafeInteger(value["end"]);

const isFile = (value: unknown): boolean =>
  isRecord(value) &&
  typeof value["id"] === "string" &&
  typeof value["state"] === "string" &&
  Number.isSafeInteger(value["size"]) &&
  Array.isArray(value["ranges"]) &&
  value["ranges"].every(isRange);

/** This function gives the answer of `media.put`, or throws for an answer with another form. */
export function putAnswer(value: unknown): MediaPutOutput {
  if (isRecord(value) && isTexts(value["missing"]) && (value["token"] === undefined || typeof value["token"] === "string")) return value as unknown as MediaPutOutput;
  throw new MediaAnswerError("put");
}

/** This function gives the answer of `media.status`, or throws for an answer with another form. */
export function statusAnswer(value: unknown): MediaStatusOutput {
  if (isRecord(value) && isRecord(value["document"]) && isTexts(value["missing"]) && Array.isArray(value["files"]) && value["files"].every(isFile)) return value as unknown as MediaStatusOutput;
  throw new MediaAnswerError("status");
}

/** This function gives the answer of `media.chunk`, or throws for an answer with another form. */
export function chunkAnswer(value: unknown): MediaChunkOutput {
  if (isRecord(value) && (value["state"] === "partial" || value["state"] === "complete") && Number.isSafeInteger(value["received"])) return value as unknown as MediaChunkOutput;
  throw new MediaAnswerError("chunk");
}
