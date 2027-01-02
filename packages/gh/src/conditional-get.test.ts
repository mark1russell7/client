/**
 * These tests examine the conditional GET client with a fake fetch and a fake clock. They cover the request builder,
 * the extractors, the ETag store, the floor guard and the count records.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  callsByCaller,
  conditionalGetRequest,
  createConditionalGet,
  floorHolds,
  floorText,
  laterBudget,
  memoryEtagStore,
  parseCallCounts,
  rateBudgetOf,
  rateLimitResources,
  readConditionalReply,
  RestFloorError,
  RestGetError,
  REST_FLOOR,
  type CallCountRecord,
  type ConditionalGetOptions,
  type EtagEntry,
  type EtagStore,
  type FetchGet,
  type FetchGetInit,
  type FloorHold,
} from "./conditional-get.js";

const TOKEN = "SECRET-TOKEN-1";
const RESET = Date.parse("2026-12-05T23:00:00Z") / 1000;
const START = Date.parse("2026-12-05T22:00:00Z");

interface Sent {
  readonly url: string;
  readonly init: FetchGetInit;
}

type Answer = { status: number; body?: string; headers?: Record<string, string> };

const answer = (status: number, body = "", headers: Record<string, string> = {}): Answer => ({ status, body, headers });
const limits = (remaining: number, extra: Record<string, string> = {}): Record<string, string> => ({
  "x-ratelimit-remaining": String(remaining),
  "x-ratelimit-limit": "5000",
  "x-ratelimit-reset": String(RESET),
  ...extra,
});

/** This function makes a fake fetch that gives the answers in order, or the answer of a function, and keeps each request. */
function fakeFetch(script: readonly (Answer | ((sent: Sent) => Answer))[]): { fetch: FetchGet; sent: Sent[] } {
  const sent: Sent[] = [];
  let i = 0;
  const fetch: FetchGet = async (url, init) => {
    const item = script[Math.min(i, script.length - 1)]!;
    i += 1;
    sent.push({ url, init });
    const a = typeof item === "function" ? item({ url, init }) : item;
    return { status: a.status, headers: new Headers(a.headers ?? {}), text: async () => a.body ?? "" };
  };
  return { fetch, sent };
}

/** This function makes a client on a fake clock that starts at START. */
function client(fetch: FetchGet, extra: Partial<ConditionalGetOptions> = {}) {
  let t = START;
  const tick = (ms: number): void => {
    t += ms;
  };
  const c = createConditionalGet({ by: "test", token: TOKEN, fetch, now: () => t, ...extra });
  return { c, tick };
}

const etagged = (sent: Sent): Answer =>
  sent.init.headers["if-none-match"] ? answer(304, "", limits(4000)) : answer(200, JSON.stringify({ url: sent.url }), { etag: `W/"${sent.url}"`, ...limits(4000) });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("conditionalGetRequest", () => {
  it("builds the URL and the headers, with the query of the path and of the input", () => {
    const r = conditionalGetRequest({ path: "/repos/o/r/actions/runs?per_page=100", query: { status: "queued" }, token: TOKEN, etag: 'W/"e"' });
    expect(r.url).toBe("https://api.github.com/repos/o/r/actions/runs?per_page=100&status=queued");
    expect(r.headers).toEqual({
      accept: "application/vnd.github+json",
      authorization: `Bearer ${TOKEN}`,
      "user-agent": "procedures-gh",
      "x-github-api-version": "2022-11-28",
      "if-none-match": 'W/"e"',
    });
    const plain = conditionalGetRequest({ path: "rate_limit", token: TOKEN, baseUrl: "https://ghe.example/api/v3/", userAgent: "me", apiVersion: "v9" });
    expect(plain.url).toBe("https://ghe.example/api/v3/rate_limit");
    expect(plain.headers["if-none-match"]).toBeUndefined();
    expect(plain.headers["user-agent"]).toBe("me");
  });

  it("leaves out a query field with no value", () => {
    expect(conditionalGetRequest({ path: "search", query: { q: "a", page: undefined }, token: TOKEN }).url).toBe("https://api.github.com/search?q=a");
  });

  it("refuses a base, a path, a token or a header that is not valid, with no token in the text", () => {
    const bad = (input: Partial<Parameters<typeof conditionalGetRequest>[0]>) => () =>
      conditionalGetRequest({ path: "repos/o/r", token: TOKEN, ...input });
    expect(bad({ baseUrl: "http://api.github.com" })).toThrow(TypeError);
    const withUser = new URL("https://api.github.com");
    withUser.username = "user";
    expect(bad({ baseUrl: withUser.href })).toThrow(/no credential/);
    for (const path of ["", "/", "a//b", "a b", "a#b", "a\\b", "a/../b", "a/%2E%2e/b", "./a"]) expect(bad({ path }), path).toThrow(TypeError);
    expect(bad({ token: "two words" })).toThrow(/visible ASCII/);
    expect(bad({ token: "" })).toThrow(TypeError);
    expect(bad({ etag: 'W/"a"\r\nx: y' })).toThrow(/if-none-match/);
    expect(bad({ userAgent: "a\nb" })).toThrow(/user-agent/);
    try {
      bad({ token: `${TOKEN}\n` })();
    } catch (e) {
      expect(String(e)).not.toContain(TOKEN);
    }
  });
});

describe("the extractors", () => {
  it("rateBudgetOf reads the budget of the headers, with core as the default resource", () => {
    expect(rateBudgetOf(new Headers(limits(1200)))).toEqual({ resource: "core", remaining: 1200, limit: 5000, used: null, reset: RESET });
    expect(rateBudgetOf(new Headers(limits(9, { "x-ratelimit-resource": "search", "x-ratelimit-used": "21" })))).toMatchObject({ resource: "search", used: 21 });
    expect(rateBudgetOf(new Headers({ "x-ratelimit-remaining": "12" }))).toBeNull();
    expect(rateBudgetOf(new Headers(limits(1, { "x-ratelimit-limit": "-3" })))).toBeNull();
  });

  it("refuses the end of a window that is no time, or that is more than one day after now", () => {
    const end = (reset: number): Headers => new Headers(limits(1, { "x-ratelimit-reset": String(reset) }));
    expect(rateBudgetOf(end(999_999_999_999_999))).toBeNull();
    // A time in milliseconds is a valid date of a far year, so only the time of now shows the fault.
    expect(rateBudgetOf(end(RESET * 1000), START)).toBeNull();
    expect(rateBudgetOf(end(START / 1000 + 86_400), START)?.remaining).toBe(1);
    expect(rateBudgetOf(end(START / 1000 + 86_401), START)).toBeNull();
    const body = (reset: number): unknown => ({ resources: { core: { limit: 5000, remaining: 1, reset } } });
    expect(rateLimitResources(body(Number.MAX_SAFE_INTEGER))).toEqual({});
    expect(rateLimitResources(body(RESET * 1000), START)).toEqual({});
    expect(rateLimitResources(body(RESET), START)).toHaveProperty("core");
  });

  it("laterBudget keeps the smaller count of one window, and takes a larger count only with a later window", () => {
    const at = (remaining: number, reset = RESET) => ({ resource: "core", remaining, limit: 5000, used: null, reset });
    expect(laterBudget(null, at(5)).remaining).toBe(5);
    expect(laterBudget(at(900), at(1200)).remaining).toBe(900);
    expect(laterBudget(at(1200), at(900)).remaining).toBe(900);
    expect(laterBudget(at(900), at(4999, RESET + 3600)).remaining).toBe(4999);
    expect(laterBudget(at(4999, RESET + 3600), at(900)).remaining).toBe(4999);
  });

  it("rateLimitResources reads each valid resource of rate_limit", () => {
    const body = { resources: { core: { limit: 5000, remaining: 4000, used: 1000, reset: RESET }, graphql: { limit: 5000, remaining: 10, reset: RESET }, bad: { limit: "x" }, none: null } };
    expect(rateLimitResources(body)).toEqual({
      core: { resource: "core", remaining: 4000, limit: 5000, used: 1000, reset: RESET },
      graphql: { resource: "graphql", remaining: 10, limit: 5000, used: null, reset: RESET },
    });
    expect(rateLimitResources(null)).toEqual({});
    expect(rateLimitResources({ resources: 3 })).toEqual({});
  });

  it("readConditionalReply gives the stored text for a 304 and keeps only a valid ETag of a 200", () => {
    const stored = { etag: 'W/"s"', text: '{"a":1}' };
    expect(readConditionalReply(304, new Headers(), "", stored)).toEqual({ status: 304, notModified: true, text: '{"a":1}', etag: 'W/"s"', budget: null });
    expect(readConditionalReply(304, new Headers(), "")).toMatchObject({ status: 304, notModified: false, etag: null });
    expect(readConditionalReply(200, new Headers({ etag: 'W/"n"' }), "{}")).toMatchObject({ notModified: false, etag: 'W/"n"' });
    expect(readConditionalReply(200, new Headers({ etag: "" }), "{}").etag).toBeNull();
    expect(readConditionalReply(404, new Headers({ etag: 'W/"n"' }), "{}").etag).toBeNull();
  });

  it("floorHolds holds only in an open window under the floor plus the cost", () => {
    const b = { resource: "core", remaining: 1001, limit: 5000, used: null, reset: RESET };
    expect(floorHolds(null, 1000, START)).toBe(false);
    expect(floorHolds(b, 1000, START)).toBe(false);
    expect(floorHolds(b, 1000, START, 2)).toBe(true);
    expect(floorHolds({ ...b, remaining: 999 }, 1000, START)).toBe(true);
    expect(floorHolds({ ...b, remaining: 999 }, 1000, RESET * 1000)).toBe(false);
  });

  it("floorText names the calls left, the floor and the read", () => {
    const hold: FloorHold = { at: "t", by: "me", what: "The read", remaining: 999, limit: 5000, reset: "2026-12-05T23:00:00Z", floor: 1000, cost: 0 };
    expect(floorText(hold)).toBe("The GitHub REST budget has 999 of 5000 calls left until 2026-12-05T23:00:00Z, under the floor of 1000. The read waits.");
    expect(floorText({ ...hold, remaining: 1200, cost: 300 })).toContain("a read of up to 300 calls goes under the floor of 1000");
  });
});

describe("the count records", () => {
  it("parseCallCounts skips each line that is not a record, and callsByCaller adds the calls in a span", () => {
    const a: CallCountRecord = { from: "2026-12-05T22:00:00Z", at: "2026-12-05T22:01:00Z", by: "nightly-report", calls: 12, notModified: 3 };
    const b: CallCountRecord = { ...a, at: "2026-12-05T22:05:00Z", by: "release-check", calls: 5 };
    const c: CallCountRecord = { ...a, at: "2026-12-05T22:09:00Z", calls: 7 };
    const text = [JSON.stringify(a), "not json", "", JSON.stringify({ ...a, calls: -1 }), "null", JSON.stringify(b), JSON.stringify(c)].join("\r\n");
    const records = parseCallCounts(text);
    expect(records).toEqual([a, b, c]);
    expect(callsByCaller(records)).toEqual({ "nightly-report": 19, "release-check": 5 });
    expect(callsByCaller(records, "2026-12-05T22:02:00Z", "2026-12-05T22:06:00Z")).toEqual({ "release-check": 5 });
  });

  it("callsByCaller compares the instants and not their texts, and counts each caller name", () => {
    const record = (at: string, by: string): CallCountRecord => ({ from: at, at, by, calls: 1, notModified: 0 });
    // The first instant is in the span, but its text is not. The second one is after the span, but its text is in it.
    const records = [record("2026-12-05T22:00:00.500Z", "a"), record("2026-12-05T22:30:00-01:00", "b"), record("no time", "c")];
    expect(callsByCaller(records, "2026-12-05T22:00:00Z", "2026-12-05T23:00:00Z")).toEqual({ a: 1 });
    expect(() => callsByCaller(records, "no time")).toThrow(RangeError);
    const odd = callsByCaller([record("2026-12-05T22:00:00Z", "constructor"), record("2026-12-05T22:00:00Z", "__proto__")]);
    expect(Object.entries(odd)).toEqual([["constructor", 1], ["__proto__", 1]]);
  });
});

describe("memoryEtagStore", () => {
  it("keeps the newest entries, and a touch makes an entry new", () => {
    const s = memoryEtagStore(2);
    s.set("a", { etag: "1", text: "A" });
    s.set("b", { etag: "2", text: "B" });
    s.touch?.("a");
    s.touch?.("missing");
    s.set("c", { etag: "3", text: "C" });
    expect([s.get("a"), s.get("b"), s.get("c")]).toEqual([{ etag: "1", text: "A" }, undefined, { etag: "3", text: "C" }]);
    expect(() => memoryEtagStore(-1)).toThrow(RangeError);
  });
});

describe("createConditionalGet", () => {
  it("refuses options that are not valid", () => {
    const { fetch } = fakeFetch([answer(200)]);
    expect(() => createConditionalGet({ by: " ", token: TOKEN, fetch })).toThrow(TypeError);
    expect(() => createConditionalGet({ by: "a\nb", token: TOKEN, fetch })).toThrow(TypeError);
    expect(() => createConditionalGet({ by: "x", token: 3 as unknown as string, fetch })).toThrow(/token/);
    expect(() => createConditionalGet({ by: "x", token: TOKEN, fetch, floor: -1 })).toThrow(/floor/);
    expect(() => createConditionalGet({ by: "x", token: TOKEN, fetch, timeoutMs: 0 })).toThrow(/time limit/);
    expect(() => createConditionalGet({ by: "x", token: TOKEN, fetch, countEveryMs: 1.5 })).toThrow(/count span/);
  });

  it("sends the ETag on a second GET, and a 304 gives the stored body and does not count", async () => {
    const { fetch, sent } = fakeFetch([etagged]);
    const store = memoryEtagStore();
    const a = client(fetch, { store }).c;
    const url = "https://api.github.com/repos/o/r/actions/runs?per_page=5";
    expect(await a.get("repos/o/r/actions/runs?per_page=5")).toEqual({ url });
    expect(await a.get("/repos/o/r/actions/runs", { query: { per_page: "5" } })).toEqual({ url });
    expect(sent[1]!.init.headers["if-none-match"]).toBe(`W/"${url}"`);
    expect(sent[0]!.init.headers["authorization"]).toBe(`Bearer ${TOKEN}`);
    expect(a.stats()).toEqual({ calls: 1, notModified: 1, holds: 0, budget: { resource: "core", remaining: 4000, limit: 5000, used: null, reset: RESET } });
    const b = client(fakeFetch([etagged]).fetch, { store }).c;
    await b.get("repos/o/r/actions/runs?per_page=5");
    expect(b.stats().calls).toBe(0);
  });

  it("stops under the floor: 1200, 1001 and 999 calls left, and the fourth GET throws and makes no call", async () => {
    const { fetch, sent } = fakeFetch([answer(200, "{}", limits(1200)), answer(200, "{}", limits(1001)), answer(200, "{}", limits(999))]);
    const holds: FloorHold[] = [];
    const { c, tick } = client(fetch, { onHold: (h) => holds.push(h) });
    await c.get("a");
    await c.get("b");
    await c.get("c");
    await expect(c.get("d?x=1")).rejects.toThrow(RestFloorError);
    expect(sent).toHaveLength(3);
    expect(holds).toEqual([{ at: "2026-12-05T22:00:00Z", by: "test", what: "The GET of d", remaining: 999, limit: 5000, reset: "2026-12-05T23:00:00Z", floor: REST_FLOOR, cost: 0 }]);
    expect(c.stats()).toMatchObject({ calls: 3, holds: 1 });
    await expect(c.text("log")).rejects.toThrow(RestFloorError);
    tick(3_600_000);
    expect(await c.get("e")).toEqual({});
    expect(sent).toHaveLength(4);
  });

  it("reads only the core budget, and a floor of 0 turns the guard off", async () => {
    const { fetch, sent } = fakeFetch([answer(200, "{}", limits(5, { "x-ratelimit-resource": "search" })), answer(200, "{}", limits(5))]);
    const { c } = client(fetch, { floor: 0 });
    await c.get("search/issues?q=x");
    expect(c.stats().budget).toBeNull();
    await c.get("a");
    await c.get("b");
    expect(sent).toHaveLength(3);
  });

  it("gives the budget to onBudget, and a failed onHold or onBudget does not stop the client", async () => {
    const seen: number[] = [];
    const { fetch } = fakeFetch([answer(200, "{}", limits(999))]);
    const { c } = client(fetch, {
      onBudget: (b, at) => {
        seen.push(b.remaining, at);
        throw new Error("disk full");
      },
      onHold: () => {
        throw new Error("disk full");
      },
    });
    await c.get("a");
    expect(seen).toEqual([999, START]);
    await expect(c.get("b")).rejects.toThrow(RestFloorError);
  });

  it("throws a RestGetError for a status that is not 2xx, for a body that is not JSON and for no answer, with no token", async () => {
    const { fetch } = fakeFetch([answer(404, '{"message":"Not Found"}'), answer(200, "<html>"), answer(200, ""), answer(304)]);
    const { c } = client(fetch);
    await expect(c.get("repos/o/gone?page=2")).rejects.toMatchObject({ name: "RestGetError", status: 404, message: "The GET of repos/o/gone got HTTP 404." });
    await expect(c.get("a")).rejects.toThrow(/is not JSON/);
    expect(await c.get("b")).toBeNull();
    await expect(c.get("c")).rejects.toMatchObject({ status: 304 });
    const failing = client(async () => {
      throw Object.assign(new Error(`connect failed ${TOKEN}`), { name: "TimeoutError" });
    }).c;
    const e = (await failing.get("a").catch((x: unknown) => x)) as RestGetError;
    expect(e).toBeInstanceOf(RestGetError);
    expect(e.status).toBe(0);
    expect(e.message).toBe("The GET of a got no answer: TimeoutError.");
    const plain = client(async () => {
      throw null;
    }).c;
    await expect(plain.get("a")).rejects.toThrow("got no answer: error.");
  });

  it("asks a token function before each call, and passes the signal of the caller", async () => {
    const { fetch, sent } = fakeFetch([answer(200, "{}")]);
    let n = 0;
    const { c } = client(fetch, { token: async () => `t${(n += 1)}` });
    const stop = new AbortController();
    await c.get("a", { signal: stop.signal });
    await c.get("b");
    expect(sent.map((s) => s.init.headers["authorization"])).toEqual(["Bearer t1", "Bearer t2"]);
    stop.abort();
    expect(sent[0]!.init.signal.aborted).toBe(true);
    expect(sent[1]!.init.signal.aborted).toBe(false);
  });

  it("uses the global fetch by default", async () => {
    const global = vi.fn(async () => ({ status: 200, headers: new Headers(), text: async () => "[1]" }));
    vi.stubGlobal("fetch", global);
    const c = createConditionalGet({ by: "x", token: TOKEN });
    expect(await c.get("a")).toEqual([1]);
    expect(global).toHaveBeenCalledOnce();
  });

  it("keeps working when the store fails", async () => {
    const broken: EtagStore = {
      get: () => Promise.reject(new Error("read")),
      set: () => Promise.reject(new Error("write")),
      touch: () => Promise.reject(new Error("touch")),
      flush: () => Promise.reject(new Error("flush")),
    };
    const { fetch } = fakeFetch([answer(200, "{}", { etag: 'W/"a"' })]);
    const { c } = client(fetch, { store: broken });
    expect(await c.get("a")).toEqual({});
    expect(await c.flush()).toMatchObject({ calls: 1 });
    const touchy: EtagStore = { get: () => ({ etag: 'W/"a"', text: "[2]" }), set: () => undefined, touch: () => Promise.reject(new Error("touch")) };
    const d = client(fakeFetch([answer(304)]).fetch, { store: touchy }).c;
    expect(await d.get("a")).toEqual([2]);
    expect(d.stats().notModified).toBe(1);
  });

  it("marks the stored answer as new after a 304, under the key that it stored", async () => {
    const calls: string[] = [];
    const inner = memoryEtagStore();
    const store: EtagStore = {
      get: (key) => inner.get(key),
      set: (key, entry) => { calls.push(`set ${key}`); return inner.set(key, entry); },
      touch: (key) => void calls.push(`touch ${key}`),
    };
    const { c } = client(fakeFetch([etagged]).fetch, { store });
    await c.get("a");
    await c.get("a");
    expect(calls).toHaveLength(2);
    expect(calls[1]).toBe(calls[0]!.replace("set", "touch"));
  });

  it("does not use the stored answer of another version of the API", async () => {
    const store = memoryEtagStore();
    const { fetch, sent } = fakeFetch([etagged]);
    await client(fetch, { store, apiVersion: "2022-11-28" }).c.get("a");
    await client(fetch, { store, apiVersion: "2026-03-10" }).c.get("a");
    expect(sent[1]!.init.headers["if-none-match"]).toBeUndefined();
  });

  it("reads again with no ETag when the stored body is damaged, and stores the new answer", async () => {
    const entries = new Map<string, EtagEntry>();
    const store: EtagStore = { get: (key) => entries.get(key) ?? { etag: 'W/"x"', text: '{"cut' }, set: (key, entry) => void entries.set(key, entry) };
    const { fetch, sent } = fakeFetch([etagged]);
    const { c } = client(fetch, { store });
    expect(await c.get("a")).toEqual({ url: "https://api.github.com/a" });
    expect(sent[0]!.init.headers["if-none-match"]).toBeUndefined();
    await c.get("a");
    expect(c.stats()).toMatchObject({ calls: 1, notModified: 1 });
  });

  it("gives a RestGetError when the body stops before its end, and counts the call and its budget", async () => {
    const cut: FetchGet = async () => ({ status: 200, headers: new Headers(limits(3000)), text: () => Promise.reject(new TypeError("terminated")) });
    for (const read of ["get", "text"] as const) {
      const { c } = client(cut);
      const error: unknown = await c[read]("repos/o/r").catch((e: unknown) => e);
      expect(error).toBeInstanceOf(RestGetError);
      expect(error).toMatchObject({ status: 0, message: "The body of the GET of repos/o/r stopped before its end: TypeError." });
      expect(c.stats()).toMatchObject({ calls: 1, budget: { remaining: 3000 } });
    }
    await expect(client(cut).c.budget()).rejects.toBeInstanceOf(RestGetError);
  });

  it("keeps the smaller budget when an answer comes late, and a hold follows", async () => {
    const { c } = client(fakeFetch([answer(200, "{}", limits(900)), answer(200, "{}", limits(1200))]).fetch, { floor: 0 });
    await c.get("a");
    await c.get("b");
    expect(c.stats().budget?.remaining).toBe(900);
    const body = JSON.stringify({ resources: { core: { limit: 5000, remaining: 4800, reset: RESET } } });
    const { c: d } = client(fakeFetch([answer(200, "{}", limits(1100)), answer(200, body)]).fetch);
    await d.get("a");
    // The page of the limits gives more calls than the headers of a real answer in the same window.
    await expect(d.guard("the batch read", 200)).rejects.toThrow(RestFloorError);
    expect(await client(fakeFetch([answer(200, body)]).fetch).c.guard("the batch read", 200)).toMatchObject({ remaining: 4800 });
  });

  it("a wrong end of the window does not stop a read", async () => {
    const wrong = limits(3, { "x-ratelimit-reset": "999999999999999" });
    const { c } = client(fakeFetch([answer(200, "{}", wrong)]).fetch);
    await c.get("a");
    expect(await c.get("b")).toEqual({});
    expect(c.stats().budget).toBeNull();
  });

  it("text keeps no character for 0, and refuses a count that is not a whole number", async () => {
    const { fetch, sent } = fakeFetch([answer(200, "0123456789")]);
    const { c } = client(fetch);
    expect(await c.text("a", { maxChars: 0 })).toBe("");
    for (const maxChars of [-1, 1.5, Number.NaN]) await expect(c.text("a", { maxChars }), String(maxChars)).rejects.toThrow(RangeError);
    expect(sent).toHaveLength(1);
  });

  it("text reads the stream of a body in parts, and get stops at its most characters", async () => {
    const parts = ["h\u00e9", "llo ", "w\u00f6rld"].join("");
    const bytes = new TextEncoder().encode(parts.repeat(3));
    const streamed = (size: number): { fetch: FetchGet; state: { read: number; cancelled: boolean } } => {
      const state = { read: 0, cancelled: false };
      const fetch: FetchGet = async () => {
        const body = new ReadableStream<Uint8Array>({
          pull(controller) {
            if (state.read >= bytes.length) return controller.close();
            controller.enqueue(bytes.subarray(state.read, state.read + size));
            state.read += size;
          },
          cancel() { state.cancelled = true; },
        }, { highWaterMark: 0 });
        return { status: 200, headers: new Headers(), body, text: () => Promise.reject(new Error("text holds the whole body")) };
      };
      return { fetch, state };
    };
    // A part of one byte cuts the characters of two bytes.
    for (const size of [1, 2, 7]) expect(await client(streamed(size).fetch).c.text("log", { maxChars: 7 })).toBe("o w\u00f6rld".slice(-7));
    const long = streamed(4);
    const error: unknown = await client(long.fetch, { maxBodyChars: 10 }).c.get("big").catch((e: unknown) => e);
    expect(error).toMatchObject({ name: "RestGetError", message: "The answer 200 to the GET of big has more than 10 characters." });
    expect(long.state.cancelled).toBe(true);
    await expect(client(fakeFetch([answer(200, "[1,2,3]")]).fetch, { maxBodyChars: 6 }).c.get("a")).rejects.toThrow(/more than 6/);
    expect(await client(fakeFetch([answer(200, "[1,2,3]")]).fetch, { maxBodyChars: 7 }).c.get("a")).toEqual([1, 2, 3]);
    expect(() => client(long.fetch, { maxBodyChars: 0 })).toThrow(RangeError);
  });

  it("text gives the end of a long text and counts the call", async () => {
    const { fetch, sent } = fakeFetch([answer(200, "0123456789", limits(3000)), answer(500, "oops"), answer(200, "short")]);
    const { c } = client(fetch);
    expect(await c.text("repos/o/r/actions/jobs/1/logs", { maxChars: 4 })).toBe("6789");
    expect(sent[0]!.init.headers["if-none-match"]).toBeUndefined();
    await expect(c.text("x")).rejects.toMatchObject({ status: 500 });
    expect(await c.text("y")).toBe("short");
    expect(c.stats()).toMatchObject({ calls: 3, budget: { remaining: 3000 } });
  });

  it("budget and guard read rate_limit, which does not count", async () => {
    const body = (remaining: number) => JSON.stringify({ resources: { core: { limit: 5000, remaining, reset: RESET }, graphql: { limit: 5000, remaining: 4900, reset: RESET } } });
    const { fetch, sent } = fakeFetch([answer(200, body(1500)), answer(200, body(1500)), answer(200, body(1500)), answer(200, "{}"), answer(500), answer(200, "nope")]);
    const holds: FloorHold[] = [];
    const { c } = client(fetch, { onHold: (h) => holds.push(h) });
    expect((await c.budget())["graphql"]?.remaining).toBe(4900);
    expect(sent[0]!.url).toBe("https://api.github.com/rate_limit");
    expect(await c.guard("the batch read", 400)).toMatchObject({ remaining: 1500 });
    const stop = new AbortController();
    await expect(c.guard("the batch read", 600, stop.signal)).rejects.toThrow("a read of up to 600 calls goes under the floor of 1000. the batch read waits.");
    expect(holds).toHaveLength(1);
    await expect(c.guard("x")).rejects.toThrow(/no core resource/);
    await expect(c.budget()).rejects.toMatchObject({ status: 500 });
    await expect(c.budget()).rejects.toThrow(/not JSON/);
    expect(c.stats()).toMatchObject({ calls: 0, holds: 1, budget: { remaining: 1500 } });
  });

  it("writes a count record for each span, and flush writes the open span", async () => {
    const records: CallCountRecord[] = [];
    const { fetch } = fakeFetch([etagged]);
    const { c, tick } = client(fetch, { by: "nightly-report", sink: (r) => void records.push(r), countEveryMs: 60_000 });
    expect(await c.flush()).toBeNull();
    await c.get("a");
    tick(30_000);
    await c.get("a");
    expect(records).toEqual([]);
    tick(30_000);
    await c.get("b");
    expect(records).toEqual([{ from: "2026-12-05T22:00:00Z", at: "2026-12-05T22:01:00Z", by: "nightly-report", calls: 2, notModified: 1 }]);
    tick(5_000);
    await c.get("b");
    expect(await c.flush()).toEqual({ from: "2026-12-05T22:01:00Z", at: "2026-12-05T22:01:05Z", by: "nightly-report", calls: 0, notModified: 1 });
    expect(records).toHaveLength(2);
    expect(callsByCaller(records)).toEqual({ "nightly-report": 2 });
  });

  it("a failed sink does not stop a read", async () => {
    const { fetch } = fakeFetch([answer(200, "{}")]);
    const { c } = client(fetch, { sink: () => Promise.reject(new Error("disk full")), countEveryMs: 0 });
    expect(await c.get("a")).toEqual({});
  });
});
