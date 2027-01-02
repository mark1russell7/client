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
import { ghApiArgs, ghApiMethod } from "./api-words.js";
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
    // The value of -R is the name of a repository, not a word of the command.
    for (const repo of [["-R", "o/r"], ["--repo", "o/r"], ["-Ro/r"], ["--repo=o/r"]]) expect(describeGh(["pr", ...repo, "list"]).name).toBe("gh pr list");
    expect(describeGh(["status", "--exclude", "o/r"]).name).toBe("gh status");
  });

  it("takes the first free word as the path, and reads the glued flags", () => {
    expect(describeGh(["api", "repos/o/r/pulls", "repos/o/r/issues"]).name).toBe("GET /repos/{owner}/{repo}/pulls");
    expect(describeGh(["api", "-XDELETE", "repos/o/r"]).name).toBe("DELETE /repos/{owner}/{repo}");
    expect(describeGh(["api", "--method=put", "repos/o/r"]).name).toBe("PUT /repos/{owner}/{repo}");
    expect(describeGh(["api", "-fbody=x", "repos/o/r/issues"]).name).toBe("POST /repos/{owner}/{repo}/issues");
    expect(describeGh(["api", "-p", "nebula", "repos/o/r"]).name).toBe("GET /repos/{owner}/{repo}");
    expect(describeGh(["api", "--method", "", "user"]).name).toBe("GET /user");
  });

  it("reads each list of words as ghApiArgs does", () => {
    const word = fc.constantFrom("repos/o/r", "user", "-X", "-XPOST", "--method", "--method=PATCH", "delete", "-f", "-fa=b", "a=b", "-F", "--input", "-", "--input=x", "--jq", ".a", "--", "-i", "--paginate", "-H", "--cache", "1h");
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(fc.array(word, { maxLength: 8 }), (words) => {
          const call = ghApiArgs(["api", ...words]);
          const method = ghApiMethod({ ...call, method: call.method || undefined });
          expect(describeGh(["api", ...words]).name).toBe(`${method} ${urlTemplate(call.endpoint ?? "")}`);
        }),
        { seed, numRuns: 300 },
      );
    }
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

  it.each([
    ["repos/o/r/branches/fix-one/protection", "/repos/{owner}/{repo}/branches/{branch}/protection"],
    ["repos/o/r/contents/src/a.ts?ref=x", "/repos/{owner}/{repo}/contents/{path}"],
    ["repos/o/r/contents", "/repos/{owner}/{repo}/contents"],
    ["repos/o/r/git/ref/heads/feat/x", "/repos/{owner}/{repo}/git/ref/{ref}"],
    ["repos/o/r/git/matching-refs/tags/v1", "/repos/{owner}/{repo}/git/matching-refs/{ref}"],
    ["repos/o/r/releases/tags/v1.2.3", "/repos/{owner}/{repo}/releases/tags/{tag}"],
    ["repos/o/r/releases/latest", "/repos/{owner}/{repo}/releases/latest"],
    ["repos/o/r/actions/workflows/ci.yml/runs", "/repos/{owner}/{repo}/actions/workflows/{workflow_id}/runs"],
    ["repos/o/r/actions/secrets/public-key", "/repos/{owner}/{repo}/actions/secrets/public-key"],
    ["repos/o/r/actions/secrets/NPM_TOKEN", "/repos/{owner}/{repo}/actions/secrets/{secret_name}"],
    ["repos/o/r/issues/7/labels/good%20first", "/repos/{owner}/{repo}/issues/{number}/labels/{name}"],
    ["repos/o/r/commits/main/check-runs", "/repos/{owner}/{repo}/commits/{ref}/check-runs"],
    ["repos/o/r/compare/feat/x...main", "/repos/{owner}/{repo}/compare/{basehead}"],
    ["repos/o/branches/pulls", "/repos/{owner}/{repo}/pulls"],
    ["orgs/lab/teams/core/members", "/orgs/{org}/teams/{team_slug}/members"],
    ["organizations/lab/settings/billing/budgets", "/organizations/{org}/settings/billing/budgets"],
    ["users/octo/repos", "/users/{username}/repos"],
    ["https://api.github.com/repos/o/r/pulls", "/repos/{owner}/{repo}/pulls"],
    ["https://git.example.org/api/v3/repos/o/r/pulls", "/repos/{owner}/{repo}/pulls"],
    ["repos/o/r/something/new-route-name", "/repos/{owner}/{repo}/{name}/{name}"],
  ])("gives the template of %s", (path, template) => {
    expect(urlTemplate(path)).toBe(template);
  });

  it("puts no free word into a template, at any place of a path", () => {
    const free = fc.stringMatching(/^zz[a-z]{1,8}$/);
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(fc.array(fc.oneof(free, fc.constantFrom("repos", "branches", "contents", "git", "ref", "labels", "pulls", "teams", "7", "constructor", "__proto__")), { maxLength: 7 }), (words) => {
          expect(urlTemplate(words.join("/"))).not.toMatch(/zz|constructor|__proto__/);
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

  it("writes one WARN record for a call that throws, also when it throws no value", async () => {
    await expect(tracedCall(read, () => Promise.reject(new TypeError("no program")))).rejects.toThrow("no program");
    await expect(tracedCall(read, () => Promise.reject(undefined))).rejects.toBeUndefined();
    const [first, second] = await capture.spans();
    expect([first, second].map((span) => span?.attributes["example.outcome"])).toEqual(["error", "error"]);
    expect((await capture.logRecords()).map((record) => [record.body, record.attributes["error.type"], record.spanContext?.spanId])).toEqual([
      ["the example gate: GET /repos/{owner}/{repo}/pulls/{number} failed (TypeError)", "TypeError", first?.spanContext().spanId],
      ["the example gate: GET /repos/{owner}/{repo}/pulls/{number} failed (Error)", "Error", second?.spanContext().spanId],
    ]);
  });

  it("gives the result of the call also when the writer of the caller throws, and ends the span one time", async () => {
    const own = outsideCalls({ ...NAMES, warn: () => { throw new Error("the writer is broken"); } });
    expect(await own.tracedCall(read, async () => answer(4))).toEqual(answer(4));
    expect(own.tracedCallSync(read, () => answer(4))).toEqual(answer(4));
    await expect(own.tracedCall(read, () => Promise.reject(new Error("the call is broken")))).rejects.toThrow("the call is broken");
    const spans = await capture.spans();
    expect(spans.map((span) => span.events.at(-1)?.attributes?.["exception.message"])).toEqual(["the writer is broken", "the writer is broken", "the writer is broken"]);
    expect(spans.map((span) => span.attributes["error.type"])).toEqual(["exit_4", "exit_4", "Error"]);
    expect((await capture.metricPoints()).filter((point) => point.name === "example.call.duration")).toHaveLength(1);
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
