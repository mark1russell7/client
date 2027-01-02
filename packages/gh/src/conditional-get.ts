/**
 * A conditional GET client of the REST API of GitHub, for scripts that read the API in many calls.
 *
 * - Each GET sends `If-None-Match` with the stored ETag of its URL. GitHub does not count an answer 304 for the primary limit.
 * - The ETag store is an interface. `memoryEtagStore` keeps the answers in memory. The entry `./conditional-get/node` has a file store.
 * - The floor guard reads `x-ratelimit-remaining` from each answer. Under the floor, the next GET throws before its call.
 * - After a refusal for the rate, the next GET throws before its call until the time that GitHub gives.
 * - The client counts the calls of its caller name and writes them as records for a meter.
 *
 * The caller gives the fetch and the token. This module starts no process and prints nothing.
 * No error text of this module has the token or the body of an answer.
 */

import { iso } from "./iso.js";
import { floorHolds, rateBudgetOf, rateLimits, rateResourceOf, type HeaderReader, type RateBudget } from "./rate-limit.js";
import type { RestReply } from "./rest.js";

export { floorHolds, rateBudgetOf, type HeaderReader, type RateBudget } from "./rate-limit.js";

/** The response of a fetch: the part of the `Response` class that this module reads. */
export interface FetchGetResponse {
  readonly status: number;
  readonly headers: HeaderReader;
  text(): Promise<string>;
}

/** The request of a fetch that this module sends. */
export interface FetchGetInit {
  readonly method: "GET";
  readonly headers: Record<string, string>;
  readonly signal: AbortSignal;
}

/** The fetch that the client uses. The global `fetch` is one. A test gives a fake. */
export type FetchGet = (url: string, init: FetchGetInit) => Promise<FetchGetResponse>;

/** One stored answer: its ETag and its body as text. */
export interface EtagEntry {
  readonly etag: string;
  readonly text: string;
}

/**
 * A store of answers by key. The key is the URL of the request. Each method can be sync or async.
 * A failed `get` is a miss, and a failed `set` costs one full read later.
 */
export interface EtagStore {
  /** This method gives the stored answer of a key, or `undefined`. */
  get(key: string): EtagEntry | undefined | Promise<EtagEntry | undefined>;
  /** This method stores a new answer of a key. */
  set(key: string, entry: EtagEntry): void | Promise<void>;
  /** This method marks the answer of a key as new after an answer 304. A store can keep its newest entries first. */
  touch?(key: string): void | Promise<void>;
  /** This method ends a batch of reads, for example with a prune of old entries. The client calls it in `flush`. */
  flush?(): void | Promise<void>;
}

/** The record of a GET that the floor held back. */
export interface FloorHold {
  /** This time is the time of the hold, as an ISO text. */
  readonly at: string;
  readonly by: string;
  readonly what: string;
  readonly remaining: number;
  readonly limit: number;
  /** This time is the end of the window, as an ISO text. */
  readonly reset: string;
  readonly floor: number;
  readonly cost: number;
}

/**
 * The count of the calls of one caller name in a time span. A meter adds `calls` for each `by`.
 * `calls` holds only the answers that count against the primary limit. `notModified` holds the answers 304.
 */
export interface CallCountRecord {
  /** This time is the start of the span, as an ISO text. */
  readonly from: string;
  /** This time is the end of the span, as an ISO text. */
  readonly at: string;
  readonly by: string;
  readonly calls: number;
  readonly notModified: number;
}

/** A sink takes each count record. A failed write does not stop a read. */
export type CallCountSink = (record: CallCountRecord) => void | Promise<void>;

/** The default floor: under 1,000 calls left in the window, the client makes no more calls. */
export const REST_FLOOR: number = 1000;
/** The default time between two count records of one client: one minute. */
export const COUNT_EVERY_MS: number = 60_000;
/** The default time limit of one call: one minute. */
export const GET_TIMEOUT_MS: number = 60_000;
/** The default count of characters that `text` keeps: the end of a job log holds its errors. */
export const TEXT_MAX: number = 512 * 1024;

const DEFAULT_BASE_URL = "https://api.github.com";
const DEFAULT_API_VERSION = "2022-11-28";
const DEFAULT_USER_AGENT = "procedures-gh";

/** The input of `conditionalGetRequest`. */
export interface ConditionalGetInput {
  /** This path is the endpoint after the base URL. It can start with `/` and it can hold a query. */
  readonly path: string;
  /** These fields go into the query of the URL, after the query of the path. */
  readonly query?: Readonly<Record<string, string>> | undefined;
  readonly token: string;
  /** This text is the stored ETag. With it, the request is conditional. */
  readonly etag?: string | undefined;
  readonly baseUrl?: string | undefined;
  readonly apiVersion?: string | undefined;
  readonly userAgent?: string | undefined;
}

/** A request to send with a fetch: the URL and the headers. */
export interface ConditionalGetRequest {
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
}

/**
 * This function builds the URL and the headers of a GET. It throws a `TypeError` for a path that can leave its base,
 * and for a token, an ETag or a header value with a space or a line break. The error text has no token.
 */
export function conditionalGetRequest(input: ConditionalGetInput): ConditionalGetRequest {
  const base = new URL(input.baseUrl ?? DEFAULT_BASE_URL);
  if (base.protocol !== "https:" || base.search !== "" || base.hash !== "" || base.username !== "" || base.password !== "") {
    throw new TypeError("The base URL of a GET is not an https URL with no query and no credential.");
  }
  const path = input.path;
  if (typeof path !== "string" || path.replace(/^\//, "").length === 0 || /[#\\\s\u0000-\u001f\u007f]/.test(path) || path.includes("//")) {
    throw new TypeError("The path of a GET is empty, or it has a #, a backslash, a space or two slashes.");
  }
  const mark = path.indexOf("?");
  const route = (mark < 0 ? path : path.slice(0, mark)).replace(/^\//, "");
  if (route.split("/").some((segment) => /^(\.|%2e){1,2}$/i.test(segment))) {
    throw new TypeError("The path of a GET has a segment . or ..");
  }
  const url = new URL(base.origin);
  url.pathname = `${base.pathname.replace(/\/+$/, "")}/${route}`;
  if (mark >= 0) url.search = path.slice(mark + 1);
  for (const [key, value] of Object.entries(input.query ?? {})) url.searchParams.append(key, value);
  if (typeof input.token !== "string" || !/^[\x21-\x7e]+$/.test(input.token)) {
    throw new TypeError("The token of a GET is not a text of visible ASCII characters.");
  }
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    authorization: `Bearer ${input.token}`,
    "user-agent": input.userAgent ?? DEFAULT_USER_AGENT,
    "x-github-api-version": input.apiVersion ?? DEFAULT_API_VERSION,
  };
  if (input.etag !== undefined) headers["if-none-match"] = input.etag;
  for (const [name, value] of Object.entries(headers)) {
    if (name !== "authorization" && /[\r\n]/.test(value)) throw new TypeError(`The header ${name} of a GET has a line break.`);
  }
  return { url: url.href, headers };
}

/** The resources of the body of `rate_limit`, by name. */
export type RateLimitResources = Readonly<Record<string, RateBudget>>;

/** This function reads the resources of a body of `GET /rate_limit`. It skips each resource with a field that is not a count. */
export function rateLimitResources(body: unknown): RateLimitResources {
  const resources = (body as { resources?: unknown } | null)?.resources;
  const out: Record<string, RateBudget> = {};
  if (typeof resources !== "object" || resources === null) return out;
  for (const [name, value] of Object.entries(resources)) {
    const r = value as { remaining?: unknown; limit?: unknown; used?: unknown; reset?: unknown } | null;
    const ok = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
    if (!r || !ok(r.remaining) || !ok(r.limit) || !ok(r.reset)) continue;
    out[name] = { resource: name, remaining: r.remaining, limit: r.limit, used: ok(r.used) ? r.used : null, reset: r.reset };
  }
  return out;
}

/** The answer of a GET after the extractor. */
export interface ConditionalReply {
  /** This number is the status of the answer. An answer 304 keeps the status 304. */
  readonly status: number;
  /** This field is `true` for an answer 304 with a stored answer. The text is then the stored text. */
  readonly notModified: boolean;
  readonly text: string;
  /** This text is the ETag of a new answer 200, or `null`. */
  readonly etag: string | null;
  readonly budget: RateBudget | null;
}

/** This function reads one answer of a GET. For an answer 304 with a stored answer, it gives the stored text. */
export function readConditionalReply(status: number, headers: HeaderReader, text: string, stored?: EtagEntry): ConditionalReply {
  const budget = rateBudgetOf(headers);
  if (status === 304 && stored !== undefined) return { status, notModified: true, text: stored.text, etag: stored.etag, budget };
  const etag = headers.get("etag");
  const keep = status === 200 && etag !== null && etag.length > 0 && !/[\r\n]/.test(etag);
  return { status, notModified: false, text, etag: keep ? etag : null, budget };
}

/** This function gives the text of a hold: the calls left, the floor and the GET that waits. */
export function floorText(hold: FloorHold): string {
  const why = hold.remaining < hold.floor ? `under the floor of ${hold.floor}` : `and a read of up to ${hold.cost} calls goes under the floor of ${hold.floor}`;
  return `The GitHub REST budget has ${hold.remaining} of ${hold.limit} calls left until ${hold.reset}, ${why}. ${hold.what} waits.`;
}

/** This error tells that the floor held back a call. The call did not start. */
export class RestFloorError extends Error {
  override readonly name = "RestFloorError";
  readonly hold: FloorHold;
  constructor(hold: FloorHold) {
    super(floorText(hold));
    this.hold = hold;
  }
}

/**
 * This error tells that a GET got an answer with a status that is not 2xx, or no answer. The status of no answer is 0. A GET that the
 * client held back after a refusal for the rate has the status of that refusal.
 */
export class RestGetError extends Error {
  override readonly name = "RestGetError";
  readonly status: number;
  /** This time is the wait until the next GET after a refusal for the rate, in milliseconds. It is absent for each other error. */
  readonly waitMs?: number;
  constructor(message: string, status: number, waitMs?: number) {
    super(message);
    this.status = status;
    if (waitMs !== undefined) this.waitMs = waitMs;
  }
}

/** The headers that the rules of the rate read. */
const RATE_HEADERS = ["date", "retry-after", "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset", "x-ratelimit-resource", "x-ratelimit-used"] as const;

/** This function gives an answer of a fetch in the form of the rules of the rate. A body that is not JSON has no message. */
function rateReply(status: number, headers: HeaderReader, text: string): RestReply {
  let body: unknown = null;
  if (status === 403) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  return { status, headers: Object.fromEntries(RATE_HEADERS.flatMap((name) => [[name, headers.get(name)]].filter((entry): entry is [string, string] => typeof entry[1] === "string"))), body };
}

/** This function parses the lines of a count file: one JSON record on each line. It skips each line that is not a record. */
export function parseCallCounts(text: string): CallCountRecord[] {
  const out: CallCountRecord[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    let r: Partial<CallCountRecord>;
    try {
      r = JSON.parse(line) as Partial<CallCountRecord>;
    } catch {
      continue;
    }
    const n = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
    if (r && typeof r.from === "string" && typeof r.at === "string" && typeof r.by === "string" && n(r.calls) && n(r.notModified)) {
      out.push({ from: r.from, at: r.at, by: r.by, calls: r.calls, notModified: r.notModified });
    }
  }
  return out;
}

/** This function adds the calls of each caller name over the records whose `at` is in the span from `from` to `to`. */
export function callsByCaller(records: readonly CallCountRecord[], from?: string, to?: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of records) {
    if ((from !== undefined && r.at < from) || (to !== undefined && r.at > to)) continue;
    out[r.by] = (out[r.by] ?? 0) + r.calls;
  }
  return out;
}

/**
 * This function makes a store in memory that keeps the newest `maxEntries` answers. It does not keep answers between
 * processes. The default is 1,000.
 */
export function memoryEtagStore(maxEntries = 1000): EtagStore {
  if (!Number.isSafeInteger(maxEntries) || maxEntries < 0) throw new RangeError("The size of a memory ETag store is not a whole number of 0 or more.");
  const entries = new Map<string, EtagEntry>();
  const renew = (key: string, entry: EtagEntry): void => {
    entries.delete(key);
    entries.set(key, entry);
    while (entries.size > maxEntries) entries.delete(entries.keys().next().value!);
  };
  return {
    get: (key) => entries.get(key),
    set: (key, entry) => renew(key, entry),
    touch: (key) => {
      const entry = entries.get(key);
      if (entry) renew(key, entry);
    },
  };
}

/** The options of `createConditionalGet`. */
export interface ConditionalGetOptions {
  /** This text is the caller name. The count records and the holds carry it. */
  readonly by: string;
  /** This value is the token, or a function that gives it before each call. The client does not print it at any time. */
  readonly token: string | (() => string | Promise<string>);
  /** This fetch sends each call. The default is the global `fetch`. */
  readonly fetch?: FetchGet | undefined;
  /** This store keeps the answers with an ETag. The default is a `memoryEtagStore`. */
  readonly store?: EtagStore | undefined;
  /** This count is the floor of the core budget. The default is `REST_FLOOR`, and 0 turns the guard off. */
  readonly floor?: number | undefined;
  /** This function gets each hold of the floor before the error. A host can write it to a file. */
  readonly onHold?: ((hold: FloorHold) => void) | undefined;
  /** This function gets each budget of the core resource that an answer gives. */
  readonly onBudget?: ((budget: RateBudget, atMs: number) => void) | undefined;
  /** This sink gets the count records. With no sink, the client only counts. */
  readonly sink?: CallCountSink | undefined;
  /** This time is the span of one count record, in milliseconds. The default is `COUNT_EVERY_MS`. */
  readonly countEveryMs?: number | undefined;
  /** This time is the limit of one call, in milliseconds. The default is `GET_TIMEOUT_MS`. */
  readonly timeoutMs?: number | undefined;
  readonly baseUrl?: string | undefined;
  readonly apiVersion?: string | undefined;
  readonly userAgent?: string | undefined;
  /** This clock gives the time in milliseconds. The default is `Date.now`. */
  readonly now?: (() => number) | undefined;
}

/** The options of one GET. */
export interface GetOptions {
  readonly query?: Readonly<Record<string, string>> | undefined;
  readonly signal?: AbortSignal | undefined;
}

/** The counts of a client since its start. */
export interface ConditionalGetStats {
  /** This count is the answers that count against the primary limit. */
  readonly calls: number;
  /** This count is the answers 304 with a stored answer. */
  readonly notModified: number;
  /** This count is the GETs that the floor held back. */
  readonly holds: number;
  /** This count is the GETs that a refusal for the rate held back. `createConditionalGet` always gives it. */
  readonly rateHolds?: number | undefined;
  /** This value is the last budget of the core resource, or `null`. */
  readonly budget: RateBudget | null;
}

/** A conditional GET client of the REST API of GitHub. */
export interface ConditionalGetClient {
  /** This method gives the parsed JSON body of a path. It throws `RestFloorError` under the floor and `RestGetError` for a status that is not 2xx. After a refusal for the rate, the error has `waitMs`. */
  get(path: string, options?: GetOptions): Promise<unknown>;
  /** This method gives the text of a path with no ETag, for example a job log. It keeps the last `maxChars` characters. */
  text(path: string, options?: GetOptions & { readonly maxChars?: number | undefined }): Promise<string>;
  /** This method reads `GET /rate_limit`, which does not count against the budget. It gives the resources by name. */
  budget(signal?: AbortSignal): Promise<RateLimitResources>;
  /** This method reads the core budget and throws `RestFloorError` when fewer than `floor + cost` calls are left. */
  guard(what: string, cost?: number, signal?: AbortSignal): Promise<RateBudget>;
  /** This method gives the counts of the client. */
  stats(): ConditionalGetStats;
  /** This method writes the count record of the open span, if it has a call, and flushes the store. */
  flush(): Promise<CallCountRecord | null>;
}

/**
 * This function makes a conditional GET client. It throws a `TypeError` or a `RangeError` for options that are not valid.
 * Call `flush` after the reads, so that the last count record goes to the sink.
 */
export function createConditionalGet(options: ConditionalGetOptions): ConditionalGetClient {
  const by = options.by;
  if (typeof by !== "string" || by.trim() === "" || /[\r\n]/.test(by)) throw new TypeError("The caller name of a GET client is not a text on one line.");
  if (typeof options.token !== "string" && typeof options.token !== "function") throw new TypeError("The token of a GET client is not a text or a function.");
  const floor = options.floor ?? REST_FLOOR;
  const countEveryMs = options.countEveryMs ?? COUNT_EVERY_MS;
  const timeoutMs = options.timeoutMs ?? GET_TIMEOUT_MS;
  for (const [name, value, least] of [["floor", floor, 0], ["count span", countEveryMs, 0], ["time limit", timeoutMs, 1]] as const) {
    if (!Number.isSafeInteger(value) || value < least) throw new RangeError(`The ${name} of a GET client is not a whole number of ${least} or more.`);
  }
  const fetchGet: FetchGet = options.fetch ?? ((url, init) => globalThis.fetch(url, init));
  const store = options.store ?? memoryEtagStore();
  const now = options.now ?? Date.now;
  const shape = { baseUrl: options.baseUrl, apiVersion: options.apiVersion, userAgent: options.userAgent };
  const limits = rateLimits();
  let refusedWith = 429;
  let rateHolds = 0;
  let calls = 0;
  let notModified = 0;
  let holds = 0;
  let span = { from: now(), calls: 0, notModified: 0 };

  const token = async (): Promise<string> => (typeof options.token === "string" ? options.token : await options.token());

  const hold = (what: string, b: RateBudget, cost: number): RestFloorError => {
    holds += 1;
    const record: FloorHold = { at: iso(now()), by, what, remaining: b.remaining, limit: b.limit, reset: iso(b.reset * 1000), floor, cost };
    try {
      options.onHold?.(record);
    } catch {
      // The hold works without its record.
    }
    return new RestFloorError(record);
  };

  const note = (b: RateBudget | null): void => {
    if (b === null || b.resource !== "core") return;
    // A late answer has an old budget. The host gets the budget that the floor uses.
    const budget = limits.keep(b);
    try {
      options.onBudget?.(budget, now());
    } catch {
      // A failed record of the budget does not stop a read.
    }
  };

  const write = async (): Promise<CallCountRecord | null> => {
    const open = span;
    const at = now();
    span = { from: at, calls: 0, notModified: 0 };
    if (open.calls === 0 && open.notModified === 0) return null;
    const record: CallCountRecord = { from: iso(open.from), at: iso(at), by, calls: open.calls, notModified: open.notModified };
    try {
      await options.sink?.(record);
    } catch {
      // A failed count write does not stop a read.
    }
    return record;
  };

  const counted = async (notModifiedAnswer: boolean): Promise<void> => {
    if (notModifiedAnswer) {
      notModified += 1;
      span.notModified += 1;
    } else {
      calls += 1;
      span.calls += 1;
    }
    if (options.sink && now() - span.from >= countEveryMs) await write();
  };

  /** This function sends one GET and gives the answer. It throws a `RestGetError` with status 0 when it gets no answer. */
  const send = async (path: string, opts: GetOptions | undefined, etag: string | undefined): Promise<FetchGetResponse> => {
    const request = conditionalGetRequest({ ...shape, path, query: opts?.query, token: await token(), etag });
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = opts?.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
    try {
      return await fetchGet(request.url, { method: "GET", headers: { ...request.headers }, signal });
    } catch (e) {
      throw new RestGetError(`The GET of ${pathName(path)} got no answer: ${(e as { name?: unknown } | null)?.name ?? "error"}.`, 0);
    }
  };

  /** This function throws when a refusal for the rate still holds the GETs of the resource of a path. */
  const unblocked = (path: string): void => {
    const wait = limits.waitMs(rateResourceOf(path), now());
    if (wait === 0) return;
    rateHolds += 1;
    throw new RestGetError(`GitHub refused a request for the rate. The GET of ${pathName(path)} waits ${wait} ms.`, refusedWith, wait);
  };

  /** This function reads the rate of an answer, and throws for a status that is not 2xx. An answer 304 with a stored answer is not for it. */
  const checked = (path: string, response: FetchGetResponse, text: string, started: number): void => {
    const rate = limits.note({ resource: rateResourceOf(path), reply: rateReply(response.status, response.headers, text), started, at: now() });
    if (rate.refused) refusedWith = response.status;
    if (rate.refused || response.status < 200 || response.status > 299) {
      throw new RestGetError(`The GET of ${pathName(path)} got HTTP ${response.status}.`, response.status, rate.refused ? rate.waitMs : undefined);
    }
  };

  const readBudget = async (signal?: AbortSignal): Promise<RateLimitResources> => {
    unblocked("rate_limit");
    const started = limits.mark();
    const response = await send("rate_limit", signal ? { signal } : undefined, undefined);
    const text = await response.text();
    checked("rate_limit", response, text, started);
    let resources: RateLimitResources;
    try {
      resources = rateLimitResources(JSON.parse(text));
    } catch {
      throw new RestGetError("The answer to the GET of rate_limit is not JSON.", response.status);
    }
    note(resources["core"] ?? null);
    return resources;
  };

  const check = (path: string): void => {
    const budget = limits.budget("core");
    if (floor > 0 && budget !== null && floorHolds(budget, floor, now())) throw hold(`The GET of ${pathName(path)}`, budget, 0);
    unblocked(path);
  };

  return {
    async get(path, opts) {
      check(path);
      const key = conditionalGetRequest({ ...shape, path, query: opts?.query, token: "-" }).url;
      let stored: EtagEntry | undefined;
      try {
        stored = await store.get(key);
      } catch {
        stored = undefined;
      }
      const started = limits.mark();
      const response = await send(path, opts, stored?.etag);
      const text = await response.text();
      const reply = readConditionalReply(response.status, response.headers, text, stored);
      note(reply.budget);
      await counted(reply.notModified);
      if (reply.notModified) {
        // The answer 304 tells that a refusal ended.
        limits.note({ resource: rateResourceOf(path), reply: rateReply(response.status, response.headers, text), started, at: now() });
        try {
          await store.touch?.(key);
        } catch {
          // The entry stays, with its old time.
        }
      } else {
        checked(path, response, text, started);
      }
      let body: unknown;
      try {
        body = reply.text.trim() === "" ? null : JSON.parse(reply.text);
      } catch {
        throw new RestGetError(`The answer ${reply.status} to the GET of ${pathName(path)} is not JSON.`, reply.status);
      }
      if (reply.etag !== null && !reply.notModified) {
        try {
          await store.set(key, { etag: reply.etag, text: reply.text });
        } catch {
          // The next read asks with no ETag.
        }
      }
      return body;
    },
    async text(path, opts) {
      check(path);
      const maxChars = opts?.maxChars ?? TEXT_MAX;
      const started = limits.mark();
      const response = await send(path, opts, undefined);
      const text = await response.text();
      note(rateBudgetOf(response.headers));
      await counted(false);
      checked(path, response, text, started);
      return text.length > maxChars ? text.slice(-maxChars) : text;
    },
    budget: readBudget,
    async guard(what, cost = 0, signal) {
      const core = (await readBudget(signal))["core"];
      if (core === undefined) throw new RestGetError("The answer to the GET of rate_limit has no core resource.", 200);
      if (floorHolds(core, floor, now(), cost)) throw hold(what, core, cost);
      return core;
    },
    stats: () => ({ calls, notModified, holds, rateHolds, budget: limits.budget("core") }),
    async flush() {
      const record = await write();
      try {
        await store.flush?.();
      } catch {
        // The next flush tries again.
      }
      return record;
    },
  };
}

/** This function gives the path of a GET with no query, at most 200 characters, for an error text. */
function pathName(path: string): string {
  const mark = path.indexOf("?");
  return (mark < 0 ? path : path.slice(0, mark)).slice(0, 200);
}
