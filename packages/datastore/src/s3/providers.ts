/**
 * The differences of the stores with the S3 interface, as data. The adapter reads the two fields of the preconditions, and
 * the other fields are for a person who selects a provider. A provider that is not in the list gets its own record.
 */

/** One provider with the S3 interface. */
export interface S3Provider {
  readonly title: string;
  /**
   * This field tells if a write with `If-None-Match` or `If-Match` is one step of the server. Without it, the adapter
   * refuses an expected version, and only one process can write.
   */
  readonly conditionalWrites: boolean;
  /** This field tells if a delete with `If-Match` is one step of the server. Without it, a delete leaves a mark in the index. */
  readonly conditionalDeletes: boolean;
  /**
   * This field tells if a bucket can keep the old versions of an object. The adapter does not use them, and a bucket that
   * keeps them grows with each write. The value `unknown` means that no source shows it.
   */
  readonly objectVersions: "option" | "none" | "unknown";
  /** The addresses of the documents that show the facts. */
  readonly sources: readonly string[];
  /** The facts that no document of the provider shows. */
  readonly notes?: string | undefined;
}

/** The names of the known providers. */
export type S3ProviderName = "aws" | "b2" | "minio" | "r2" | "versitygw";

/** The known providers. The sources are of December 2026. */
export const S3_PROVIDERS: Readonly<Record<S3ProviderName, S3Provider>> = {
  aws: {
    title: "Amazon S3",
    conditionalWrites: true,
    conditionalDeletes: true,
    objectVersions: "option",
    sources: ["https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html", "https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-deletes.html"],
  },
  b2: {
    title: "Backblaze B2",
    conditionalWrites: false,
    conditionalDeletes: false,
    objectVersions: "unknown",
    sources: ["https://www.backblaze.com/apidocs/s3-put-object", "https://lists.proxmox.com/pipermail/pbs-devel/2025-July/014234.html"],
    notes: "The document of the provider lists no precondition. A patch of a different project tells that the server does not accept one.",
  },
  minio: {
    title: "MinIO",
    conditionalWrites: true,
    conditionalDeletes: true,
    objectVersions: "option",
    sources: ["https://docs.min.io/aistor/developers/s3-api-compatibility/"],
    notes: "The document is of MinIO AIStor. An old server can be different.",
  },
  r2: {
    title: "Cloudflare R2",
    conditionalWrites: true,
    conditionalDeletes: false,
    objectVersions: "none",
    sources: ["https://developers.cloudflare.com/r2/api/s3/conditional-operations/", "https://developers.cloudflare.com/r2/api/s3/api/"],
    notes: "The list of the conditional operations does not have the delete.",
  },
  versitygw: {
    title: "Versity S3 Gateway",
    conditionalWrites: true,
    conditionalDeletes: false,
    objectVersions: "unknown",
    sources: ["https://github.com/versity/versitygw"],
    notes: "The source of version 1.10.0 shows the write. It does not show the delete for a bucket with no versions.",
  },
};
