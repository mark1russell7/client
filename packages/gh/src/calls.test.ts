/**
 * The spans of the outside calls of a step (`calls.ts`): the name of each call, its span, its record and its metric, and the
 * properties of the template of a path of the API.
 */

import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import { checkRelations, invariant } from "@mark1russell7/rigor-testkit/metamorphic";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import fc from "fast-check";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { describeGh, errorTypeOf, GITHUB_API_HOST, outsideCalls, urlTemplate, type CallResult, type OutsideCallNames } from "./calls.js";

const SEEDS = seedsFrom(process.env["SEED"], [seedOf("gh calls") | 0]);
const HEAD = "a".repeat(40);

const NAMES: OutsideCallNames = { service: "example", label: "the example gate", metric: "example.call.duration", description: "The time of each call.", call: "example.call", outcome: "example.outcome", exitCode: "example.exit_code" };

describe("the description of a call of gh", () => {
  it("names each API call with its method and its template, and another command with its name", () => {
    expect(describeGh(["api", `repos/o/r/commits/${HEAD}/statuses?per_page=100`, "--jq", ".[].state"]).name).toBe("GET /repos/{owner}/{repo}/commits/{sha}/statuses");
    expect(describeGh(["api", "--paginate", "/repos/o/r/pulls/12/files"]).name).toBe("GET /repos/{owner}/{repo}/pulls/{number}/files");
    expect(describeGh(["api", `repos/o/r/compare/${HEAD}...${HEAD}`]).name).toBe("GET /repos/{owner}/{repo}/compare/{basehead}");
    expect(describeGh(["api", "--method", "patch", "repos/o/r"]).name).toBe("PATCH /repos/{owner}/{repo}");
    expect(describeGh(["api", "graphql", "-f", "query=x"])).toEqual({
      name: "POST /graphql",
      attributes: { "process.executable.name": "gh", "http.request.method": "POST", "url.template": "/graphql", "server.address": GITHUB_API_HOST },
      okCodes: [0],
    });
    expect(describeGh(["pr", "list", "-R", "o/r"])).toEqual({ name: "gh pr list", attributes: { "process.executable.name": "gh" }, okCodes: [0] });
    expect(describeGh(["--version"]).name).toBe("gh");
  });

  it("reads the HTTP status of a failed call", () => {
    expect(errorTypeOf({ code: 1, stderr: "gh: Bad Gateway (HTTP 502)" })).toEqual({ type: "502", status: 502 });
    expect(errorTypeOf({ code: null, stderr: "" })).toEqual({ type: "no_exit" });
    expect(errorTypeOf({ code: 4, stderr: "x" })).toEqual({ type: "exit_4" });
  });
});

describe("the properties of the template of a path", () => {
  const sha = fc.stringMatching(/^[0-9a-f]{40}$/);
  const owner = fc.stringMatching(/^[a-z][a-z0-9-]{0,8}$/);

  // (a) A path with another commit, number, owner or repository has the same template: the name of a span has low cardinality.
  const sameTemplate = invariant<{ readonly path: string }, string, string>("the commit and the number", {
    param: () => fc.tuple(sha, fc.nat({ max: 99999 }), owner, owner).map(([commit, n, o, r]) => `repos/${o}/${r}/commits/${commit}/statuses?per_page=${n}`),
    change: (_input, path) => ({ path }),
  });

  it("gives one template for each shape of a path", () => {
    for (const seed of SEEDS) checkRelations(({ path }: { readonly path: string }) => urlTemplate(path), [sameTemplate], fc.constant({ path: `repos/o/r/commits/${HEAD}/statuses` }), { numRuns: 300, parameters: { seed } });
  });

  it("has no commit, no number and no query in any template", () => {
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(owner, owner, sha, sha, fc.nat(), (o, r, a, b, n) => {
          for (const path of [`repos/${o}/${r}/commits/${a}/statuses?per_page=100`, `repos/${o}/${r}/pulls/${n}/files`, `repos/${o}/${r}/compare/${a}...${b}`]) {
            const template = urlTemplate(path);
            expect(template).not.toMatch(/[0-9a-f]{40}/);
            expect(template).not.toMatch(/\/\d+(\/|$)/);
            expect(template).not.toContain("?");
            expect(template.startsWith("/repos/{owner}/{repo}/")).toBe(true);
          }
        }),
        { seed, numRuns: 300 },
      );
    }
  });

  it("gives a span name of the form `{method} {template}` for each method", () => {
    fc.assert(
      fc.property(fc.constantFrom("GET", "POST", "PATCH", "DELETE"), owner, owner, (method, o, r) => {
        const name = describeGh(["api", "-X", method, `repos/${o}/${r}/statuses/${HEAD}`]).name;
        expect(name).toBe(`${method} /repos/{owner}/{repo}/statuses/{sha}`);
      }),
      { seed: SEEDS[0] ?? 0, numRuns: 100 },
    );
  });
});

describe("the telemetry of a call", () => {
  const capture = captureTelemetry();
  const contexts = new AsyncLocalStorageContextManager();
  let unregister = (): void => {};
  beforeEach(() => {
    unregister = capture.register();
    context.setGlobalContextManager(contexts.enable());
  });
  afterEach(async () => {
    context.disable();
    unregister();
    await capture.reset();
  });
  afterAll(async () => {
    await capture.shutdown();
  });

  const { tracedCall, tracedCallSync } = outsideCalls(NAMES);
  const read = describeGh(["api", "repos/o/r/pulls/7"]);
  const answer = (code: number | null, stderr = ""): CallResult => ({ code, stderr });

  it("is one client span below the active span, with the template and the outcome, and a point of the histogram", async () => {
    const parent = await trace.getTracer("test").startActiveSpan("step", async (span) => {
      expect(await tracedCall(read, async () => answer(0))).toEqual({ code: 0, stderr: "" });
      expect(tracedCallSync({ name: "tool fits", attributes: {}, okCodes: [0, 1] }, () => answer(1)).code).toBe(1);
      span.end();
      return span.spanContext().spanId;
    });
    const calls = (await capture.spans()).filter((span) => span.name !== "step");
    expect(calls.map((span) => [span.name, span.kind, span.parentSpanContext?.spanId, span.status.code])).toEqual([
      ["GET /repos/{owner}/{repo}/pulls/{number}", SpanKind.CLIENT, parent, SpanStatusCode.UNSET],
      ["tool fits", SpanKind.CLIENT, parent, SpanStatusCode.UNSET],
    ]);
    expect(calls[0]?.attributes).toEqual({ ...read.attributes, "example.exit_code": 0, "example.outcome": "ok" });
    const points = (await capture.metricPoints()).filter((point) => point.name === "example.call.duration");
    expect(points.map((point) => point.attributes)).toEqual([
      { "example.call": "GET /repos/{owner}/{repo}/pulls/{number}", "example.outcome": "ok" },
      { "example.call": "tool fits", "example.outcome": "ok" },
    ]);
    expect(await capture.logRecords()).toEqual([]);
  });

  it("has the cause of a failed call on the span and in one WARN record with the trace of the span", async () => {
    await tracedCall(read, async () => answer(1, "gh: Bad Gateway (HTTP 502)"));
    tracedCallSync(read, () => answer(null));
    const [bad, none] = await capture.spans();
    expect(bad?.attributes).toMatchObject({ "error.type": "502", "http.response.status_code": 502, "example.outcome": "error" });
    expect(bad?.status).toEqual({ code: SpanStatusCode.ERROR, message: "502" });
    expect(none?.attributes).toMatchObject({ "error.type": "no_exit" });
    expect(none?.attributes).not.toHaveProperty("example.exit_code");
    const records = await capture.logRecords();
    expect(records.map((record) => [record.severityNumber, record.body, record.spanContext?.spanId])).toEqual([
      [SeverityNumber.WARN, "the example gate: GET /repos/{owner}/{repo}/pulls/{number} failed (502)", bad?.spanContext().spanId],
      [SeverityNumber.WARN, "the example gate: GET /repos/{owner}/{repo}/pulls/{number} failed (no_exit)", none?.spanContext().spanId],
    ]);
  });

  it("gives an error of the program to the caller, with the class of the error on the span", async () => {
    const stop = new TypeError("no program");
    await expect(tracedCall(read, () => Promise.reject(stop))).rejects.toBe(stop);
    expect(() => tracedCallSync(read, () => { throw stop; })).toThrow(stop);
    await expect(tracedCall(read, () => Promise.reject("text"))).rejects.toBe("text");
    const spans = await capture.spans();
    expect(spans.map((span) => span.attributes["error.type"])).toEqual(["TypeError", "TypeError", "Error"]);
    expect(spans.map((span) => span.status.message)).toEqual(["no program", "no program", "text"]);
  });

  it("gives the record of a failed call to the writer of the caller, in place of the default", async () => {
    const seen: [string, Attributes][] = [];
    const own = outsideCalls({ ...NAMES, warn: (text, attributes) => seen.push([text, attributes]) });
    await own.tracedCall(read, async () => answer(4));
    expect(seen).toEqual([["the example gate: GET /repos/{owner}/{repo}/pulls/{number} failed (exit_4)", { ...read.attributes, "error.type": "exit_4" }]]);
    expect(await capture.logRecords()).toEqual([]);
  });

  it("takes the words of the caller for a failed call: its type, more attributes and the message of the status", async () => {
    const seen: string[] = [];
    const own = outsideCalls({
      ...NAMES,
      judge: (call, result) => {
        seen.push(`${call.name} ${result.code}`);
        return result.stderr.includes("HTTP 502") ? { type: "unavailable", attributes: { "example.expected": "away" }, message: "GitHub is away" } : undefined;
      },
    });
    await own.tracedCall(read, async () => answer(1, "gh: Bad Gateway (HTTP 502)"));
    own.tracedCallSync(read, () => answer(4));
    own.tracedCallSync(read, () => answer(0));
    const [away, plain, good] = await capture.spans();
    // The status of the answer stays, next to the type of the caller.
    expect(away?.attributes).toMatchObject({ "error.type": "unavailable", "http.response.status_code": 502, "example.expected": "away", "example.outcome": "error" });
    expect(away?.status).toEqual({ code: SpanStatusCode.ERROR, message: "GitHub is away" });
    expect(plain?.attributes).toMatchObject({ "error.type": "exit_4" });
    expect(plain?.status).toEqual({ code: SpanStatusCode.ERROR, message: "exit_4" });
    expect(good?.attributes).toEqual({ ...read.attributes, "example.exit_code": 0, "example.outcome": "ok" });
    // The record has the type and the attributes of the span. A good call has no judge.
    expect((await capture.logRecords()).map((record) => [record.body, record.attributes["error.type"], record.attributes["example.expected"]])).toEqual([
      ["the example gate: GET /repos/{owner}/{repo}/pulls/{number} failed (unavailable)", "unavailable", "away"],
      ["the example gate: GET /repos/{owner}/{repo}/pulls/{number} failed (exit_4)", "exit_4", undefined],
    ]);
    expect(seen).toEqual([`${read.name} 1`, `${read.name} 4`]);
  });

  it("asks the judge for a call with no exit, and keeps the result when the judge throws", async () => {
    const own = outsideCalls({
      ...NAMES,
      judge: (_call, result) => {
        if (result.code !== null) throw new TypeError("no match");
        return { type: "timeout" };
      },
    });
    const refused = answer(1, "gh: Not Found (HTTP 404)");
    expect(await own.tracedCall(read, async () => refused)).toBe(refused);
    expect(own.tracedCallSync(read, () => refused)).toBe(refused);
    own.tracedCallSync(read, () => answer(null));
    const spans = await capture.spans();
    expect(spans.map((span) => span.attributes["error.type"])).toEqual(["404", "404", "timeout"]);
    expect(spans.map((span) => span.events.map((event) => event.attributes?.["exception.type"]))).toEqual([["TypeError"], ["TypeError"], []]);
    expect((await capture.logRecords()).map((record) => record.attributes["error.type"])).toEqual(["404", "404", "timeout"]);
  });

  it("uses the meter provider of the moment of the call", async () => {
    await tracedCall(read, async () => answer(0));
    metrics.disable();
    const second = captureTelemetry();
    const stop = second.register();
    try {
      await tracedCall(read, async () => answer(0));
      expect((await second.metricPoints()).map((point) => point.name)).toEqual(["example.call.duration"]);
    } finally {
      stop();
      await second.shutdown();
    }
  });
});
