/**
 * The entry `@procedures/datastore/etcd`: an adapter that keeps the containers of the shape `key` in etcd. It keeps no
 * tables and no files. It operates in Node.js only.
 *
 * - The adapter uses the JSON gateway of etcd 3.4 or later through a `fetch` function, so it imports no client.
 * - The key of the server is the id of the container, a slash and the key. The option `prefixOf` gives a different start.
 * - One transaction tests the version of a key and writes. The version is the revision of the last change of the key.
 * - A time limit is a lease. The server counts it in full seconds, and removes the key a short time after its end.
 * - A text in the language of the store is one request of the gateway. A text that reads goes only to the path of a range.
 * - An etcd cluster frequently holds the state of a different system, for example Kubernetes. Thus the adapter reads only,
 *   until the option `writes` is `true`.
 */

import { withoutEndSlash } from "@mark1russell7/files/url-path";
import { StorageListeners } from "@procedures/collections";
import type { StoreAdapter, StoreContainer } from "../contract/adapter.js";
import type { CapabilityLine, CapabilityList } from "../contract/capabilities.js";
import type { EntryChange, EntryListener, StopFeed, StorePage } from "../contract/key-space.js";
import { liveAbort, type LiveSignal } from "../contract/live/format.js";
import { listWithoutTables, WITHOUT_TABLES } from "../contract/no-tables.js";
import { compareNames } from "../contract/order.js";
import { keyFamily, type KeyRecords } from "../key/family.js";
import { badStatus, noAnswer } from "../server-faults.js";
import { etcdNative } from "./native.js";

/** This function makes a line that a contract test shows. */
const line = (how: string): CapabilityLine => ({ level: "store", how, evidence: "contract" });

/** The capability list of the etcd adapter. */
export const ETCD_CAPABILITIES: CapabilityList = listWithoutTables({
  "key-value": line("A key of the server has the text of one value."),
  "key-scan": line("The server keeps its keys in the order of their bytes, and gives a range of them."),
  "key-expiry": line("A lease in full seconds. The server removes the key a short time after the end of the lease."),
  "key-swap": line("One transaction tests the revision of the key and writes."),
  "key-count": line("The adapter reads the number, and writes the sum with the revision of the read. After a conflict, it reads again."),
  "key-feed": line("A watch of the server. After a cut, the adapter starts it again at the next revision."),
  "native-read": line("The server does a text that reads at the path of a range, which has no write. It refuses the fields of a write."),
  "native-write": line("The server does the steps of one transaction, after the caller confirms it."),
});

/** The answer of a `fetch` function: the part that the adapter uses. */
export interface EtcdResponse {
  readonly ok: boolean;
  readonly status: number;
  /** The bytes of the answer. */
  readonly body: AsyncIterable<Uint8Array> | null;
}

/** The function that sends a request, for example `(url, request) => fetch(url, request as RequestInit)` in Node.js. */
export type EtcdFetch = (
  url: string,
  request: { readonly method: "POST"; readonly headers: Readonly<Record<string, string>>; readonly body: string; readonly signal?: LiveSignal },
) => Promise<EtcdResponse>;

/** The options of `etcdAdapter`. */
export interface EtcdAdapterOptions {
  /** The address of the server, for example `http://localhost:2379`. No error and no record has it. */
  readonly url: string;
  readonly fetch: EtcdFetch;
  /** More headers of each request, for example `authorization` with a token of the server. */
  readonly headers?: Readonly<Record<string, string>> | undefined;
  /** This field is `true` for a cluster that the caller owns. Without it, the core refuses each write. */
  readonly writes?: boolean | undefined;
  /** This function gives the start of each key of a container: one character or more. The default is the id of the container and a slash. */
  readonly prefixOf?: ((container: StoreContainer) => string) | undefined;
}

/** The reason of a refused write. */
const NOT_OWNED = "The option writes of the etcd adapter is not true.";

/** The time in milliseconds between the end of a watch and its next start. */
const RETRY_MS = 500;

/** The status of a request that the server cannot read. */
const BAD_REQUEST = 400;

/** The most characters of the answer to a bad request in an error. */
const ANSWER_LENGTH = 500;

/** The bytes of an answer with no body. */
const NO_BYTES: AsyncIterable<Uint8Array> = { [Symbol.asyncIterator]: () => ({ next: async () => ({ done: true, value: undefined }) }) };

/** The parts of a key in the answers. The gateway gives a 64-bit number as a text, and leaves out an empty field. */
interface EtcdKey {
  readonly key: string;
  readonly value?: string;
  readonly mod_revision: string;
}

/** One message of a watch. */
interface WatchResult {
  readonly header: { readonly revision: string };
  readonly created?: boolean;
  readonly compact_revision?: string;
  readonly events?: readonly { readonly type?: "DELETE"; readonly kv: EtcdKey }[];
}

/** The globals of Node.js that this file uses. The types of this package have no global of a host. */
interface NodeBuffer {
  [index: number]: number;
  readonly length: number;
  toString(encoding: "base64" | "utf8"): string;
}
const node = globalThis as unknown as {
  readonly Buffer: { from(text: string, encoding: "base64" | "utf8"): NodeBuffer };
  readonly TextDecoder: new () => { decode(bytes: Uint8Array, options: { readonly stream: boolean }): string };
  setTimeout(call: () => void, ms: number): { unref(): void };
};

const encoded = (text: string): string => node.Buffer.from(text, "utf8").toString("base64");
const decoded = (text = ""): string => node.Buffer.from(text, "base64").toString("utf8");

/** This function gives the end of the range of a prefix: the prefix with the next value of its last byte. UTF-8 has no byte 255. */
function endOf(prefix: string): string {
  const bytes = node.Buffer.from(prefix, "utf8");
  bytes[bytes.length - 1]! += 1;
  return bytes.toString("base64");
}

/** This function gives the texts of the lines of an answer. The last line can have no end of a line. */
async function* linesOf(body: AsyncIterable<Uint8Array>): AsyncIterable<string> {
  const decoder = new node.TextDecoder();
  let rest = "";
  for await (const chunk of body) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop()!;
    yield* lines;
  }
  if (rest !== "") yield rest;
}

/**
 * This function sends one request, and gives each message of its answer. An error has the path only: the address can hold a
 * password, and the text of an answer can hold a value.
 */
async function* messagesOf<T>({ url, fetch, headers }: EtcdAdapterOptions, path: string, body: unknown, signal?: LiveSignal, refused?: (answer: string) => Error): AsyncIterable<T> {
  const request = { method: "POST" as const, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), ...(signal && { signal }) };
  const response = await fetch(withoutEndSlash(url) + path, request).catch((reason: unknown) => {
    throw noAnswer(`The etcd server gave no answer to ${path}`, reason);
  });
  if (response.status === BAD_REQUEST && refused !== undefined) {
    // The answer has the names of the fields and no value, and the caller of a text needs it.
    let answer = "";
    for await (const one of linesOf(response.body ?? NO_BYTES)) answer += one;
    throw refused(answer.slice(0, ANSWER_LENGTH));
  }
  if (!response.ok || response.body === null) throw badStatus(`The etcd server refused ${path} with the status ${response.status}`, response.status);
  let reason: unknown;
  try {
    for await (const one of linesOf(response.body)) yield JSON.parse(one) as T;
  } catch (error) {
    // The error below tells it with no text of the answer.
    reason = error;
  }
  throw noAnswer(`The etcd server ended its answer to ${path}`, reason);
}

/** This function gives the function that sends a request with one answer. */
const sender =
  (options: EtcdAdapterOptions) =>
  async <T>(path: string, body: unknown, refused?: (answer: string) => Error): Promise<T> => {
    // The function above throws for an answer with no message, so this step has a value.
    const { value } = await messagesOf<T>(options, path, body, undefined, refused)[Symbol.asyncIterator]().next();
    return value as T;
  };

/** This function gives the records of one container of a server. */
export function etcdRecords(options: EtcdAdapterOptions, start: string): KeyRecords {
  const send = sender(options);
  const range = async (body: unknown): Promise<readonly EtcdKey[]> => (await send<{ readonly kvs?: readonly EtcdKey[] }>("/v3/kv/range", body)).kvs ?? [];
  const nameOf = (key: string): string => decoded(key).slice(start.length);
  /** This function gives the keys of a page. The first key after a name is the name with one zero byte more. */
  const list = async ({ prefix = "", after, limit }: StorePage, only?: { readonly keys_only: true }): Promise<readonly EtcdKey[]> => {
    const isLater = after !== undefined && compareNames(after, prefix) >= 0;
    if (isLater && !after.startsWith(prefix)) return [];
    const first = isLater ? `${after}\0` : prefix;
    return range({ key: encoded(start + first), range_end: endOf(start + prefix), limit: String(limit), ...only });
  };

  return {
    read: async (name) => {
      const [found] = await range({ key: encoded(start + name) });
      return found && { text: decoded(found.value), version: found.mod_revision };
    },
    write: async (name, text, { ms, expected }) => {
      const key = encoded(start + name);
      const lease = ms === undefined ? undefined : (await send<{ readonly ID: string }>("/v3/lease/grant", { TTL: String(Math.ceil(ms / 1000)) })).ID;
      // A key that is not there has the revision 0.
      const compare = expected === undefined ? [] : [{ key, target: "MOD", result: "EQUAL", mod_revision: expected ?? "0" }];
      const step = text === undefined ? { request_delete_range: { key } } : { request_put: { key, value: encoded(text), ...(lease !== undefined && { lease }) } };
      const done = await send<{ readonly succeeded?: boolean; readonly responses?: readonly { readonly response_delete_range?: { readonly deleted?: string } }[] }>("/v3/kv/txn", { compare, success: [step] });
      if (done.succeeded === true) return text !== undefined || done.responses?.[0]?.response_delete_range?.deleted !== undefined;
      if (lease !== undefined) await send("/v3/lease/revoke", { ID: lease });
      return "conflict";
    },
    names: async (page) => (await list(page, { keys_only: true })).map(({ key }) => nameOf(key)),
    page: async (page) => (await list(page)).map(({ key, value, mod_revision }) => ({ name: nameOf(key), text: decoded(value), version: mod_revision })),
    observe: (listener) =>
      new Promise<StopFeed>((resolve, reject) => {
        const end = liveAbort();
        // The set gives a fault of the listener to the host, so the watch goes on.
        const listeners = new StorageListeners<EntryChange>();
        const remove = listeners.add(listener);
        const stop = (): void => {
          remove();
          end.abort();
        };
        let next: string | undefined;
        const watch = async (): Promise<void> => {
          const body = { create_request: { key: encoded(start), range_end: endOf(start), ...(next !== undefined && { start_revision: next }) } };
          for await (const { result } of messagesOf<{ readonly result?: WatchResult }>(options, "/v3/watch", body, end.signal)) {
            // A message with no result is an error of the server.
            if (result === undefined) throw new Error("The etcd server refused the watch");
            // The server removes old revisions. Then the watch starts at the oldest one that is there.
            if (result.compact_revision !== undefined) next = result.compact_revision;
            else if (next === undefined || result.events !== undefined) next = String(BigInt(result.header.revision) + 1n);
            if (result.created === true) resolve(stop);
            for (const { type, kv } of result.events ?? []) listeners.emit({ type: type === "DELETE" ? "delete" : "set", name: nameOf(kv.key) });
          }
        };
        const turn = (): void =>
          void watch().catch((error: unknown) => {
            // The caller gets a fault before the first start. After it, `reject` does nothing.
            reject(error);
            if (next !== undefined && !end.signal.aborted) node.setTimeout(turn, RETRY_MS).unref();
          });
        turn();
      }),
  };
}

/** This function makes an adapter of an etcd server. It reads only, until the option `writes` is `true`. */
export function etcdAdapter(options: EtcdAdapterOptions): StoreAdapter {
  const { prefixOf = ({ id }) => `${id}/`, writes = false } = options;
  const stops = new Set<StopFeed>();
  return {
    ...WITHOUT_TABLES,
    system: "etcd",
    capabilities: ETCD_CAPABILITIES,
    ...(!writes && { readOnly: NOT_OWNED }),
    native: etcdNative(sender(options), { encoded, decoded }),
    keySpace: (container) => {
      const records = etcdRecords(options, prefixOf(container));
      const observe = async (listener: EntryListener): Promise<StopFeed> => {
        const stop = await records.observe!(listener);
        stops.add(stop);
        return stop;
      };
      return keyFamily({ ...records, observe });
    },
    close: async () => stops.forEach((stop) => stop()),
  };
}
