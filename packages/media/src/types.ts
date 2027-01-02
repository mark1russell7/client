/**
 * The input and the output of the procedures of this package.
 *
 * The bytes of a chunk go as canonical base64 text, because each transport of the peer (HTTP, WebSocket, MCP) sends
 * JSON. The store checks each document with `checkMediaDocument`, so the schema of a document here is only its shape.
 */

import * as z from "zod";
import { isMediaId } from "./document.js";
import { isMediaName, isOwnerToken, MAX_READ_BYTES } from "./media-store.js";
import type { FileText } from "./media-text.js";
import { isJsonPointer, MAX_REF_NAME } from "./reference.js";

/** The most bytes of one chunk: 4 MiB, the limit `MAX_READ_BYTES` of a read. Over HTTP, the default limit of a body is 1 MiB, so a client sends 512 KiB or fewer. */
export const MAX_CHUNK_BYTES: number = MAX_READ_BYTES;

/** The most characters of the base64 text of one chunk. */
const MAX_CHUNK_BASE64 = 4 * Math.ceil(MAX_CHUNK_BYTES / 3);

const nameSchema = z
  .string()
  .refine(isMediaName, { message: "A name of a document has 1 to 200 characters of A-Z a-z 0-9 . _ + -, and is not . or .." })
  .describe("The name of the document in the store, for example note-2026-11-29");

const idSchema = z
  .string()
  .refine(isMediaId, { message: "An id is a SHA-256 in 64 lowercase hex characters" })
  .describe("The id of a file: the SHA-256 of its bytes, in 64 lowercase hex characters");

const tokenSchema = z
  .string()
  .refine(isOwnerToken, { message: "An owner token has 22 to 128 characters of A-Z a-z 0-9 _ -" })
  .optional()
  .describe("The owner token from the answer of media.put. A document with an owner needs it");

const idsSchema = z.array(z.string()).describe("The ids of the files whose bytes the store does not have, in sorted order");

/** The schema of the name of a file: it tells the kind of an office document and of an old text file. */
const fileNameSchema = z.string().min(1).max(MAX_REF_NAME).describe("The name of the file, for example plan.docx. Its extension tells the kind of an office document");

const rangeSchema = z.object({
  start: z.number().int().describe("The first byte"),
  end: z.number().int().describe("The byte after the last byte"),
});

const rangesSchema = z.array(rangeSchema).describe("The ranges of the bytes that the store has, in their normal form");

/** The shape of a media document. The store checks the rest. */
export interface MediaDocumentShape {
  $media: Record<string, unknown>;
  $data: unknown;
}

const documentSchema: z.ZodType<MediaDocumentShape> = z.object({
  $media: z.record(z.string(), z.unknown()).describe("The table of the files: each entry by its id"),
  $data: z.unknown().describe("The record of the app"),
});

// =============================================================================
// media.put: keep a document at once, and give the files that the store does not have
// =============================================================================

/** The input of `media.put`. */
export interface MediaPutInput {
  name: string;
  document: unknown;
  /**
   * The owner token. A document with an owner needs its token. For a name with no owner, the store takes this token,
   * or makes a new token.
   */
  token?: string | undefined;
  /** True keeps the document that the store has under the name, and makes the store wait for its files again. */
  keep?: boolean | undefined;
}

export const MediaPutInputSchema: z.ZodType<MediaPutInput> = z.object({
  name: nameSchema,
  document: z.unknown().describe("The media document: $media, the table of its files, and $data, the record of the app"),
  token: tokenSchema,
  keep: z.boolean().optional().describe("True keeps the document that the store has under the name, and makes the store wait for its files again. The default is false: the document replaces it"),
});

/** The output of `media.put`. */
export interface MediaPutOutput {
  name: string;
  missing: string[];
  /** The owner token of the document. Each later call of the upload sends it. A store without owners gives none. */
  token?: string | undefined;
}

export const MediaPutOutputSchema: z.ZodType<MediaPutOutput> = z.object({
  name: z.string().describe("The name of the document"),
  missing: idsSchema,
  token: z.string().optional().describe("The owner token of the document. Send it with each later call of the upload, and keep it secret"),
});

// =============================================================================
// media.want: the files of a document that the store does not have
// =============================================================================

/** The input of `media.want`. */
export interface MediaWantInput {
  name: string;
  /** The owner token from the answer of `media.put`. */
  token?: string | undefined;
}

export const MediaWantInputSchema: z.ZodType<MediaWantInput> = z.object({ name: nameSchema, token: tokenSchema });

/** The output of `media.want`. */
export interface MediaWantOutput {
  name: string;
  missing: string[];
}

export const MediaWantOutputSchema: z.ZodType<MediaWantOutput> = z.object({
  name: z.string().describe("The name of the document"),
  missing: idsSchema,
});

// =============================================================================
// media.chunk: the bytes of one file at an offset
// =============================================================================

/** The input of `media.chunk`. */
export interface MediaChunkInput {
  id: string;
  offset: number;
  base64: string;
  /** The owner token from the answer of `media.put`. */
  token?: string | undefined;
}

export const MediaChunkInputSchema: z.ZodType<MediaChunkInput> = z.object({
  id: idSchema,
  token: tokenSchema,
  offset: z.number().int().min(0).describe("The position of the first byte of the chunk in the file"),
  base64: z
    .string()
    .min(4)
    .max(MAX_CHUNK_BASE64)
    .describe("The bytes of the chunk, 1 byte to 4 MiB, as canonical base64 text (RFC 4648, with padding)"),
});

/** The output of `media.chunk`. */
export interface MediaChunkOutput {
  id: string;
  size: number;
  state: "partial" | "complete";
  received: number;
  ranges: { start: number; end: number }[];
}

export const MediaChunkOutputSchema: z.ZodType<MediaChunkOutput> = z.object({
  id: z.string().describe("The id of the file"),
  size: z.number().int().describe("The number of bytes of the file"),
  state: z.enum(["partial", "complete"]).describe("partial while bytes are missing, complete after the check of the SHA-256"),
  received: z.number().int().describe("The number of bytes that the store has"),
  ranges: rangesSchema,
});

// =============================================================================
// media.status: a document with the state of each file in the store
// =============================================================================

/** The input of `media.status`. */
export interface MediaStatusInput {
  name: string;
  /** The owner token from the answer of `media.put`. */
  token?: string | undefined;
}

export const MediaStatusInputSchema: z.ZodType<MediaStatusInput> = z.object({ name: nameSchema, token: tokenSchema });

/** The state of one file in the output of `media.status`. */
export interface MediaStatusFile {
  id: string;
  path: string;
  type: string;
  size: number;
  state: "pending" | "partial" | "complete" | "embedded" | "linked";
  received: number;
  ranges: { start: number; end: number }[];
}

/** The output of `media.status`. */
export interface MediaStatusOutput {
  name: string;
  document: MediaDocumentShape;
  files: MediaStatusFile[];
  missing: string[];
}

export const MediaStatusOutputSchema: z.ZodType<MediaStatusOutput> = z.object({
  name: z.string().describe("The name of the document"),
  document: documentSchema.describe("The document, with the state of each file from the store"),
  files: z
    .array(
      z.object({
        id: z.string().describe("The id of the file"),
        path: z.string().describe("The JSON Pointer of the file in $data"),
        type: z.string().describe("The media type of the file"),
        size: z.number().int().describe("The number of bytes of the file"),
        state: z.enum(["pending", "partial", "complete", "embedded", "linked"]).describe("The state of the file in the store"),
        received: z.number().int().describe("The number of bytes that the store has"),
        ranges: rangesSchema,
      }),
    )
    .describe("Each file of the document, in the sorted order of the ids"),
  missing: idsSchema,
});

// =============================================================================
// media.read: a range of the bytes of a complete file
// =============================================================================

/** The input of `media.read`. */
export interface MediaReadInput {
  id: string;
  offset?: number | undefined;
  length?: number | undefined;
}

export const MediaReadInputSchema: z.ZodType<MediaReadInput> = z.object({
  id: idSchema,
  offset: z.number().int().min(0).optional().describe("The position of the first byte to read. The default is 0"),
  length: z
    .number()
    .int()
    .min(0)
    .max(MAX_CHUNK_BYTES)
    .optional()
    .describe("The number of bytes to read, at most 4 MiB. The default is the bytes to the end, at most 4 MiB"),
});

/** The output of `media.read`. */
export interface MediaReadOutput {
  id: string;
  size: number;
  offset: number;
  base64: string;
}

export const MediaReadOutputSchema: z.ZodType<MediaReadOutput> = z.object({
  id: z.string().describe("The id of the file"),
  size: z.number().int().describe("The number of bytes of all the file"),
  offset: z.number().int().describe("The position of the first byte of the range in the file"),
  base64: z.string().describe("The bytes of the range as canonical base64 text (RFC 4648, with padding)"),
});

// =============================================================================
// media.ref.read: a range of the bytes of a file, through a document that references it
// =============================================================================

const KIND = /^[a-z][a-z0-9-]{0,39}$/;

/** This function tells if a text is the kind of a holding document: 1 to 40 characters of a-z 0-9 -, with a letter first. */
export function isHolderKind(text: unknown): text is string {
  return typeof text === "string" && KIND.test(text);
}

/** The input of `media.ref.read`. */
export interface MediaRefReadInput {
  /** The kind of the holding document, for example `page` or `board`. */
  kind: string;
  /** The id of the holding document. */
  holder: string;
  /** The JSON Pointer of the reference value in the holding document. */
  path: string;
  /** The id of the file that the caller expects. When the document references another file at the path, the answer is `NOT_FOUND`. */
  file?: string | undefined;
  offset?: number | undefined;
  length?: number | undefined;
}

/** The fields that name a reference in a holding document. */
const refShape = {
  kind: z
    .string()
    .refine(isHolderKind, { message: "A kind has 1 to 40 characters of a-z 0-9 -, with a letter first" })
    .describe("The kind of the document that holds the reference, for example page or board"),
  holder: z.string().min(1).max(200).describe("The id of the document that holds the reference"),
  path: z
    .string()
    .max(2048)
    .refine(isJsonPointer, { message: 'A path is a JSON Pointer: "" or a text that starts with "/"' })
    .describe("The JSON Pointer of the reference value in the document, for example /blocks/hero/props/image"),
  file: idSchema.optional().describe("The id of the file that you expect at the path. Another file at the path gives NOT_FOUND"),
};

export const MediaRefReadInputSchema: z.ZodType<MediaRefReadInput> = z.object({
  ...refShape,
  offset: z.number().int().min(0).optional().describe("The position of the first byte to read. The default is 0"),
  length: z
    .number()
    .int()
    .min(0)
    .max(MAX_CHUNK_BYTES)
    .optional()
    .describe("The number of bytes to read, at most 4 MiB. The default is the bytes to the end, at most 4 MiB. 0 gives only the size"),
});

/** The code of an answer with no bytes. */
export type MediaRefReadCode = "NOT_FOUND" | "NOT_COMPLETE" | "BAD_RANGE";

/** The output of `media.ref.read`. */
export type MediaRefReadOutput =
  | { ok: true; file: string; type?: string | undefined; size: number; offset: number; base64: string }
  | { ok: false; code: MediaRefReadCode };

export const MediaRefReadOutputSchema: z.ZodType<MediaRefReadOutput> = z.union([
  z.object({
    ok: z.literal(true),
    file: z.string().describe("The id of the file"),
    type: z.string().optional().describe("The media type that the reference gives"),
    size: z.number().int().describe("The number of bytes of all the file"),
    offset: z.number().int().describe("The position of the first byte of the range in the file"),
    base64: z.string().describe("The bytes of the range as canonical base64 text (RFC 4648, with padding)"),
  }),
  z.object({
    ok: z.literal(false),
    code: z
      .enum(["NOT_FOUND", "NOT_COMPLETE", "BAD_RANGE"])
      .describe("NOT_FOUND: no such document or reference, or no right to the document. NOT_COMPLETE: the store waits for bytes. BAD_RANGE: the range is not in the file"),
  }),
]);

// =============================================================================
// media.text and media.ref.text: the text of a file, for a search or a sort
// =============================================================================

/** The input of `media.text`. */
export interface MediaTextInput {
  id: string;
  /** The name of the file. Its extension tells the kind of an office document. */
  name?: string | undefined;
}

export const MediaTextInputSchema: z.ZodType<MediaTextInput> = z.object({ id: idSchema, name: fileNameSchema.optional() });

const textSchema: z.ZodType<FileText> = z.union([
  z.object({
    state: z.literal("ready"),
    text: z.string().describe("The text of the file"),
    cut: z.boolean().describe("True when the file has more text than the limit of the host"),
  }),
  z.object({
    state: z.enum(["none", "failed"]).describe("none: the file has no text to read. failed: the read of the file failed"),
    why: z.string().describe("The cause, for a person"),
  }),
]);

/** The output of `media.text`. */
export interface MediaTextOutput {
  id: string;
  size: number;
  text: FileText;
}

export const MediaTextOutputSchema: z.ZodType<MediaTextOutput> = z.object({
  id: z.string().describe("The id of the file"),
  size: z.number().int().describe("The number of bytes of the file"),
  text: textSchema,
});

/** The input of `media.ref.text`. */
export interface MediaRefTextInput {
  /** The kind of the holding document, for example `page` or `board`. */
  kind: string;
  /** The id of the holding document. */
  holder: string;
  /** The JSON Pointer of the reference value in the holding document. */
  path: string;
  /** The id of the file that the caller expects. When the document references another file at the path, the answer is `NOT_FOUND`. */
  file?: string | undefined;
}

export const MediaRefTextInputSchema: z.ZodType<MediaRefTextInput> = z.object(refShape);

/** The output of `media.ref.text`. */
export type MediaRefTextOutput = { ok: true; file: string; size: number; text: FileText } | { ok: false; code: Exclude<MediaRefReadCode, "BAD_RANGE"> };

export const MediaRefTextOutputSchema: z.ZodType<MediaRefTextOutput> = z.union([
  z.object({
    ok: z.literal(true),
    file: z.string().describe("The id of the file"),
    size: z.number().int().describe("The number of bytes of the file"),
    text: textSchema,
  }),
  z.object({
    ok: z.literal(false),
    code: z.enum(["NOT_FOUND", "NOT_COMPLETE"]).describe("NOT_FOUND: no such document or reference, or no right to the document. NOT_COMPLETE: the store waits for bytes"),
  }),
]);
