/**
 * The next lookups after a loopback answer (`polite-crawler/lookup`), through `checkHost` and through the procedure `http.request`.
 *
 * A false resolver gives a list of answers, and a fake clock moves the waits. Thus no DNS runs, and no test waits for real time.
 */

import { fakeClock, type FakeClock } from "@mark1russell7/algebra/clock";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SeverityNumber, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import fc from "fast-check";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { HOST_LOOKUP_ATTRIBUTES as KEYS, HOST_LOOKUP_EVENT, HOST_LOOKUP_METRIC } from "polite-crawler/lookup";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createHostFetch } from "./host-fetch.js";
import { createHttpModule } from "./module.js";
import { checkHost, createHostPolicy, HOST_LOOKUP_SCOPE, HOST_NOT_ALLOWED, MAX_LOOPBACK_WAIT_MS, type HostCheckOptions, type HostPolicyOptions, type HostResolver } from "./policy.js";
import type { HttpRequestOutput } from "./types.js";

const PATH = ["http", "request"];
const LOOP = ["127.0.0.2"];
const GOOD = ["93.184.216.34"];
const HOST = "api.example.com";

/** One answer of the false resolver: addresses, an error, or no answer at all */
type Answer = readonly string[] | Error | "hangs";

/** This function makes a false resolver. It gives each answer of the list in turn, and then the last one again. */
function falseResolver(clock: FakeClock, ...answers: readonly Answer[]): { readonly resolve: HostResolver; readonly at: number[] } {
  const at: number[] = [];
  const resolve: HostResolver = async () => {
    const answer = answers[Math.min(at.length, answers.length - 1)]!;
    at.push(clock.now());
    if (answer === "hangs") return new Promise(() => undefined);
    if (answer instanceof Error) throw answer;
    return answer.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  };
  return { resolve, at };
}

/**
 * This function waits for a promise. It moves the fake clock in steps of 100 ms while a wait is open. Without an open wait, it gives
 * the real event loop its time, for the load of a module and for a socket.
 */
async function settle<T>(clock: FakeClock, promise: Promise<T>): Promise<{ readonly value?: T; readonly error?: unknown; readonly ms: number }> {
  let end: { value?: T; error?: unknown } | undefined;
  void promise.then(
    (value) => (end = { value }),
    (error: unknown) => (end = { error }),
  );
  while (!end && clock.now() < 60_000) {
    if (clock.pending > 0) await clock.advance(100);
    else await new Promise((resolve) => setTimeout(resolve, 1));
  }
  if (!end) throw new Error("The check did not end in 60 seconds");
  return { ...end, ms: clock.now() };
}

/** This function runs one host check with a false resolver. The random part of each wait is 0, so the waits are 1, 2, 4 and 8 seconds. */
async function check(answers: readonly Answer[], options: HostPolicyOptions = {}, limits: HostCheckOptions = {}, url = `https://${HOST}/`) {
  const clock = fakeClock(0);
  const { resolve, at } = falseResolver(clock, ...answers);
  const policy = createHostPolicy({ resolve, clock, random: () => 0, ...options });
  return { ...(await settle(clock, checkHost(policy, new URL(url), PATH, "the URL", limits))), at };
}

const forbidden = { code: "FORBIDDEN", reason: HOST_NOT_ALLOWED };

beforeAll(async () => {
  // The module is in the cache for each test
  await import("polite-crawler/lookup");
});

describe("a public name with a loopback answer", () => {
  it("uses the good answer of the second lookup, after a wait of one second", async () => {
    const end = await check([LOOP, GOOD]);
    expect(end).toMatchObject({ value: { hostname: HOST, port: 443, addresses: [{ address: "93.184.216.34", family: 4 }] }, at: [0, 1_000] });
  });

  it("refuses the name when no answer is good, and the error names the host, the address, the resolver and the count", async () => {
    const end = await check([LOOP]);
    expect(end.error).toMatchObject({
      ...forbidden,
      message: `http.request: the host ${HOST} of the URL is not allowed: 127.0.0.2 is a loopback address (the resolver of the host policy, 7 lookups in 29 s)`,
    });
    expect(end.at).toEqual([0, 1_000, 3_000, 7_000, 15_000, 23_000, 29_000]);
    expect(end.ms).toBeLessThanOrEqual(MAX_LOOPBACK_WAIT_MS);
  });

  it("ends in 30 seconds and makes at most 12 lookups for each random part of the waits", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }), { minLength: 1, maxLength: 12 }), fc.integer({ min: 0, max: 30_000 }), async (parts, loopbackWaitMs) => {
        let next = 0;
        const end = await check([LOOP], { loopbackWaitMs, random: () => parts[next++ % parts.length]! });
        expect(end.error).toMatchObject(forbidden);
        expect(end.at.at(-1)).toBeLessThanOrEqual(loopbackWaitMs);
        expect(end.ms).toBeLessThanOrEqual(loopbackWaitMs + 100);
        expect(end.at.length).toBeLessThanOrEqual(12);
      }),
      { seed: seedOf("the waits after a loopback answer"), numRuns: 60 },
    );
  });

  it("does not look up again for a mix of a loopback and a public address, and gives only the public one", async () => {
    const end = await check([["127.0.0.2", "93.184.216.34", "::1"]]);
    expect(end).toMatchObject({ value: { addresses: [{ address: "93.184.216.34", family: 4 }] }, at: [0], ms: 0 });
    expect(end.value!.addresses).toHaveLength(1);
  });

  it("stops the wait at the abort of the signal, throws its reason and looks up no more", async () => {
    const clock = fakeClock(0);
    const { resolve, at } = falseResolver(clock, LOOP);
    const caller = new AbortController();
    const reason = new Error("the caller went away");
    clock.after(2_000, () => caller.abort(reason));
    const end = await settle(clock, checkHost(createHostPolicy({ resolve, clock, random: () => 0 }), new URL(`https://${HOST}/`), PATH, "the URL", { signal: caller.signal }));
    expect(end.error).toBe(reason);
    expect(end.ms).toBe(2_000);
    await clock.advance(60_000);
    expect(at).toEqual([0, 1_000]);
    expect(clock.pending).toBe(0);
  });

  it("throws the reason of a signal that aborted before the first wait", async () => {
    const reason = new Error("too late");
    const end = await check([LOOP], {}, { signal: AbortSignal.abort(reason) });
    expect(end.error).toBe(reason);
    expect(end.at).toEqual([0]);
  });

  it("ends at the limit when a lookup gives no answer", async () => {
    const end = await check([LOOP, "hangs"]);
    expect(end.error).toMatchObject(forbidden);
    expect(end.ms).toBe(MAX_LOOPBACK_WAIT_MS);
  });

  it("ends one second before the time limit of the call, so the caller gets the refusal", async () => {
    const end = await check([LOOP], {}, { remainingMs: 6_000 });
    expect(end.error).toMatchObject({ ...forbidden, message: expect.stringContaining("4 lookups in 4 s") });
    expect((await check([LOOP], {}, { remainingMs: 1_500 })).at).toEqual([0]);
  });

  it("refuses another special address of a later answer at once", async () => {
    const end = await check([LOOP, ["10.0.0.5"]]);
    expect(end.error).toMatchObject({ ...forbidden, message: expect.stringContaining("10.0.0.5 is a private address (the resolver of the host policy, 2 lookups in 1 s)") });
    expect(end.at).toEqual([0, 1_000]);
  });

  it("gives the error of a later lookup that fails", async () => {
    const end = await check([LOOP, Object.assign(new Error("no such name"), { code: "ENOTFOUND" })]);
    expect(end.error).toMatchObject({ message: `http.request: the host ${HOST} of the URL has no address (ENOTFOUND)` });
    expect(end.at).toEqual([0, 1_000]);
  });
});

describe("one lookup only", () => {
  it.each<[string, readonly Answer[], HostPolicyOptions, string]>([
    ["a private address", [["10.0.0.5"], GOOD], {}, `https://${HOST}/`],
    ["a mix of a loopback and a private address", [["127.0.0.2", "10.0.0.5"], GOOD], {}, `https://${HOST}/`],
    ["a name of the local network", [LOOP, GOOD], {}, "http://printer.local/"],
    ["a name with no dot", [LOOP, GOOD], {}, "http://intranet/"],
    ["loopbackWaitMs: 0", [LOOP, GOOD], { loopbackWaitMs: 0 }, `https://${HOST}/`],
    ["publicHosts: false", [LOOP, GOOD], { publicHosts: false, allow: ["10.0.0.0/8"] }, `https://${HOST}/`],
  ])("refuses %s at once", async (_name, answers, options, url) => {
    const end = await check(answers, options, {}, url);
    expect(end.error).toMatchObject({ ...forbidden, message: expect.stringContaining("(the resolver of the host policy, 1 lookup)") });
    expect(end).toMatchObject({ at: [0], ms: 0 });
  });

  it("allows a loopback address that allow names", async () => {
    expect(await check([LOOP], { allow: [HOST] })).toMatchObject({ value: { addresses: [{ address: "127.0.0.2" }] }, at: [0] });
    expect(await check([LOOP], { allow: ["127.0.0.0/8"] })).toMatchObject({ value: { addresses: [{ address: "127.0.0.2" }] }, at: [0] });
  });

  it("allows a loopback address of a name of the local network that allow names, also with loopbackNames: false", async () => {
    const options = { allow: ["localhost", "printer.local"], publicHosts: false, loopbackNames: false };
    for (const name of ["localhost", "printer.local"]) expect(await check([LOOP], options, {}, `http://${name}/`)).toMatchObject({ value: { addresses: [{ address: "127.0.0.2" }] }, at: [0] });
  });

  it.each([-1, MAX_LOOPBACK_WAIT_MS + 1, Number.NaN])("refuses loopbackWaitMs: %d at the start", (loopbackWaitMs) => {
    expect(() => createHostPolicy({ loopbackWaitMs })).toThrow(RangeError);
  });
});

describe("a public name of allow with loopbackNames: false", () => {
  const NAMED = { allow: [HOST], publicHosts: false, loopbackNames: false };

  it("uses the good answer of the second lookup", async () => {
    expect(await check([LOOP, GOOD], NAMED)).toMatchObject({ value: { addresses: [{ address: "93.184.216.34", family: 4 }] }, at: [0, 1_000] });
    expect(await check([["::1"], GOOD], { ...NAMED, allow: ["*.example.com"] })).toMatchObject({ value: { addresses: [{ address: "93.184.216.34" }] }, at: [0, 1_000] });
  });

  it("refuses the name when no answer is good", async () => {
    expect((await check([LOOP], NAMED)).error).toMatchObject({ ...forbidden, message: expect.stringContaining("127.0.0.2 is a loopback address (the resolver of the host policy, 7 lookups in 29 s)") });
    expect(await check([LOOP, GOOD], { ...NAMED, loopbackWaitMs: 0 })).toMatchObject({ error: forbidden, at: [0] });
  });

  it("keeps a private address, and only that address of a mix with a loopback address", async () => {
    expect(await check([["10.0.0.5"]], NAMED)).toMatchObject({ value: { addresses: [{ address: "10.0.0.5" }] }, at: [0] });
    const mix = await check([["127.0.0.2", "10.0.0.5"]], NAMED);
    expect(mix).toMatchObject({ value: { addresses: [{ address: "10.0.0.5" }] }, at: [0] });
    expect(mix.value!.addresses).toHaveLength(1);
  });

  it("keeps a loopback address that a range of allow has", async () => {
    expect(await check([LOOP], { ...NAMED, allow: [HOST, "127.0.0.0/8"] })).toMatchObject({ value: { addresses: [{ address: "127.0.0.2" }] }, at: [0] });
  });
});

describe("the telemetry of the lookups", () => {
  const capture = captureTelemetry();
  let stop: () => void;
  beforeEach(() => {
    stop = capture.register();
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  });
  afterEach(async () => {
    stop();
    context.disable();
    await capture.reset();
  });
  afterAll(() => capture.shutdown());

  /** This function runs a check in a span. It gives the events of the span, the points of the counter and the records. */
  async function observed(...args: Parameters<typeof check>) {
    await trace.getTracer("test").startActiveSpan("call", async (span) => {
      await check(...args);
      span.setStatus({ code: SpanStatusCode.OK });
      span.end();
    });
    const events = (await capture.spans()).flatMap((span) => span.events);
    expect(events.every((event) => event.name === HOST_LOOKUP_EVENT)).toBe(true);
    const points = (await capture.metricPoints()).filter((point) => point.name === HOST_LOOKUP_METRIC);
    return {
      events: events.map((event) => event.attributes),
      counts: Object.fromEntries(points.map((point) => [String(point.attributes[KEYS.outcome]), point.value])),
      keys: [...new Set(points.flatMap((point) => Object.keys(point.attributes)))],
      records: await capture.logRecords(),
    };
  }

  it("has an event, a count and a record for a name that recovers", async () => {
    const { events, counts, keys, records } = await observed([LOOP, LOOP, GOOD]);
    expect(events).toEqual([
      { [KEYS.host]: HOST, [KEYS.outcome]: "again", [KEYS.number]: 1, [KEYS.addresses]: LOOP, [KEYS.elapsed]: 0, [KEYS.fault]: "loopback" },
      { [KEYS.host]: HOST, [KEYS.outcome]: "again", [KEYS.number]: 2, [KEYS.addresses]: LOOP, [KEYS.elapsed]: 1, [KEYS.fault]: "loopback" },
      { [KEYS.host]: HOST, [KEYS.outcome]: "recovered", [KEYS.number]: 3, [KEYS.addresses]: GOOD, [KEYS.elapsed]: 3, [KEYS.fault]: "loopback" },
    ]);
    expect(counts).toEqual({ again: 2, recovered: 1 });
    // A host name is an attribute with many values, so the metric does not have it
    expect(keys).toEqual([KEYS.outcome]);
    expect(records.map((record) => [record.instrumentationScope.name, record.severityNumber, record.attributes[KEYS.number]])).toEqual([
      [HOST_LOOKUP_SCOPE, SeverityNumber.WARN, 1],
      [HOST_LOOKUP_SCOPE, SeverityNumber.WARN, 2],
    ]);
    expect(records.every((record) => record.spanContext !== undefined)).toBe(true);
  });

  it("counts each lookup of a name that never recovers, and one refusal", async () => {
    const { events, counts, records } = await observed([LOOP]);
    expect(events).toHaveLength(7);
    expect(counts).toEqual({ again: 6, refused: 1 });
    expect(records).toHaveLength(7);
    expect(records.at(-1)!.body).toContain("the client refuses it");
  });

  it.each<[string, Answer]>([
    ["an error", new Error("no answer")],
    ["a private address", ["10.0.0.5"]],
    ["no answer before the limit", "hangs"],
  ])("counts %s of a later lookup as failed", async (_name, answer) => {
    expect((await observed([LOOP, answer])).counts).toEqual({ again: 1, failed: 1 });
  });

  it.each<[string, HostPolicyOptions, readonly string[]]>([
    ["a good first answer", {}, GOOD],
    ["a refusal of a policy with no new lookup", { loopbackWaitMs: 0 }, LOOP],
  ])("writes nothing for %s", async (_name, options, answer) => {
    expect(await observed([answer], options)).toMatchObject({ events: [], counts: {}, records: [] });
  });
});

describe("http.request and createHostFetch", () => {
  let requests = 0;
  const server = createServer((_request, response) => {
    requests++;
    response.end("hello");
  });
  let port: number;
  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });
  beforeEach(() => {
    requests = 0;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  /** The server has the address 127.0.0.1. An entry of `allow` makes it the good address, and 127.0.0.2 stays refused. */
  function request(answers: readonly Answer[], input: object = {}) {
    const clock = fakeClock(0);
    const { resolve, at } = falseResolver(clock, ...answers);
    const registry = createRegistry(createHttpModule({ allow: ["127.0.0.1"], resolve, clock, random: () => 0 }));
    const output = invokePath<HttpRequestOutput>(PATH, { url: `http://${HOST}:${port}/`, ...input }, { registry }).then((value) => outputValue(value, PATH));
    return { output, clock, at };
  }

  it("sends the request one time after a good second answer", async () => {
    const { output, clock, at } = request([LOOP, ["127.0.0.1"]]);
    const [result] = await Promise.all([output, settle(clock, output)]);
    expect(result).toMatchObject({ status: 200, body: "hello" });
    expect(at).toEqual([0, 1_000]);
    expect(requests).toBe(1);
  });

  it("sends nothing when no answer is good", async () => {
    const { output, clock } = request([LOOP]);
    expect((await settle(clock, output)).error).toMatchObject({ ...forbidden, message: expect.stringContaining("7 lookups") });
    expect(requests).toBe(0);
  });

  it("gives the refusal at once to a call with a short time limit", async () => {
    const { output, clock, at } = request([LOOP], { timeoutMs: 1_900 });
    expect((await settle(clock, output)).error).toMatchObject({ ...forbidden, message: expect.stringContaining("1 lookup)") });
    expect(at).toEqual([0]);
  });

  it("stops the member check of createHostFetch at the abort of its signal", async () => {
    const clock = fakeClock(0);
    const { resolve, at } = falseResolver(clock, LOOP);
    const { check: examine } = createHostFetch({ resolve, clock, random: () => 0 });
    const caller = new AbortController();
    const reason = new Error("stop");
    clock.after(500, () => caller.abort(reason));
    expect(await settle(clock, examine(`https://${HOST}/`, { signal: caller.signal }))).toMatchObject({ error: reason, ms: 500 });
    expect(at).toEqual([0]);
    expect((await settle(fakeClock(0), examine("http://10.0.0.1/", { signal: new AbortController().signal }))).error).toMatchObject(forbidden);
  });

  it("ends the lookups of the fetch of createHostFetch before the time limit of the caller", async () => {
    const clock = fakeClock(0);
    const { resolve, at } = falseResolver(clock, LOOP);
    const end = await settle(clock, createHostFetch({ resolve, clock, random: () => 0 })(`https://${HOST}/`, { timeoutMs: 5_000 }));
    expect(end.error).toMatchObject(forbidden);
    expect(end.ms).toBeLessThan(5_000);
    expect(at).toEqual([0, 1_000, 3_000]);
  });

  it("ends the lookups of the member check before the time limit of the caller", async () => {
    const clock = fakeClock(0);
    const { resolve, at } = falseResolver(clock, LOOP);
    const { check: examine } = createHostFetch({ resolve, clock, random: () => 0 });
    const end = await settle(clock, examine(`https://${HOST}/`, { timeoutMs: 5_000 }));
    expect(end.error).toMatchObject(forbidden);
    expect(end.ms).toBeLessThan(5_000);
    expect(at).toEqual([0, 1_000, 3_000]);
  });
});
