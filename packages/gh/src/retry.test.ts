/**
 * The retry of a read of GitHub (`retry.ts`): the faults that start a new try, the answers that end the read, the writes that get one
 * try, the waits on a fake clock, the telemetry, and the option `tries` of the procedure `gh.api` with a fake shell.
 */

import { fakeClock } from "@mark1russell7/service/testing";
import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SeverityNumber, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { fakeShell, type FakeShellResult } from "@procedures/shell/testing";
import fc from "fast-check";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { ghModule } from "./module.js";
import { GhError } from "./procedures/gh/shared.js";
import { ReadFaultError } from "./read-fault.js";
import { canPass, faultOfError, isReadCall, RETRY_DEFAULTS, RETRY_SCOPE, retryRead, type RetryReadOptions } from "./retry.js";

const SEEDS = seedsFrom(process.env["SEED"], [seedOf("gh retry") | 0]);
const READ = ["api", "repos/example-owner/busy-repo/pulls/7"];
const WRITE = ["api", "--method", "POST", "repos/example-owner/busy-repo/issues"];
const NAME = "GET /repos/{owner}/{repo}/pulls/{number}";

const gateway = "gh: HTTP 504: Gateway Timeout (https://api.github.com/repos/example-owner/busy-repo/pulls/7)";
const missing = "gh: Not Found (HTTP 404)";
const failed = (stderr: string, exitCode = 1): GhError => new GhError(`gh api failed: ${stderr}`, exitCode, stderr);

/** This function does a read that throws each error of the list in turn, and then gives "answer". The clock moves only here. */
async function run(errors: readonly unknown[], args: readonly string[] = READ, options: RetryReadOptions = {}) {
  const clock = fakeClock(0);
  const at: number[] = [];
  let done = false;
  const result = retryRead(
    args,
    async (attempt) => {
      at.push(clock.now());
      if (attempt <= errors.length) throw errors[attempt - 1];
      return "answer";
    },
    { clock, random: () => 0, ...options },
  )
    .then(
      (value) => ({ value, error: undefined }),
      (error: unknown) => ({ value: undefined, error }),
    )
    .finally(() => {
      done = true;
    });
  for (let i = 0; i < 400 && !done; i++) await clock.advance(500);
  return { ...(await result), at };
}

describe("retryRead", () => {
  it("reads again after one answer of 504", async () => {
    expect(await run([failed(gateway)])).toEqual({ value: "answer", error: undefined, at: [0, 1_000] });
  });

  it("reads again after a time limit, no link and a cut answer, with a longer wait each time", async () => {
    const timeout = ReadFaultError.of("gh api passed its time limit", { code: null, stderr: "" });
    const { value, at } = await run([timeout, failed("error connecting to api.github.com"), failed("unexpected end of JSON input")]);
    expect(value).toBe("answer");
    expect(at).toEqual([0, 1_000, 3_000, 7_000]);
  });

  it("gives a 4xx answer to the caller at once, with no second try", async () => {
    for (const stderr of [missing, "gh: Validation Failed (HTTP 422)", "gh: API rate limit exceeded (HTTP 403)", "gh: too many requests (HTTP 429)"]) {
      const error = failed(stderr);
      expect(await run([error])).toEqual({ value: undefined, error, at: [0] });
    }
  });

  it("gives an error that is not of GitHub to the caller at once", async () => {
    for (const error of [new TypeError("a fault of the caller"), "text", failed("spawn gh ENOENT"), ReadFaultError.of("x", { code: null, stderr: "spawn gh ENOENT" })]) {
      expect(await run([error])).toEqual({ value: undefined, error, at: [0] });
    }
  });

  it("gives the last error after the last try", async () => {
    const errors = Array.from({ length: 9 }, (_, i) => failed(`${gateway} ${i}`));
    const { error, at } = await run(errors);
    expect(error).toBe(errors[RETRY_DEFAULTS.tries - 1]);
    expect(at).toHaveLength(RETRY_DEFAULTS.tries);
  });

  it("gives a write one try, because GitHub can have done it before the 504", async () => {
    const error = failed(gateway);
    expect(await run([error], WRITE)).toEqual({ value: undefined, error, at: [0] });
    expect((await run([error], WRITE, { repeatable: true })).value).toBe("answer");
    expect((await run([error], READ, { repeatable: false })).error).toBe(error);
  });

  it("makes one try for a policy with no tries", async () => {
    expect((await run([], READ, { policy: { ...RETRY_DEFAULTS, tries: 0 } })).at).toEqual([0]);
  });

  it("throws the reason of the signal when it stops a wait", async () => {
    const stop = new AbortController();
    let tries = 0;
    const result = retryRead(READ, async () => { tries++; throw failed(gateway); }, { clock: fakeClock(0), signal: stop.signal });
    const seen = expect(result).rejects.toThrow("the caller stopped");
    await new Promise((resolve) => setImmediate(resolve));
    stop.abort(new Error("the caller stopped"));
    await seen;
    expect(tries).toBe(1);
  });

  it("makes one try more than the faults that can pass, up to the most tries, for each list of answers", async () => {
    const fault = fc.record({ status: fc.integer({ min: 400, max: 599 }) });
    for (const seed of SEEDS) {
      await fc.assert(
        fc.asyncProperty(fc.array(fault, { maxLength: 6 }), fc.integer({ min: 1, max: 6 }), async (faults, tries) => {
          const { at, value } = await run(faults.map(({ status }) => failed(`gh: an answer (HTTP ${status})`)), READ, { policy: { tries, backoff: { base: 100, factor: 1 } } });
          const refused = faults.findIndex(({ status }) => status < 500);
          const good = refused === -1 ? faults.length + 1 : refused + 1;
          expect(at).toHaveLength(Math.min(good, tries));
          expect(value).toBe(refused === -1 && faults.length < tries ? "answer" : undefined);
        }),
        { seed, numRuns: 200 },
      );
    }
  });
});

describe("the fault of an error", () => {
  it("is the fault of a ReadFaultError or of an error with an exit code and an error text", () => {
    expect(faultOfError(failed(gateway))).toMatchObject({ kind: "server-error", away: true });
    expect(faultOfError(ReadFaultError.of("x", { code: 1, stderr: missing }))).toMatchObject({ kind: "client-error", away: false });
    expect(faultOfError(failed("", 0))).toBeNull();
    for (const error of [new Error("x"), null, "text", { exitCode: 1 }, { stderr: "HTTP 504" }]) expect(faultOfError(error)).toBeNull();
  });

  it("can pass only for a fault of GitHub or of the link", () => {
    expect(canPass({ kind: "timeout", text: "" })).toBe(true);
    expect(canPass({ kind: "timeout", text: "", away: false })).toBe(false);
    for (const kind of ["rate-limit", "client-error", "failed"] as const) expect(canPass({ kind, text: "", away: true })).toBe(false);
  });
});

describe("isReadCall", () => {
  it("is true for a call that only reads", () => {
    for (const args of [
      READ,
      ["api", "--method", "get", "repos/o/r", "-f", "per_page=100"],
      ["api", "graphql", "-f", "query=query { viewer { login } }"],
      ["api", "-XGET", "repos/o/r", "-fper_page=100"],
      ["api", "-i", "repos/o/r"],
      ["pr", "view", "7", "--json", "state"],
      ["run", "list"],
      ["search", "prs", "words"],
    ]) expect(isReadCall(args), args.join(" ")).toBe(true);
  });

  it("is false for a write, and for a call that it does not know", () => {
    for (const args of [
      WRITE,
      ["api", "repos/o/r/issues", "-f", "title=x"],
      ["api", "-XPOST", "repos/o/r/issues"],
      ["api", "-iXPOST", "repos/o/r/issues"],
      ["api", "--method=DELETE", "repos/o/r/issues/1"],
      ["api", "repos/o/r/issues", "--field=title=x"],
      ["api", "repos/o/r/issues", "--input=body.json"],
      ["api", "graphql", "-f", "query=mutation { x }"],
      ["api", "graphql", "-f", "query=fragment F on X { id } mutation { x }"],
      ["api", "graphql", "-F", "query=@file"],
      ["api", "graphql", "--input", "body.json"],
      ["api", "graphql", "-f", "query=query { a }", "-f", "query=mutation { x }"],
      ["api"],
      ["pr", "create", "--title", "view"],
      ["run", "rerun", "7"],
      [],
    ]) expect(isReadCall(args), args.join(" ")).toBe(false);
  });
});

describe("the telemetry of a read", () => {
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
  afterAll(async () => {
    await capture.shutdown();
  });

  // One read of the points gives the points of all the metrics since the last read
  const points = async () => (await capture.metricPoints()).map((point) => [point.name, point.attributes]);

  it("is one span with the count of the tries, one point for each kind of try, and one record for each new try", async () => {
    const parent = await trace.getTracer("test").startActiveSpan("step", async (span) => {
      await run([failed(gateway), failed(gateway)]);
      span.end();
      return span.spanContext().spanId;
    });
    const span = (await capture.spans()).find((each) => each.name === NAME);
    expect([span?.kind, span?.parentSpanContext?.spanId, span?.status.code]).toEqual([SpanKind.INTERNAL, parent, SpanStatusCode.UNSET]);
    expect(span?.attributes).toMatchObject({ "gh.tries": 3, "url.template": "/repos/{owner}/{repo}/pulls/{number}" });
    expect(await points()).toEqual([
      ["gh.read.tries", { "gh.call": NAME, "gh.outcome": "retried", "error.type": "server-error" }],
      ["gh.read.tries", { "gh.call": NAME, "gh.outcome": "ok" }],
      ["gh.read.duration", { "gh.call": NAME, "gh.outcome": "ok" }],
    ]);
    const records = await capture.logRecords();
    expect(records.map((record) => [record.severityNumber, record.body, record.attributes["gh.tries"], record.spanContext?.spanId, record.instrumentationScope.name])).toEqual([
      [SeverityNumber.WARN, `${NAME} failed (server-error) in try 1 of 4, so it starts again`, 1, span?.spanContext().spanId, RETRY_SCOPE],
      [SeverityNumber.WARN, `${NAME} failed (server-error) in try 2 of 4, so it starts again`, 2, span?.spanContext().spanId, RETRY_SCOPE],
    ]);
  });

  it("has the kind of the last fault on the span, and no text of the program", async () => {
    await run([failed(missing)]);
    await run([new Error("a secret word")]);
    const spans = await capture.spans();
    expect(spans.map((span) => [span.status, span.attributes["error.type"], span.attributes["gh.tries"]])).toEqual([
      [{ code: SpanStatusCode.ERROR, message: "client-error" }, "client-error", 1],
      [{ code: SpanStatusCode.ERROR, message: "other" }, "other", 1],
    ]);
    expect(await capture.logRecords()).toEqual([]);
    expect(JSON.stringify([spans.map((span) => [span.attributes, span.events]), await points()])).not.toMatch(/Not Found|secret word/);
  });
});

describe("the fault of an error of the procedures", () => {
  it("is a time limit when the time limit stopped gh, although its exit code is 1", () => {
    for (const stderr of ["", "half of a warning", "HTTP 404"]) {
      const fault = faultOfError(new GhError("gh failed", 1, stderr, { timedOut: true, timeLimitMs: 20 }));
      expect(fault).toEqual({ kind: "timeout", text: "the time limit of 20 ms stopped gh", away: true });
    }
    expect(faultOfError(new GhError("gh failed", 1, "HTTP 404", {}))?.kind).toBe("client-error");
  });
});

describe("the count of the tries", () => {
  it.each([Number.NaN, -1, 1.5, Number.POSITIVE_INFINITY])("refuses %s, and starts no read", async (tries) => {
    let reads = 0;
    const read = async () => (reads += 1);
    await expect(retryRead(["api", "repos/o/r"], read, { policy: { ...RETRY_DEFAULTS, tries } })).rejects.toThrow(RangeError);
    expect(reads).toBe(0);
  });
});

describe("gh.api with tries", () => {
  function fake(results: readonly FakeShellResult[]) {
    const shell = fakeShell((_input, index) => results[index] ?? {});
    const registry = createRegistry(shell.module, ghModule);
    const path = ["gh", "api"];
    return { calls: shell.calls, api: async (input: unknown) => outputValue(await invokePath(path, input, { registry }), path) };
  }
  const bad: FakeShellResult = { exitCode: 1, stderr: gateway };
  const good: FakeShellResult = { stdout: '{"number":7}' };

  it("reads again after a 504, and one time with no tries", async () => {
    const f = fake([bad, good]);
    expect(await f.api({ endpoint: "repos/o/r/pulls/7", tries: 2 })).toEqual({ data: { number: 7 } });
    expect(f.calls).toHaveLength(2);
    const one = fake([bad, good]);
    await expect(one.api({ endpoint: "repos/o/r/pulls/7" })).rejects.toThrow("HTTP 504");
    expect(one.calls).toHaveLength(1);
  });

  it("reads again after its time limit, with and without an error text of gh", async () => {
    for (const stderr of ["", "half of a warning"]) {
      const f = fake([{ timedOut: true, timeLimitMs: 20, signal: "SIGTERM", stderr }, good]);
      expect(await f.api({ endpoint: "repos/o/r/pulls/7", tries: 2, timeoutMs: 20 })).toEqual({ data: { number: 7 } });
    }
    const other = fake([{ exitCode: 1 }, good]);
    await expect(other.api({ endpoint: "repos/o/r/pulls/7", tries: 2, timeoutMs: 60_000 })).rejects.toThrow(/exit 1/);
    expect(other.calls).toHaveLength(1);
  });

  it("sends a write one time", async () => {
    for (const input of [{ method: "POST", fields: { title: "x" } }, { method: "POST", body: { title: "x" } }, { method: "DELETE" }]) {
      const f = fake([bad, good]);
      await expect(f.api({ endpoint: "repos/o/r/issues", tries: 3, ...input })).rejects.toThrow("HTTP 504");
      expect(f.calls).toHaveLength(1);
    }
  });
});
