/** The schemas of the procedures `datastore.bucket.*`. */

import { MAX_READ_BYTES } from "@procedures/media";
import * as z from "zod";
import { name } from "../catalog/schema.js";
import type { FileInfo, FileMetadata } from "../contract/bucket.js";
import { RefusedSchema, type DocumentPlace, type OpenStoreRefusal } from "../document/procedure-schemas.js";

/** The input of `datastore.bucket.versions` and `datastore.bucket.restore`. The container has the shape `file`. */
export interface BucketFileInput extends DocumentPlace {
  /** The name of the file. */
  readonly name: string;
}

/** The input of `datastore.bucket.read`. */
export interface BucketReadInput extends BucketFileInput {
  /** The first byte. The default is 0. */
  readonly offset?: number | undefined;
  /** The most bytes of the answer. The default is `MAX_READ_BYTES` of `@procedures/media`, and it is also the maximum. */
  readonly length?: number | undefined;
  /** The version. The default is the last one. */
  readonly version?: string | undefined;
}

/** The input of `datastore.bucket.put`. It has `base64` or `upload`, and not the two of them. */
export interface BucketPutInput extends BucketFileInput {
  /** The media type, for example `image/png`. */
  readonly type: string;
  /** The bytes of a small file as base64 text. */
  readonly base64?: string | undefined;
  /** The id of a complete file of the media store of the host. A large file comes through `media.*`, which continues after a cut. */
  readonly upload?: string | undefined;
  readonly metadata?: FileMetadata | undefined;
  /** The time in seconds after which the store has no such file. The default is the time limit of the container. */
  readonly seconds?: number | undefined;
  /** The version of the current file, or `null` for none. */
  readonly expectedVersion?: string | null | undefined;
}

/** The input of `datastore.bucket.delete`. */
export interface BucketDeleteInput extends BucketFileInput {
  /** The time in seconds in which `datastore.bucket.restore` gives the file back. */
  readonly graceSeconds?: number | undefined;
  readonly expectedVersion?: string | null | undefined;
}

/** The output of `datastore.bucket.read`. The file is `null` when the bucket has no such file or version. */
export type BucketReadOutput = { readonly ok: true; readonly file: { readonly info: FileInfo; readonly offset: number; readonly base64: string } | null } | OpenStoreRefusal;

/** The output of `datastore.bucket.put`. */
export type BucketPutOutput = { readonly ok: true; readonly info: FileInfo } | OpenStoreRefusal;

/** The output of `datastore.bucket.versions`. */
export type BucketVersionsOutput = { readonly ok: true; readonly versions: readonly FileInfo[] } | OpenStoreRefusal;

/** The output of `datastore.bucket.delete` and `datastore.bucket.restore`. */
export type BucketWriteOutput = { readonly ok: true; /** The answer is `false` when there was no file for the call. */ readonly changed: boolean } | OpenStoreRefusal;

/** The output of `datastore.bucket.sweep`. */
export type BucketSweepOutput = { readonly ok: true; readonly count: number } | OpenStoreRefusal;

const PLACE = {
  store: name("The id of a store of the host"),
  container: name("The id or the name of a container of the shape file"),
};
const FILE = { ...PLACE, name: z.string().min(1).describe("The name of the file, for example 2026/fern.jpg") };
const METADATA = z.record(z.string(), z.string());
const EXPECTED = z.string().nullable().optional().describe("The version of the current file, or null for none. The store refuses the call when a different version is there");

/** The input schema of `datastore.bucket.sweep`. */
export const BucketPlaceSchema: z.ZodType<DocumentPlace> = z.strictObject(PLACE);

/** The input schema of `datastore.bucket.versions` and `datastore.bucket.restore`. */
export const BucketFileInputSchema: z.ZodType<BucketFileInput> = z.strictObject(FILE);

/** The input schema of `datastore.bucket.read`. */
export const BucketReadInputSchema: z.ZodType<BucketReadInput> = z.strictObject({
  ...FILE,
  offset: z.number().int().min(0).optional().describe("The first byte. The default is 0"),
  length: z.number().int().min(1).max(MAX_READ_BYTES).optional().describe(`The most bytes of the answer. The default is ${MAX_READ_BYTES}`),
  version: z.string().optional().describe("The version of the file. The default is the last one"),
});

/** The input schema of `datastore.bucket.put`. */
export const BucketPutInputSchema: z.ZodType<BucketPutInput> = z
  .strictObject({
    ...FILE,
    type: z.string().min(1).describe("The media type, for example image/png"),
    base64: z.string().optional().describe("The bytes of a small file as base64 text. A large file uses upload"),
    upload: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .optional()
      .describe("The id of a complete file of the media store of the host. A client sends a large file there first, and that upload continues after a cut"),
    metadata: METADATA.optional().describe("The metadata of the file: a text for each name. A query on the files of the container reads it"),
    seconds: z.number().positive().optional().describe("The time in seconds after which the store has no such file. The default is the time limit of the container"),
    expectedVersion: EXPECTED,
  })
  .refine(({ base64, upload }) => (base64 === undefined) !== (upload === undefined), "A file has base64 or upload, and not the two of them");

/** The input schema of `datastore.bucket.delete`. */
export const BucketDeleteInputSchema: z.ZodType<BucketDeleteInput> = z.strictObject({
  ...FILE,
  graceSeconds: z.number().positive().optional().describe("The time in seconds in which datastore.bucket.restore gives the file back. The default is no such time"),
  expectedVersion: EXPECTED,
});

const InfoSchema = z.object({
  name: z.string().describe("The name of the file"),
  type: z.string().describe("The media type"),
  size: z.number().int().describe("The size of the file in bytes"),
  version: z.string().describe("The version of the file. Each write gives a new one"),
  time: z.string().optional().describe("The time of the write, in ISO 8601"),
  metadata: METADATA.optional().describe("The metadata of the file"),
});

/** The output schema of `datastore.bucket.read`. */
export const BucketReadOutputSchema: z.ZodType<BucketReadOutput> = z.union([
  z.object({
    ok: z.literal(true),
    file: z
      .object({ info: InfoSchema.describe("The version that the bytes are from"), offset: z.number().int().describe("The first byte of the answer"), base64: z.string().describe("The bytes as base64 text") })
      .nullable()
      .describe("The part of the file, or null when the bucket has no such file or version"),
  }),
  RefusedSchema,
]) as unknown as z.ZodType<BucketReadOutput>;

/** The output schema of `datastore.bucket.put`. */
export const BucketPutOutputSchema: z.ZodType<BucketPutOutput> = z.union([z.object({ ok: z.literal(true), info: InfoSchema.describe("The new version") }), RefusedSchema]) as unknown as z.ZodType<BucketPutOutput>;

/** The output schema of `datastore.bucket.versions`. */
export const BucketVersionsOutputSchema: z.ZodType<BucketVersionsOutput> = z.union([
  z.object({ ok: z.literal(true), versions: z.array(InfoSchema).describe("The versions of the file, the last one first") }),
  RefusedSchema,
]) as unknown as z.ZodType<BucketVersionsOutput>;

/** The output schema of `datastore.bucket.delete` and `datastore.bucket.restore`. */
export const BucketWriteOutputSchema: z.ZodType<BucketWriteOutput> = z.union([
  z.object({ ok: z.literal(true), changed: z.boolean().describe("false when there was no file for the call") }),
  RefusedSchema,
]) as unknown as z.ZodType<BucketWriteOutput>;

/** The output schema of `datastore.bucket.sweep`. */
export const BucketSweepOutputSchema: z.ZodType<BucketSweepOutput> = z.union([
  z.object({ ok: z.literal(true), count: z.number().int().describe("The number of the files whose bytes went") }),
  RefusedSchema,
]) as unknown as z.ZodType<BucketSweepOutput>;
