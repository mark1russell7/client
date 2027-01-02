/**
 * A conditional GET client of the REST API of GitHub, for scripts that read the API in many calls.
 *
 * - Each GET sends `If-None-Match` with the stored ETag of its request. GitHub does not count an answer 304 for the primary limit.
 * - The ETag store is an interface. `memoryEtagStore` keeps the answers in memory. The entry `./conditional-get/node` has a file store.
 * - The floor guard reads `x-ratelimit-remaining` from each answer. Under the floor, the next GET throws before its call.
 * - The client counts the calls of its caller name and writes them as records for a meter.
 *
 * The caller gives the fetch and the token. This module starts no process and prints nothing.
 * No error text of this module has the token or the body of an answer.
 */

import { apiBase, GITHUB_ACCEPT, GITHUB_API_URL, GITHUB_API_VERSION, GITHUB_USER_AGENT, isCount, wholeNumber } from "./api.js";
import { iso } from "./iso.js";

/** The headers of a response: the part of the `Headers` class that this module reads. */
export interface HeaderReader {
  get(name: string): string | null;
}

/** The stream of the body of a response: the part of the `ReadableStream` class that this module reads. */
export interface BodyStream {
  getReader(): {
    read(): Promise<{ readonly done: boolean; readonly value?: Uint8Array | undefined }>;
    cancel(reason?: unknown): Promise<void>;
  };
}

/** The response of a fetch: the part of the `Response` class that this module reads. */
export interface FetchGetResponse {
  readonly status: number;
  readonly headers: HeaderReader;
  /** This stream is the body in parts. With it, a long body is not in memory as a whole. With no stream, the client calls `text`. */
  readonly body?: BodyStream | null | undefined;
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
 * A store of answers by key. The key names the request: the version of the API, the `accept` header and the URL. Each method can be sync or async.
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

/** The budget of one resource of the rate limit, from the headers of an answer or from `rate_limit`. */
export interface RateBudget {
  /** This text is the resource, for example `core` or `graphql`. */
  readonly resource: string;
  readonly remaining: number;
  readonly limit: number;
  /** This count is the calls that the window used, or `null` when the answer does not give it. */
  readonly used: number | null;
  /** This time is the end of the window, in epoch seconds. */
  readonly reset: number;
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

/** The longest time from now to the end of a window that a client trusts: one day. A window of GitHub has one hour. */
const LONGEST_WINDOW_MS = 86_400_000;
/** The last time of a `Date`, in milliseconds. */
const LAST_DATE_MS = 8.64e15;

/** This function tells if `reset` can be the end of a window. With no time of now, it only examines that `reset` is a date. */
function isWindowEnd(reset: number, nowMs: number | undefined): boolean {
  return reset * 1000 <= (nowMs === undefined ? LAST_DATE_MS : nowMs + LONGEST_WINDOW_MS);
}

/** The input of `conditionalGetRequest`. */
export interface ConditionalGetInput {
  /** This path is the endpoint after the base URL. It can start with `/` and it can hold a query. */
  readonly path: string;
  /** These fields go into the query of the URL, after the query of the path. A field with no value does not go into it. */
  readonly query?: Readonly<Record<string, string | undefined>> | undefined;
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
 * for a token with a space or a line break, and for another header value with a line break. The error text has no token.
 */
export function conditionalGetRequest(input: ConditionalGetInput): ConditionalGetRequest {
  const base = apiBase(input.baseUrl ?? GITHUB_API_URL);
  if (base === null) {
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
  for (const [key, value] of Object.entries(input.query ?? {})) if (value !== undefined) url.searchParams.append(key, value);
  if (typeof input.token !== "string" || !/^[\x21-\x7e]+$/.test(input.token)) {
    throw new TypeError("The token of a GET is not a text of visible ASCII characters.");
  }
  const headers: Record<string, string> = {
    accept: GITHUB_ACCEPT,
    authorization: `Bearer ${input.token}`,
    "user-agent": input.userAgent ?? GITHUB_USER_AGENT,
    "x-github-api-version": input.apiVersion ?? GITHUB_API_VERSION,
  };
  if (input.etag !== undefined) headers["if-none-match"] = input.etag;
  for (const [name, value] of Object.entries(headers)) {
    if (name !== "authorization" && /[\r\n]/.test(value)) throw new TypeError(`The header ${name} of a GET has a line break.`);
  }
  return { url: url.href, headers };
}

/**
 * This function reads the budget from the headers of an answer, or gives `null`. It needs `x-ratelimit-remaining`,
 * `x-ratelimit-limit` and `x-ratelimit-reset`. With no `x-ratelimit-resource`, the resource is `core`.
 * A reset that is no date is not valid. With `nowMs`, a reset more than one day after that time is not valid too.
 */
export function rateBudgetOf(headers: HeaderReader, nowMs?: number): RateBudget | null {
  const remaining = wholeNumber(headers.get("x-ratelimit-remaining"));
  const limit = wholeNumber(headers.get("x-ratelimit-limit"));
  const reset = wholeNumber(headers.get("x-ratelimit-reset"));
  if (remaining === null || limit === null || reset === null || !isWindowEnd(reset, nowMs)) return null;
  return { resource: headers.get("x-ratelimit-resource") ?? "core", remaining, limit, used: wholeNumber(headers.get("x-ratelimit-used")), reset };
}

/**
 * This function gives the budget to trust after a new answer. Answers of requests at the same time can come in another order, and
 * in one window the count of calls left only gets smaller. Thus the budget with the later window wins, and in one window the smaller
 * count wins.
 */
export function laterBudget(known: RateBudget | null, next: RateBudget): RateBudget {
  if (known === null || next.reset > known.reset) return next;
  return next.reset === known.reset && next.remaining <= known.remaining ? next : known;
}

/** The resources of the body of `rate_limit`, by name. */
export type RateLimitResources = Readonly<Record<string, RateBudget>>;

/** This function reads the resources of a body of `GET /rate_limit`. It skips each resource with a field that is not a count, or with a reset that `rateBudgetOf` refuses. */
export function rateLimitResources(body: unknown, nowMs?: number): RateLimitResources {
  const resources = (body as { resources?: unknown } | null)?.resources;
  const out: Record<string, RateBudget> = {};
  if (typeof resources !== "object" || resources === null) return out;
  for (const [name, value] of Object.entries(resources)) {
    const r = value as { remaining?: unknown; limit?: unknown; used?: unknown; reset?: unknown } | null;
    if (!r || !isCount(r.remaining) || !isCount(r.limit) || !isCount(r.reset) || !isWindowEnd(r.reset, nowMs)) continue;
    out[name] = { resource: name, remaining: r.remaining, limit: r.limit, used: isCount(r.used) ? r.used : null, reset: r.reset };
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
export function readConditionalReply(status: number, headers: HeaderReader, text: string, stored?: EtagEntry, nowMs?: number): ConditionalReply {
  const budget = rateBudgetOf(headers, nowMs);
  if (status === 304 && stored !== undefined) return { status, notModified: true, text: stored.text, etag: stored.etag, budget };
  const etag = headers.get("etag");
  const keep = status === 200 && etag !== null && etag.length > 0 && !/[\r\n]/.test(etag);
  return { status, notModified: false, text, etag: keep ? etag : null, budget };
}

/**
 * This function tells if the floor holds back a call of `cost` calls. It holds when the budget has a window that is
 * still open at `nowMs`, and fewer than `floor + cost` calls are left. With no budget, it does not hold.
 */
export function floorHolds(budget: RateBudget | null, floor: number, nowMs: number, cost = 0): boolean {
  return budget !== null && budget.reset * 1000 > nowMs && budget.remaining - cost < floor;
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

/** This error tells that a GET got an answer with a status that is not 2xx, no answer, or an answer that stopped before its end. The status of the last two is 0. */
export class RestGetError extends Error {
  override readonly name = "RestGetError";
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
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
    if (r && typeof r.from === "string" && typeof r.at === "string" && typeof r.by === "string" && isCount(r.calls) && isCount(r.notModified)) {
      out.push({ from: r.from, at: r.at, by: r.by, calls: r.calls, notModified: r.notModified });
    }
  }
  return out;
}

/** This function gives the time of one end of a span, or `fallback` for no text. It throws a `RangeError` for a text that is no time. */
function spanEnd(name: string, text: string | undefined, fallback: number): number {
  if (text === undefined) return fallback;
  const at = Date.parse(text);
  if (Number.isNaN(at)) throw new RangeError(`The ${name} of a span of calls is not a time.`);
  return at;
}

/**
 * This function adds the calls of each caller name over the records whose `at` is in the span from `from` to `to`. It compares
 * instants, so the texts can have fractions of a second or another offset. With a span, a record with no valid time does not count.
 */
export function callsByCaller(records: readonly CallCountRecord[], from?: string, to?: string): Record<string, number> {
  const first = spanEnd("start", from, -Infinity);
  const last = spanEnd("end", to, Infinity);
  const all = from === undefined && to === undefined;
  const calls = new Map<string, number>();
  for (const r of records) {
    const at = Date.parse(r.at);
    if (all || (at >= first && at <= last)) calls.set(r.by, (calls.get(r.by) ?? 0) + r.calls);
  }
  return Object.fromEntries(calls);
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
  /** This count is the floor of the core budget. The default is `REST_FLOOR`. With 0, no GET waits for the budget, but `guard` still holds a read whose cost is more than the calls left. */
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
  /** This count is the most characters of a body that `get` reads. A longer body gives a `RestGetError`. The default is no limit. */
  readonly maxBodyChars?: number | undefined;
  readonly baseUrl?: string | undefined;
  readonly apiVersion?: string | undefined;
  readonly userAgent?: string | undefined;
  /** This clock gives the time in milliseconds. The default is `Date.now`. */
  readonly now?: (() => number) | undefined;
}

/** The options of one GET. */
export interface GetOptions {
  /** These fields go into the query of the URL. A field with no value does not go into it. */
  readonly query?: Readonly<Record<string, string | undefined>> | undefined;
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
  /** This value is the budget of the core resource after the last answer, by the rule of `laterBudget`, or `null`. */
  readonly budget: RateBudget | null;
}

/** A conditional GET client of the REST API of GitHub. */
export interface ConditionalGetClient {
  /** This method gives the parsed JSON body of a path. It throws `RestFloorError` under the floor and `RestGetError` for a status that is not 2xx. */
  get(path: string, options?: GetOptions): Promise<unknown>;
  /** This method gives the text of a path with no ETag, for example a job log. It keeps the last `maxChars` characters, and throws a `RangeError` for a count that is not a whole number of 0 or more. */
  text(path: string, options?: GetOptions & { readonly maxChars?: number | undefined }): Promise<string>;
  /** This method reads `GET /rate_limit`, which does not count against the budget. It gives the resources by name. */
  budget(signal?: AbortSignal): Promise<RateLimitResources>;
  /**
   * This method reads the core budget and throws `RestFloorError` when fewer than `floor + cost` calls are left. `rate_limit` can give
   * more calls than the headers of a real answer in the same window. Thus the method uses the smaller count of the two.
   */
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
  const maxBodyChars = options.maxBodyChars ?? Number.MAX_SAFE_INTEGER;
  for (const [name, value, least] of [["floor", floor, 0], ["count span", countEveryMs, 0], ["time limit", timeoutMs, 1], ["body limit", maxBodyChars, 1]] as const) {
    if (!Number.isSafeInteger(value) || value < least) throw new RangeError(`The ${name} of a GET client is not a whole number of ${least} or more.`);
  }
  const fetchGet: FetchGet = options.fetch ?? ((url, init) => globalThis.fetch(url, init));
  const store = options.store ?? memoryEtagStore();
  const now = options.now ?? Date.now;
  const shape = { baseUrl: options.baseUrl, apiVersion: options.apiVersion, userAgent: options.userAgent };
  let budget: RateBudget | null = null;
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
    budget = laterBudget(budget, b);
    try {
      options.onBudget?.(b, now());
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

  /**
   * This function sends one GET and reads the body of its answer with `read`. It notes the budget of the headers first, so a body that
   * stops does not hide it. It throws a `RestGetError` with status 0 when it gets no answer, or when the body stops before its end.
   */
  const send = async (path: string, opts: GetOptions | undefined, etag: string | undefined, read: BodyReader, counts = true): Promise<Answer> => {
    const request = conditionalGetRequest({ ...shape, path, query: opts?.query, token: await token(), etag });
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = opts?.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
    let response: FetchGetResponse;
    try {
      response = await fetchGet(request.url, { method: "GET", headers: { ...request.headers }, signal });
    } catch (e) {
      throw new RestGetError(`The GET of ${pathName(path)} got no answer: ${nameOf(e)}.`, 0);
    }
    const { status, headers } = response;
    if (counts) note(rateBudgetOf(headers, now()));
    if (counts) await counted(status === 304 && etag !== undefined);
    try {
      return { status, headers, text: await read(response) };
    } catch (e) {
      if (e instanceof BodyLimitError) throw new RestGetError(`The answer ${status} to the GET of ${pathName(path)} has more than ${e.limit} characters.`, status);
      throw new RestGetError(`The body of the GET of ${pathName(path)} stopped before its end: ${nameOf(e)}.`, 0);
    }
  };
  const wholeBody: BodyReader = (response) => bodyText(response, maxBodyChars);

  const readBudget = async (signal?: AbortSignal): Promise<RateLimitResources> => {
    const response = await send("rate_limit", signal ? { signal } : undefined, undefined, wholeBody, false);
    if (response.status !== 200) throw new RestGetError(`The GET of rate_limit got HTTP ${response.status}.`, response.status);
    let resources: RateLimitResources;
    try {
      resources = rateLimitResources(JSON.parse(response.text), now());
    } catch {
      throw new RestGetError("The answer to the GET of rate_limit is not JSON.", response.status);
    }
    note(resources["core"] ?? null);
    return resources;
  };

  const check = (path: string): void => {
    if (floor > 0 && budget !== null && floorHolds(budget, floor, now())) throw hold(`The GET of ${pathName(path)}`, budget, 0);
  };

  return {
    async get(path, opts) {
      check(path);
      const request = conditionalGetRequest({ ...shape, path, query: opts?.query, token: "-" });
      const key = `${request.headers["x-github-api-version"]} ${request.headers["accept"]} ${request.url}`;
      let stored: EtagEntry | undefined;
      try {
        stored = await store.get(key);
        // A damaged body of the store is a miss. The next answer then replaces it.
        if (stored !== undefined) parseBody(stored.text);
      } catch {
        stored = undefined;
      }
      const response = await send(path, opts, stored?.etag, wholeBody);
      const reply = readConditionalReply(response.status, response.headers, response.text, stored, now());
      if (reply.notModified) {
        try {
          await store.touch?.(key);
        } catch {
          // The entry stays, with its old time.
        }
      } else if (reply.status < 200 || reply.status > 299) {
        throw new RestGetError(`The GET of ${pathName(path)} got HTTP ${reply.status}.`, reply.status);
      }
      let body: unknown;
      try {
        body = parseBody(reply.text);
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
      if (!isCount(maxChars)) throw new RangeError("The most characters of a text are not a whole number of 0 or more.");
      const response = await send(path, opts, undefined, (answer) => bodyEnd(answer, maxChars));
      if (response.status < 200 || response.status > 299) throw new RestGetError(`The GET of ${pathName(path)} got HTTP ${response.status}.`, response.status);
      return response.text;
    },
    budget: readBudget,
    async guard(what, cost = 0, signal) {
      const page = (await readBudget(signal))["core"];
      if (page === undefined) throw new RestGetError("The answer to the GET of rate_limit has no core resource.", 200);
      const core = laterBudget(budget, page);
      if (floorHolds(core, floor, now(), cost)) throw hold(what, core, cost);
      return core;
    },
    stats: () => ({ calls, notModified, holds, budget }),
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

/** One answer after the read of its body. */
interface Answer {
  readonly status: number;
  readonly headers: HeaderReader;
  readonly text: string;
}

/** A reader gives the text of the body of a response. */
type BodyReader = (response: FetchGetResponse) => Promise<string>;

/** This error stops the read of a body that is longer than its limit. */
class BodyLimitError extends Error {
  readonly limit: number;
  constructor(limit: number) {
    super("The body is longer than its limit.");
    this.limit = limit;
  }
}

/** This function gives the name of a thrown value for an error text. The message of the value can have a part of the request. */
function nameOf(thrown: unknown): string {
  const name = (thrown as { name?: unknown } | null | undefined)?.name;
  return typeof name === "string" ? name : "error";
}

/** This function parses a body. An empty body is `null`. */
function parseBody(text: string): unknown {
  return text.trim() === "" ? null : JSON.parse(text);
}

/** This function gives the texts of the parts of a stream. It cancels the stream when its caller stops before the end. */
async function* partsOf(body: BodyStream): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let ended = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value !== undefined) yield decoder.decode(value, { stream: true });
    }
    ended = true;
    yield decoder.decode();
  } finally {
    if (!ended) void reader.cancel().catch(() => undefined);
  }
}

/** This function gives the whole text of a body, and throws a `BodyLimitError` for a body with more than `most` characters. */
async function bodyText(response: FetchGetResponse, most: number): Promise<string> {
  if (!response.body) {
    const text = await response.text();
    if (text.length > most) throw new BodyLimitError(most);
    return text;
  }
  const parts: string[] = [];
  let length = 0;
  for await (const part of partsOf(response.body)) {
    length += part.length;
    if (length > most) throw new BodyLimitError(most);
    parts.push(part);
  }
  return parts.join("");
}

/** This function gives the last `most` characters of a body. From a stream, it keeps at most two times `most` characters and one part. */
async function bodyEnd(response: FetchGetResponse, most: number): Promise<string> {
  if (!response.body) return lastChars(await response.text(), most);
  let kept = "";
  for await (const part of partsOf(response.body)) {
    kept += part;
    if (kept.length > 2 * most) kept = lastChars(kept, most);
  }
  return lastChars(kept, most);
}

/** This function gives the last `most` characters of a text. */
function lastChars(text: string, most: number): string {
  return text.length > most ? text.slice(text.length - most) : text;
}

/** This function gives the path of a GET with no query, at most 200 characters, for an error text. */
function pathName(path: string): string {
  const mark = path.indexOf("?");
  return (mark < 0 ? path : path.slice(0, mark)).slice(0, 200);
}
