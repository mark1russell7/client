/**
 * The records of the index of a bucket: one small object for each file, in a store with the S3 interface. The version of a
 * record is the ETag of its object.
 *
 * - The key of an object has the UTF-8 bytes of the name in hexadecimal digits. Thus the order of the store is the order
 *   of the names, and each name is a safe key.
 * - A write has a precondition of the server, `If-None-Match` or `If-Match`. Thus two writers do not lose a change.
 * - A provider with no precondition for a delete gets a mark in place of the delete: an object of one byte. No reader sees
 *   it, and it stays in the bucket. An unconditional delete can remove the new record of a different writer.
 * - A provider with no precondition at all is for one writing process. The adapter puts the writes of the process in a row.
 *
 * Workaround: `s3Bytes` of backup has no precondition, no ETag and no start of a list. When it has them, this file can use
 * it for its requests.
 */

import { parseListAnswer } from "@mark1russell7/backup";
import { payloadHash, signSigV4, type SigV4Credentials } from "polite-crawler/api";
import type { StorePage } from "../contract/key-space.js";
import { compareNames } from "../contract/order.js";
import { pageMethod, untilDone, type KeyRecords } from "../key/family.js";
import { serial } from "../serial.js";
import type { S3Provider } from "./providers.js";

/** The answer of a `fetch` function: the part that the adapter uses. */
export interface S3StoreAnswer {
  readonly status: number;
  readonly headers: { get(name: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}

/** The function that sends a request. The `fetch` of Node.js has this form. */
export type S3StoreFetch = (
  url: string,
  request: { readonly method: "GET" | "PUT" | "HEAD" | "DELETE"; readonly headers: Record<string, string>; readonly body?: Uint8Array<ArrayBuffer> },
) => Promise<S3StoreAnswer>;

/** The place of an index, and the way to its server. */
export interface S3Place {
  /** The address of the bucket, with no slash at its end. */
  readonly root: string;
  /** The start of the key of each record, for example `index/ctr-a/`. */
  readonly start: string;
  readonly region: string;
  readonly credentials: SigV4Credentials;
  readonly fetch: S3StoreFetch;
  readonly provider: S3Provider;
}

/** The most UTF-8 bytes of a name. A key of the S3 interface has 1024 bytes or fewer. */
export const S3_NAME_BYTES: number = 400;

/** The digits of one part of a key. A server that keeps its objects as files permits 255 bytes in a part. */
const PART = 200;

/** The mark of a delete. This byte is in no UTF-8 text, so a record cannot have the same bytes. */
const MARK: Uint8Array<ArrayBuffer> = Uint8Array.of(0xff);

/** The globals of Node.js that this file uses. The types of this package have no global of a host. */
const { Buffer } = globalThis as unknown as {
  readonly Buffer: {
    from(text: string, encoding: "utf8" | "hex"): Uint8Array<ArrayBuffer> & { toString(encoding: "utf8" | "hex"): string };
    from(bytes: ArrayBuffer): Uint8Array<ArrayBuffer> & { toString(encoding: "utf8" | "hex"): string };
  };
};

/** This function gives the count of the UTF-8 bytes of a text. */
export const bytesOf = (text: string): number => Buffer.from(text, "utf8").byteLength;

/**
 * This function gives the key of a name. A part that goes on ends with a minus sign, so no key is the folder of a
 * different key.
 */
const keyOf = (name: string): string => Buffer.from(name, "utf8").toString("hex").replace(new RegExp(`.{${PART}}(?=.)`, "g"), "$&-/");

/** This function gives the name of a key, or nothing for an object of a different program. */
function nameOf(key: string): string | undefined {
  const digits = key.replaceAll("-/", "");
  return /^(?:[0-9a-f]{2})+$/.test(digits) ? Buffer.from(digits, "hex").toString("utf8") : undefined;
}

/** This function makes the records of one container in a bucket. They have no time limits, because the family of the files does them. */
export function s3Records({ root, start, region, credentials, fetch, provider }: S3Place): KeyRecords {
  const send = async (method: "GET" | "PUT" | "DELETE", path: string, headers: Record<string, string> = {}, body?: Uint8Array<ArrayBuffer>): Promise<S3StoreAnswer> => {
    const signed = await signSigV4({ method, url: root + path, headers, payloadHash: await payloadHash(body ?? ""), credentials, region, service: "s3", time: Date.now() });
    return fetch(signed.url, { method, headers: { ...headers, ...signed.headers }, ...(body !== undefined && { body }) });
  };
  /** This function makes the error of an answer. The text of an answer can hold the id of the account, so the error has the status only. */
  const refused = (method: string, { status }: S3StoreAnswer): Error => new Error(`The S3 server refused ${method} of the index with the status ${status}`);
  const pathOf = (name: string): string => `/${start}${keyOf(name)}`;

  /** This function gives an object. The mark of a delete has no text. */
  const objectOf = async (name: string): Promise<{ readonly text: string | undefined; readonly version: string } | undefined> => {
    const answer = await send("GET", pathOf(name));
    if (answer.status === 404) return undefined;
    const version = answer.headers.get("etag");
    if (answer.status !== 200 || version === null) throw refused("GET", answer);
    const bytes = Buffer.from(await answer.arrayBuffer());
    return { text: bytes.byteLength === 1 && bytes[0] === MARK[0] ? undefined : bytes.toString("utf8"), version };
  };
  const read: KeyRecords["read"] = async (name) => {
    const { text, version } = (await objectOf(name)) ?? {};
    return text === undefined || version === undefined ? undefined : { text, version };
  };

  /** This function sends a write with a precondition. The statuses 404, 409 and 412 tell that a different writer was first. */
  const conditional = async (method: "PUT" | "DELETE", name: string, headers: Record<string, string>, text?: string | typeof MARK): Promise<true | "conflict"> => {
    const answer = await send(method, pathOf(name), headers, typeof text === "string" ? Buffer.from(text, "utf8") : text);
    if ([404, 409, 412].includes(answer.status)) return "conflict";
    if (answer.status !== 200 && answer.status !== 204) throw refused(method, answer);
    return true;
  };
  /** This function writes a record in place of a version, or of no record. */
  const replace = async (name: string, text: string | undefined, expected: string | null): Promise<boolean | "conflict"> => {
    if (expected === null) {
      if (text === undefined) return (await read(name)) === undefined ? false : "conflict";
      const done = await conditional("PUT", name, { "if-none-match": "*" }, text);
      if (done === true) return true;
      const mark = await objectOf(name);
      return mark !== undefined && mark.text === undefined ? conditional("PUT", name, { "if-match": mark.version }, text) : "conflict";
    }
    if (text === undefined && provider.conditionalDeletes) return conditional("DELETE", name, { "if-match": expected });
    return conditional("PUT", name, { "if-match": expected }, text ?? MARK);
  };

  /** This function gives a page of names, also the names with the mark of a delete. */
  const names = async ({ prefix = "", after, limit }: StorePage): Promise<string[]> => {
    const found: string[] = [];
    let next: string | undefined;
    do {
      const query = new Map([["list-type", "2"], ["max-keys", String(limit)], ["prefix", start + keyOf(prefix)]]);
      if (next !== undefined) query.set("continuation-token", next);
      else if (after !== undefined) query.set("start-after", start + keyOf(after));
      const answer = await send("GET", `?${[...query].map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join("&")}`);
      if (answer.status !== 200) throw refused("LIST", answer);
      const page = parseListAnswer(await answer.text());
      for (const key of page.keys) {
        const name = nameOf(key.slice(start.length));
        // A server that does not know the start of a list gives the earlier names too.
        if (name !== undefined && (after === undefined || compareNames(name, after) > 0)) found.push(name);
      }
      next = page.next;
    } while (next !== undefined && found.length < limit);
    return found.slice(0, limit);
  };

  const inOrder = serial();
  /** This function compares the version and writes in two steps, for a provider with no preconditions. */
  const compareAndReplace = (name: string, text: string | undefined, expected: string | null): Promise<boolean | "conflict"> =>
    inOrder(async () => {
      const found = await read(name);
      if ((found?.version ?? null) !== expected) return "conflict";
      if (text === undefined) return found !== undefined && conditional("DELETE", name, {});
      return conditional("PUT", name, {}, text);
    });
  const step = provider.conditionalWrites ? replace : compareAndReplace;

  return {
    read,
    write: (name, text, { expected }) => (expected === undefined ? untilDone(name, async () => step(name, text, (await read(name))?.version ?? null)) : step(name, text, expected)),
    // The list of the server has the marks of the deletes too, so only a page of the texts is correct.
    page: pageMethod({ read, names })!,
  };
}
