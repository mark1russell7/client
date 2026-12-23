// The follow client of a page: the resume from the cursor after a cut, the reset, the end, and its telemetry.
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry, type TelemetryCapture } from "@mark1russell7/rigor-testkit/otel";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { FollowClientError, followLog, type FollowClientItem, type FollowLogOptions, type FollowStreamClient } from "./follow-client.js";
import { EVENTLOG_ATTRIBUTES, FOLLOW_CLIENT_CALLS, FOLLOW_CLIENT_FAILURE_EVENT, FOLLOW_CLIENT_RETRY_EVENT, FOLLOW_CLIENT_SPAN } from "./telemetry.js";

const stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

const TOPIC = { types: ["*"] };

/** An error of a call, in the shape of `ClientError` of `@procedures/client`. */
function failure(code: string, retryable: boolean): Error {
  return Object.assign(new Error(`a failure ${code}`), { code, retryable });
}

/** One step of the script of a call: an item, an error that ends the call, or a wait for the abort of the call. */
type Step = { readonly item: unknown } | { readonly fail: unknown } | { readonly hang: true };

/** The input and the signal of one call of the fake client. */
interface Call {
  readonly input: { readonly topic: unknown; readonly cursor?: string; readonly limit?: number };
  readonly signal: AbortSignal | undefined;
}

/** This function gives a fake client: each call follows the next script. A call with no script ends with no item. */
function fakeClient(scripts: readonly (readonly Step[])[]): { readonly client: FollowStreamClient; readonly calls: Call[] } {
  const calls: Call[] = [];
  const client: FollowStreamClient = {
    stream<TReq, TRes>(method: { readonly service: string; readonly operation: string }, payload: TReq, options?: { readonly signal?: AbortSignal | undefined }): AsyncIterable<TRes> {
      expect(method).toEqual({ service: "eventlog", operation: "follow" });
      const script = scripts[calls.length] ?? [];
      calls.push({ input: payload as Call["input"], signal: options?.signal });
      const signal = options?.signal;
      return (async function* () {
        for (const step of script) {
          if ("item" in step) yield step.item as TRes;
          else if ("fail" in step) throw step.fail;
          else
            await new Promise<void>((_, reject) => {
              signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
            });
        }
      })();
    },
  };
  return { client, calls };
}

/** The options of a follow with no wait between the calls. */
function options(client: FollowStreamClient, more: Partial<FollowLogOptions> = {}): FollowLogOptions {
  return { client, topic: TOPIC, backoff: { base: 0 }, ...more };
}

const events = (cursor: string, ...ids: string[]): Step => ({ item: { kind: "events", events: ids.map((id) => ({ id })), cursor } });
const caughtUp = (cursor: string): Step => ({ item: { kind: "caught-up", cursor } });

/** This function reads the items of a follow until `stop` says true for an item, or until the follow ends. */
async function readUntil(follow: AsyncGenerator<FollowClientItem, void>, stop: (item: FollowClientItem) => boolean = () => false): Promise<FollowClientItem[]> {
  const items: FollowClientItem[] = [];
  for await (const item of follow) {
    items.push(item);
    if (stop(item)) break;
  }
  return items;
}

describe("followLog", () => {
  it("calls again from the cursor of the last item after a cut, so the page gets each event one time", async () => {
    const { client, calls } = fakeClient([
      [events("c1", "e1"), caughtUp("c1"), events("c2", "e2"), { fail: new TypeError("fetch failed") }],
      [events("c3", "e3"), caughtUp("c3")],
    ]);
    const items = await readUntil(followLog(options(client, { cursor: "c0", limit: 10 })), (item) => item.kind === "caught-up" && item.cursor === "c3");
    expect(calls.map((call) => call.input)).toEqual([
      { topic: TOPIC, cursor: "c0", limit: 10 },
      { topic: TOPIC, cursor: "c2", limit: 10 },
    ]);
    const ids = items.flatMap((item) => (item.kind === "events" ? item.events.map((event) => event.id) : []));
    expect(ids).toEqual(["e1", "e2", "e3"]);
  });

  it("calls again after SLOW_CONSUMER, UNAVAILABLE and a call that ends", async () => {
    const retries: string[] = [];
    const { client, calls } = fakeClient([[events("c1", "e1"), { fail: failure("SLOW_CONSUMER", true) }], [{ fail: failure("UNAVAILABLE", false) }], [], [caughtUp("c1")]]);
    await readUntil(followLog(options(client, { onRetry: (retry) => retries.push(`${retry.code} ${String(retry.failures)}`) })), (item) => item.kind === "caught-up");
    expect(calls.map((call) => call.input.cursor)).toEqual([undefined, "c1", "c1", "c1"]);
    // No item comes between the three failures, so their count goes up.
    expect(retries).toEqual(["SLOW_CONSUMER 1", "UNAVAILABLE 2", "ENDED 3"]);
  });

  it("waits for the backoff before each new call", async () => {
    const delays: number[] = [];
    const { client } = fakeClient([[{ fail: failure("UNAVAILABLE", true) }], [{ fail: failure("UNAVAILABLE", true) }], [caughtUp("c1")]]);
    const clock = { now: () => 0, after: (ms: number, run: () => void) => (delays.push(ms), setTimeout(run, 0), () => undefined) };
    await readUntil(followLog({ client, topic: TOPIC, clock, random: () => 0 }), (item) => item.kind === "caught-up");
    expect(delays).toEqual([250, 500]);
  });

  it("gives one item reset and ends for a cursor that the log does not know", async () => {
    const { client, calls } = fakeClient([[{ fail: failure("CURSOR_UNKNOWN", false) }]]);
    expect(await readUntil(followLog(options(client, { cursor: "old" })))).toEqual([{ kind: "reset", reason: "CURSOR_UNKNOWN" }]);
    expect(calls).toHaveLength(1);
  });

  it("ends with the error of a refusal", async () => {
    const { client, calls } = fakeClient([[{ fail: failure("FORBIDDEN", false) }]]);
    const error = await readUntil(followLog(options(client))).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(FollowClientError);
    expect(error).toMatchObject({ code: "FORBIDDEN", retryable: false, failures: 1 });
    expect(calls).toHaveLength(1);
  });

  it("ends after maxAttempts failures with no item, and an item starts the count again", async () => {
    const cut = { fail: new Error("closed") };
    const { client, calls } = fakeClient([[cut], [events("c1", "e1"), cut], [cut], [cut], [cut]]);
    // The item of the second call starts the count again: the second, third and fourth calls are the three failures.
    const error = await readUntil(followLog(options(client, { maxAttempts: 3 }))).catch((thrown: unknown) => thrown);
    expect(error).toMatchObject({ code: "CONNECTION_CLOSED", retryable: true, failures: 3 });
    expect(calls).toHaveLength(4);
  });

  it("stops the call at the abort of the signal, with no error", async () => {
    const { client, calls } = fakeClient([[caughtUp("c1"), { hang: true }]]);
    const controller = new AbortController();
    const follow = followLog(options(client, { signal: controller.signal }));
    expect((await follow.next()).value).toEqual({ kind: "caught-up", cursor: "c1" });
    const next = follow.next();
    controller.abort();
    expect(await next).toEqual({ done: true, value: undefined });
    expect(calls[0]?.signal?.aborted).toBe(true);
  });

  it("stops the call when the reader stops its loop", async () => {
    const { client, calls } = fakeClient([[caughtUp("c1"), { hang: true }]]);
    await readUntil(followLog(options(client)), () => true);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.signal?.aborted).toBe(true);
  });

  it("ends with no error at an abort during the backoff", async () => {
    const controller = new AbortController();
    const { client, calls } = fakeClient([[{ fail: failure("UNAVAILABLE", true) }]]);
    const follow = followLog({ client, topic: TOPIC, signal: controller.signal, backoff: { base: 60_000 }, onRetry: () => controller.abort() });
    expect(await readUntil(follow)).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it("gives the text of a thrown value that is not an error, as a cut connection", async () => {
    const { client } = fakeClient([[{ fail: "a closed socket" }]]);
    const error = await readUntil(followLog(options(client, { maxAttempts: 1 }))).catch((thrown: unknown) => thrown);
    expect(error).toMatchObject({ code: "CONNECTION_CLOSED", retryable: true, failures: 1 });
    expect((error as Error).message).toContain("a closed socket");
  });

  it("keeps a failure of the close of a call away from the page", async () => {
    const client: FollowStreamClient = {
      stream<TReq, TRes>(_method: unknown, _payload: TReq): AsyncIterable<TRes> {
        return {
          [Symbol.asyncIterator]: () => ({
            next: async () => ({ done: false, value: { kind: "caught-up", cursor: "c1" } as TRes }),
            return: async () => Promise.reject(new Error("the close failed")),
          }),
        };
      },
    };
    expect(await readUntil(followLog(options(client)), () => true)).toEqual([{ kind: "caught-up", cursor: "c1" }]);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it("does not call when the signal is already aborted", async () => {
    const { client, calls } = fakeClient([]);
    expect(await readUntil(followLog(options(client, { signal: AbortSignal.abort() })))).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("skips an item of another kind, as a newer host can send", async () => {
    const odd = [{ kind: "new-kind", cursor: "x" }, null, "text", { kind: "events", cursor: "c1" }, { kind: "events", events: [] }];
    const { client } = fakeClient([[...odd.map((item) => ({ item })), caughtUp("c1")]]);
    expect(await readUntil(followLog(options(client)), (item) => item.kind === "caught-up")).toEqual([{ kind: "caught-up", cursor: "c1" }]);
  });

  it("gives each event one time in order for each plan of cuts (property)", async () => {
    // The clock ends each wait at once, with no timer. A timer of Windows takes 15 ms, and the plans have about 1,000 waits.
    const clock: FollowLogOptions["clock"] = { now: () => 0, after: (_ms, run) => (queueMicrotask(run), () => undefined) };
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 30 }), fc.array(fc.integer({ min: 0, max: 4 }), { minLength: 0, maxLength: 12 }), fc.integer({ min: 1, max: 4 }), async (count, cuts, pageSize) => {
        // A fake host: the cursor is the count of the events before it. Call `n` gives at most `cuts[n]` items, then a cut.
        let call = 0;
        const client: FollowStreamClient = {
          stream<TReq, TRes>(_method: unknown, payload: TReq): AsyncIterable<TRes> {
            const allowed = cuts[call];
            call += 1;
            const from = Number((payload as { cursor?: string }).cursor ?? "0");
            return (async function* () {
              let given = 0;
              for (let at = from; at < count; at += pageSize) {
                if (allowed !== undefined && given >= allowed) throw new Error("cut");
                const ids = Array.from({ length: Math.min(pageSize, count - at) }, (_, offset) => `e${String(at + offset)}`);
                yield { kind: "events", events: ids.map((id) => ({ id })), cursor: String(at + ids.length) } as TRes;
                given += 1;
              }
              if (allowed !== undefined && given >= allowed) throw new Error("cut");
              yield { kind: "caught-up", cursor: String(count) } as TRes;
            })();
          },
        };
        const items = await readUntil(followLog(options(client, { maxAttempts: 100, clock })), (item) => item.kind === "caught-up");
        const ids = items.flatMap((item) => (item.kind === "events" ? item.events.map((event) => event.id) : []));
        return JSON.stringify(ids) === JSON.stringify(Array.from({ length: count }, (_, at) => `e${String(at)}`));
      }),
      { seed: seedOf("eventlog/follow-client/cuts"), numRuns: 200 },
    );
  });
});

describe("the telemetry of followLog", () => {
  /** This function starts the SDK of the test: the capture, its global providers and a context manager. */
  function startSdk(): TelemetryCapture {
    const capture = captureTelemetry();
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const unregister = capture.register();
    stops.push(async () => {
      unregister();
      context.disable();
      await capture.shutdown();
    });
    return capture;
  }

  it("gives one span and one point for each call, with the outcome and no cursor", async () => {
    const capture = startSdk();
    const { client } = fakeClient([[events("cursor-one", "e1"), { fail: failure("UNAVAILABLE", true) }], [caughtUp("cursor-one"), { hang: true }]]);
    await readUntil(followLog(options(client)), (item) => item.kind === "caught-up");

    const spans = (await capture.spans()).filter((span) => span.name === FOLLOW_CLIENT_SPAN);
    expect(spans.map((span) => span.attributes)).toEqual([
      { "procedures.eventlog.attempt": 1, [EVENTLOG_ATTRIBUTES.outcome]: "retry", [EVENTLOG_ATTRIBUTES.events]: 1, [EVENTLOG_ATTRIBUTES.errorType]: "UNAVAILABLE" },
      { "procedures.eventlog.attempt": 2, [EVENTLOG_ATTRIBUTES.outcome]: "ended", [EVENTLOG_ATTRIBUTES.events]: 0 },
    ]);
    const points = (await capture.metricPoints()).filter((point) => point.name === FOLLOW_CLIENT_CALLS);
    expect(points.map((point) => point.attributes[EVENTLOG_ATTRIBUTES.outcome]).sort()).toEqual(["ended", "retry"]);
    const records = (await capture.logRecords()).filter((record) => record.eventName === FOLLOW_CLIENT_RETRY_EVENT);
    expect(records).toHaveLength(1);
    expect(records[0]?.spanContext?.spanId).toBe(spans[0]?.spanContext().spanId);
    expect(JSON.stringify([spans.map((span) => span.attributes), points, records.map((record) => record.attributes)])).not.toContain("cursor-one");
  });

  it("gives an error span and an error record for a failure that ends the follow", async () => {
    const capture = startSdk();
    const { client } = fakeClient([[{ fail: failure("FORBIDDEN", false) }]]);
    await expect(readUntil(followLog(options(client)))).rejects.toThrow(FollowClientError);

    const [span] = (await capture.spans()).filter((one) => one.name === FOLLOW_CLIENT_SPAN);
    expect(span?.status.code).toBe(2);
    expect(span?.attributes[EVENTLOG_ATTRIBUTES.errorType]).toBe("FORBIDDEN");
    const records = (await capture.logRecords()).filter((record) => record.eventName === FOLLOW_CLIENT_FAILURE_EVENT);
    expect(records.map((record) => record.attributes)).toEqual([{ [EVENTLOG_ATTRIBUTES.errorType]: "FORBIDDEN" }]);
    expect(records[0]?.spanContext?.traceId).toBe(span?.spanContext().traceId);
  });

  it("reads the stream in the context of the span of the call", async () => {
    startSdk();
    const seen: (string | undefined)[] = [];
    const client: FollowStreamClient = {
      stream<TReq, TRes>(_method: unknown, _payload: TReq): AsyncIterable<TRes> {
        return (async function* () {
          const { trace } = await import("@opentelemetry/api");
          seen.push(trace.getActiveSpan()?.spanContext().spanId);
          yield { kind: "caught-up", cursor: "c1" } as TRes;
        })();
      },
    };
    await readUntil(followLog(options(client)), () => true);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(/^[0-9a-f]{16}$/u);
  });
});
