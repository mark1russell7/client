/**
 * The entry `@procedures/datastore/s3`: an adapter that keeps the containers of the shape `file` in a bucket of a store
 * with the S3 interface. It keeps no tables and no keys. It operates in Node.js only.
 *
 * - The keys `files/<container>/<version>/...` have the bytes as blobs of `@mark1russell7/backup`. The keys
 *   `index/<container>/...` have one small record for each file.
 * - `polite-crawler/api` signs each request. The secret goes into no request, no record and no error.
 * - The option `provider` gives the differences of the server, as a record of `S3_PROVIDERS`.
 */

import { s3Bytes } from "@mark1russell7/backup";
import type { SigV4Credentials } from "polite-crawler/api";
import { blobFileBytes, bucketFamily, checkedNames } from "../blob/index.js";
import type { StoreAdapter } from "../contract/adapter.js";
import type { CapabilityLine, CapabilityList } from "../contract/capabilities.js";
import { listWithoutTables, WITHOUT_TABLES } from "../contract/no-tables.js";
import type { Clock } from "../key/memory.js";
import { badStatus, isFaultStatus, noAnswer } from "../server-faults.js";
import { bytesOf, S3_NAME_BYTES, s3Records, type S3StoreFetch } from "./index-records.js";
import { S3_PROVIDERS, type S3Provider, type S3ProviderName } from "./providers.js";

export { S3_NAME_BYTES, type S3StoreAnswer, type S3StoreFetch } from "./index-records.js";
export { S3_PROVIDERS, type S3Provider, type S3ProviderName } from "./providers.js";

/** This function makes a line that a contract test shows. */
const line = (how: string, level: CapabilityLine["level"] = "store"): CapabilityLine => ({ level, how, evidence: "contract" });

/** This function gives the capability list of the S3 adapter for a provider. */
export const s3Capabilities = ({ conditionalWrites }: Pick<S3Provider, "conditionalWrites">): CapabilityList =>
  listWithoutTables({
    "file-value": line("The bucket has the bytes of each version as chunks, and one small object with the record of each file."),
    "file-range": line("The adapter reads the chunks of the range."),
    "file-list": line("The server lists the records in the order of the names, and the adapter reads each record of the page."),
    "file-versions": line("The record of a file has its last versions, and each version has its own bytes."),
    "file-expiry": line("Each call compares the end time of a file with the clock."),
    "file-swap": conditionalWrites ? line("The server compares the ETag of the record and writes, in one step.") : line("The provider has no write with a precondition.", "none"),
    "file-grace": line("A deleted file keeps its bytes until the end of its grace time."),
    "file-feed": line("The S3 interface has no feed of the changes.", "none"),
    "native-read": line("The S3 interface has no language for a query. The names, the times and the sizes come from file-list.", "none"),
    "native-write": line("The S3 interface has no language for a query.", "none"),
  });

/** The options of `s3Adapter`. */
export interface S3AdapterOptions {
  /** The address of the S3 interface, for example `https://s3.eu-central-1.amazonaws.com`. */
  readonly endpoint: string;
  readonly bucket: string;
  readonly region: string;
  /** The key of the account. The adapter gives it to the signer only. */
  readonly credentials: SigV4Credentials;
  /** A name of `S3_PROVIDERS`, or a record of a different provider. */
  readonly provider: S3ProviderName | S3Provider;
  /** The folder of the store in the bucket. The default is the root of the bucket. */
  readonly prefix?: string | undefined;
  /** The function that sends a request. The default is the `fetch` of the host. */
  readonly fetch?: S3StoreFetch | undefined;
  /** The most bytes of one chunk in the bucket. The default is 8 MiB. */
  readonly chunkBytes?: number | undefined;
  /** The clock of the time limits, in milliseconds. The default is `Date.now`. A signature has the time of the host. */
  readonly now?: Clock | undefined;
}

/** The globals of Node.js that this file uses. The types of this package have no global of a host. */
const node = globalThis as unknown as { readonly fetch: S3StoreFetch; readonly URL: new (text: string) => { readonly origin: string; readonly pathname: string } };

/** This function removes the slashes at the end of a text. */
const trimmed = (text: string): string => {
  let end = text.length;
  while (text[end - 1] === "/") end -= 1;
  return text.slice(0, end);
};

/**
 * This function makes an adapter of a bucket. The bucket must exist.
 *
 * @throws TypeError when the address, the bucket or the folder is not correct. The error does not have their text.
 */
export function s3Adapter(options: S3AdapterOptions): StoreAdapter {
  const { endpoint, bucket, region, credentials, prefix = "", chunkBytes, now = Date.now } = options;
  const provider = typeof options.provider === "string" ? S3_PROVIDERS[options.provider] : options.provider;
  const send = options.fetch ?? node.fetch;
  /** This function sends a request of the index or of the bytes. An error of `fetch` can have the address, so the caller gets a different one. */
  const fetch: S3StoreFetch = async (url, request) => {
    const answer = await send(url, request).catch((reason: unknown) => {
      throw noAnswer("The S3 server gave no answer", reason);
    });
    if (isFaultStatus(answer.status)) throw badStatus(`The S3 server gave the status ${answer.status}`, answer.status);
    return answer;
  };
  const folder = trimmed(prefix);
  const { bytes, root } = (() => {
    try {
      const { origin, pathname } = new node.URL(endpoint);
      return { bytes: s3Bytes({ endpoint, bucket, region, credentials, prefix: folder, fetch }), root: `${origin}${trimmed(pathname)}/${bucket}` };
    } catch {
      throw new TypeError("The address, the bucket or the folder of the S3 adapter is not correct");
    }
  })();
  const problemOf = (name: string): string | undefined => (bytesOf(name) > S3_NAME_BYTES ? `the name of the file has more than ${S3_NAME_BYTES} bytes` : undefined);
  return {
    ...WITHOUT_TABLES,
    system: "s3",
    capabilities: s3Capabilities(provider),
    bucket: ({ id }) => {
      const records = s3Records({ root, start: `${folder === "" ? "" : `${folder}/`}index/${id}/`, region, credentials, fetch, provider });
      return checkedNames(id, bucketFamily(records, blobFileBytes(bytes, `files/${id}`, { chunkBytes }), now), problemOf);
    },
    close: async () => undefined,
  };
}
