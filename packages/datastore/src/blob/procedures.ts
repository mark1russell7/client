/**
 * The procedures `datastore.bucket.*`: the operations that only a container of the shape `file` has. They are the parts of
 * a large file, a file from an upload, the versions, the grace time of a delete, and the sweep. The procedures
 * `datastore.data.*` give the list of the files.
 */

import type { AnyProcedure, Effects, ProcedureContext } from "@procedures/client";
import { base64Size, decodeBase64, encodeBase64, MAX_READ_BYTES, MediaStoreError } from "@procedures/media";
import type { FileSource } from "../contract/bucket.js";
import type { DocumentPlace, OpenStoreRefusal } from "../document/procedure-schemas.js";
import { containerProcedures, READ_EFFECTS, type MakeOpenProcedure } from "../document/procedures.js";
import { DATASTORE_ATTRIBUTES } from "../telemetry.js";
import { fileFromMedia, type MediaReader } from "./from-media.js";
import {
  BucketDeleteInputSchema,
  BucketFileInputSchema,
  BucketPlaceSchema,
  BucketPutInputSchema,
  BucketPutOutputSchema,
  BucketReadInputSchema,
  BucketReadOutputSchema,
  BucketSweepOutputSchema,
  BucketVersionsOutputSchema,
  BucketWriteOutputSchema,
  type BucketDeleteInput,
  type BucketFileInput,
  type BucketPutInput,
  type BucketPutOutput,
  type BucketReadInput,
  type BucketReadOutput,
  type BucketSweepOutput,
  type BucketVersionsOutput,
  type BucketWriteOutput,
} from "./procedure-schemas.js";

/** An upload that a caller puts in a bucket. The id is the SHA-256 of the bytes of the file. */
export interface UploadUse extends DocumentPlace {
  readonly id: string;
}

/**
 * This function of a host gives the media store of an upload, when the caller of the context sent this file. Any person
 * with the same bytes knows the id of a file. Thus an id is not a proof of a right, and the host decides. It gives
 * `undefined` for a file that is not there and for a caller with no right. The two cases have one answer.
 */
export type UploadHost = (upload: UploadUse, context: ProcedureContext) => MediaReader | undefined | Promise<MediaReader | undefined>;

/** A write replaces the old file, and each write gives a new version. */
const PUT: Effects = { reads: ["datastore", "media"], writes: ["datastore"], idempotent: false, destructive: true };
const DELETE: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: true, destructive: true };
const RESTORE: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: true, destructive: false };

const FILE = ["store", "container", "name"];

const refused = (code: OpenStoreRefusal["code"], message: string): OpenStoreRefusal => ({ ok: false, code, message });

/** This function gives the bytes of an upload, or a refusal before the bucket starts a write. */
async function sourceOfUpload(uploadsOf: UploadHost | undefined, upload: UploadUse, context: ProcedureContext): Promise<FileSource | OpenStoreRefusal> {
  const notFound = refused("NOT_FOUND", "The host gives no such upload to this caller");
  const media = await uploadsOf?.(upload, context);
  if (media === undefined) return notFound;
  try {
    // A read of no byte tells if the media store has the full file.
    await media.read(upload.id, 0, 0);
  } catch (error) {
    if (error instanceof MediaStoreError && error.code === "NO_FILE") return notFound;
    if (error instanceof MediaStoreError && error.code === "NOT_COMPLETE") return refused("NOT_COMPLETE", "The upload does not have all of its bytes");
    throw error;
  }
  return fileFromMedia(media, upload.id);
}

/** This function makes the procedures `datastore.bucket.*` with the function that makes each procedure of an open store. */
export function bucketProcedures(make: MakeOpenProcedure, uploadsOf: UploadHost | undefined): AnyProcedure[] {
  const onBucket = containerProcedures(make, "bucket", (store, container) => store.bucket(container));
  return [
    onBucket<BucketReadInput, BucketReadOutput>(
      "read",
      [BucketReadInputSchema, BucketReadOutputSchema],
      FILE,
      READ_EFFECTS,
      "Give a part of a file with its metadata, at most 4 MiB in one call. The size is in the metadata, so a caller reads a large file in parts. A different version in the next answer tells that a person wrote the file again",
      async (bucket, { name, offset = 0, length = MAX_READ_BYTES, version }) => {
        const file = await bucket.get(name, { range: { start: offset, end: offset + length }, version });
        return { ok: true, file: file === undefined ? null : { info: file.info, offset, base64: encodeBase64(file.bytes) } };
      },
      ({ file }) => (file === null ? 0 : { [DATASTORE_ATTRIBUTES.rows]: 1, [DATASTORE_ATTRIBUTES.fileBytes]: base64Size(file.base64) }),
    ),
    onBucket<BucketPutInput, BucketPutOutput>(
      "put",
      [BucketPutInputSchema, BucketPutOutputSchema],
      [...FILE, "type"],
      PUT,
      "Write a file with its type and its metadata, and give the new version. The bytes are base64 text, or a complete upload of the media store of the host for a large file",
      async (bucket, { store, container, name, type, base64, upload, metadata, seconds, expectedVersion }, context) => {
        // The schema gives a file one of the two sources.
        const source = upload === undefined ? decodeBase64(base64!) : await sourceOfUpload(uploadsOf, { store, container, id: upload }, context);
        if (source === undefined) return refused("BAD_ROWS", "The bytes of the file are not canonical base64 text");
        if ("ok" in source) return source;
        return { ok: true, info: await bucket.put(name, source, { type, metadata, seconds, expectedVersion }) };
      },
      ({ info }) => ({ [DATASTORE_ATTRIBUTES.rows]: 1, [DATASTORE_ATTRIBUTES.fileBytes]: info.size }),
    ),
    onBucket<BucketFileInput, BucketVersionsOutput>(
      "versions",
      [BucketFileInputSchema, BucketVersionsOutputSchema],
      FILE,
      READ_EFFECTS,
      "Give the versions of a file that the store keeps, the last one first. It gives no byte",
      async (bucket, { name }) => ({ ok: true, versions: await bucket.versions(name) }),
      ({ versions }) => versions.length,
    ),
    onBucket<BucketDeleteInput, BucketWriteOutput>(
      "delete",
      [BucketDeleteInputSchema, BucketWriteOutputSchema],
      FILE,
      DELETE,
      "Remove a file with its versions, and tell if it was there. With graceSeconds, datastore.bucket.restore gives the file back in that time",
      async (bucket, { name, graceSeconds, expectedVersion }) => ({ ok: true, changed: await bucket.delete(name, { graceSeconds, expectedVersion }) }),
      ({ changed }) => Number(changed),
    ),
    onBucket<BucketFileInput, BucketWriteOutput>(
      "restore",
      [BucketFileInputSchema, BucketWriteOutputSchema],
      FILE,
      RESTORE,
      "Give back a file that a delete with a grace time removed, and tell if it did",
      async (bucket, { name }) => ({ ok: true, changed: await bucket.restore(name) }),
      ({ changed }) => Number(changed),
    ),
    onBucket<DocumentPlace, BucketSweepOutput>(
      "sweep",
      [BucketPlaceSchema, BucketSweepOutputSchema],
      ["store", "container"],
      DELETE,
      "Remove the bytes of the files whose time or grace time ended, and give the count of the files. No read gives such a file, also before the sweep",
      async (bucket) => ({ ok: true, count: await bucket.sweep() }),
      ({ count }) => count,
    ),
  ];
}
