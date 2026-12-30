/**
 * The advisories of OSV: the request and the reader of one batch, the read of all batches and pages, and the procedure `npm.advisories`.
 * A scripted server gives the answers. Their form comes from the documentation of the API, and the ids are examples. No test reaches OSV.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { startScriptedServer, type ScriptedReply, type ScriptedServer } from "@mark1russell7/rigor-testkit/http";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createProcedure, createRegistry, defineModule, invokePath, LocalTransport, outputValue, tracingInterceptor, type ProcedureRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { npmModule } from "./module.js";
import { OSV_API, OSV_BATCH_LIMIT, OSV_PAGE_LIMIT, osvBatch, osvBatchRequest, readOsvAdvisories, type OsvFetch, type OsvQuery } from "./osv.js";
import type { NpmAdvisoriesOutput } from "./types.js";

const HIT = { vulns: [{ id: "GHSA-vh95-rmgr-6w4m", modified: "2026-01-02T03:04:05Z" }, { id: "GHSA-xvch-5gv4-984h", modified: "2026-01-02T03:04:05Z" }] };
const NO_HIT = {};
const first = (...names: string[]): OsvQuery[] => names.map((name) => ({ package: name, page: null }));

const reply = (status: number, body: unknown): ScriptedReply => ({ status, fields: { "content-type": "application/json" }, body: JSON.stringify(body) });
const results = (...rows: unknown[]): ScriptedReply => reply(200, { results: rows });

let server: ScriptedServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

/** This function starts a server that gives the replies to the batch queries, in their order. */
async function serve(...replies: ScriptedReply[]): Promise<ScriptedServer> {
  server = await startScriptedServer({ routes: [{ method: "POST", path: "/v1/querybatch", replies }] });
  return server;
}

const bodies = (): unknown[] => server!.requests.map((request) => JSON.parse(request.body) as unknown);
const query = (name: string, page?: string): object => ({ package: { ecosystem: "npm", name }, ...(page === undefined ? {} : { page_token: page }) });

describe("osvBatchRequest", () => {
  it("makes one POST with a query for each package, and a page token only for a next page", () => {
    const request = osvBatchRequest([...first("minimist"), { package: "@scope/name", page: "token-2" }]);
    expect(request).toMatchObject({ method: "POST", url: `${OSV_API}/v1/querybatch`, headers: { accept: "application/json", "content-type": "application/json" } });
    expect(JSON.parse(request.body)).toEqual({ queries: [query("minimist"), query("@scope/name", "token-2")] });
    expect(osvBatchRequest([], "http://127.0.0.1:1").url).toBe("http://127.0.0.1:1/v1/querybatch");
  });
});

describe("osvBatch", () => {
  it("gives the ids of a hit one time each, and an empty list for no hit", () => {
    const answer = { results: [{ vulns: [...HIT.vulns, HIT.vulns[0]] }, NO_HIT] };
    expect(osvBatch(answer, first("minimist", "zod"))).toEqual({
      rows: [{ package: "minimist", ids: ["GHSA-vh95-rmgr-6w4m", "GHSA-xvch-5gv4-984h"] }, { package: "zod", ids: [] }],
      next: [],
      bad: 0,
    });
  });

  it("gives the query of the next page of each package that has one", () => {
    const answer = { results: [{ ...HIT, next_page_token: "token-2" }, { ...NO_HIT, next_page_token: "" }, { next_page_token: "token-3" }] };
    expect(osvBatch(answer, first("a", "b", "c"))?.next).toEqual([{ package: "a", page: "token-2" }, { package: "c", page: "token-3" }]);
  });

  it.each([
    ["an error body", { code: 3, message: "Invalid query" }],
    ["too few results", { results: [NO_HIT] }],
    ["too many results", { results: [NO_HIT, NO_HIT, NO_HIT] }],
    ["results that are no list", { results: {} }],
    ["no object", null],
    ["a text", "results"],
  ])("gives null for %s", (_name, answer) => {
    expect(osvBatch(answer, first("a", "b"))).toBeNull();
  });

  it.each([
    ["a page token that is no text", { ...HIT, next_page_token: 7 }],
    ["a null for the page token", { ...HIT, next_page_token: null }],
    ["a null for the list", { vulns: null }],
  ])("counts %s as not readable", (_name, result) => {
    expect(osvBatch({ results: [result] }, first("a"))).toMatchObject({ next: [], bad: 1 });
  });

  it("counts a result and an id that are not readable, and keeps the other ids", () => {
    const answer = { results: [null, { vulns: "none" }, { vulns: [{ id: "MAL-2026-1" }, { id: "GHSA-1](https://evil.example)" }, { id: 7 }, "GHSA-2", {}] }] };
    expect(osvBatch(answer, first("a", "b", "c"))).toEqual({ rows: [{ package: "c", ids: ["MAL-2026-1"] }], next: [], bad: 6 });
  });
});

describe("readOsvAdvisories, against a scripted server", () => {
  const read = (packages: string[]) => readOsvAdvisories(fetch, packages, server!.url);

  it("gives the ids of a hit and an empty list for no hit, in the order of the packages", async () => {
    await serve(results(NO_HIT, HIT));
    expect(await read(["zod", "minimist"])).toEqual([{ package: "zod", ids: [] }, { package: "minimist", ids: ["GHSA-vh95-rmgr-6w4m", "GHSA-xvch-5gv4-984h"] }]);
    expect(server!.requests[0]!.fields["content-type"]).toBe("application/json");
    expect(bodies()).toEqual([{ queries: [query("zod"), query("minimist")] }]);
  });

  it("reads the second page of only the packages that have one, and joins the ids", async () => {
    await serve(results(HIT, { vulns: [{ id: "GHSA-aaaa" }], next_page_token: "token-2" }), results({ vulns: [{ id: "MAL-2026-1" }, { id: "GHSA-aaaa" }] }));
    expect(await read(["minimist", "big"])).toEqual([{ package: "minimist", ids: ["GHSA-vh95-rmgr-6w4m", "GHSA-xvch-5gv4-984h"] }, { package: "big", ids: ["GHSA-aaaa", "MAL-2026-1"] }]);
    expect(bodies()).toEqual([{ queries: [query("minimist"), query("big")] }, { queries: [query("big", "token-2")] }]);
  });

  it("refuses a name that cannot exist, and sends nothing", async () => {
    await serve(results(NO_HIT, NO_HIT));
    await expect(read(["zod", "zod@4.0.0"])).rejects.toThrow("package");
    expect(server!.requests).toHaveLength(0);
  });

  it("stops at the page limit", async () => {
    await serve(results({ next_page_token: "again" }));
    await expect(read(["a"])).rejects.toMatchObject({ name: "OsvError", code: "OSV_PAGES" });
    expect(server!.requests).toHaveLength(OSV_PAGE_LIMIT);
  });

  it.each([400, 429, 503])("gives OSV_STATUS for the status %i, and sends the request one time", async (status) => {
    await serve(reply(status, { code: 3, message: "Error in query of secret-name" }));
    const error = (await read(["secret-name"]).catch((caught: unknown) => caught)) as Error;
    expect(error).toMatchObject({ name: "OsvError", code: "OSV_STATUS", message: `OSV answered HTTP ${status} for a batch of 1 packages` });
    expect(server!.requests).toHaveLength(1);
  });

  it.each<[string, ScriptedReply]>([
    ["a cut body", { body: '{"results":[{"vulns":[{"id":"GHSA-' }],
    ["too few results", results()],
    ["a page token that is not readable", results({ ...HIT, next_page_token: 7 })],
    ["an id that is not readable", results({ vulns: [{ id: "GHSA-aaaa" }, { id: "no id" }] })],
  ])("gives OSV_ANSWER for %s, and no rows", async (_name, broken) => {
    await serve(broken);
    await expect(read(["a"])).rejects.toMatchObject({ code: "OSV_ANSWER" });
  });

  it("gives an error for an error status of the second page, and not the rows of the first page", async () => {
    await serve(results({ ...HIT, next_page_token: "token-2" }), reply(503, {}));
    await expect(read(["minimist"])).rejects.toMatchObject({ code: "OSV_STATUS" });
  });
});

describe("readOsvAdvisories", () => {
  it("divides many packages into batches at the limit, and asks for each package one time", async () => {
    const sizes: number[] = [];
    const answer: OsvFetch = (_url, init) => {
      const { queries } = JSON.parse(init.body) as { queries: unknown[] };
      sizes.push(queries.length);
      return Promise.resolve({ status: 200, text: () => Promise.resolve(JSON.stringify({ results: queries.map(() => NO_HIT) })) });
    };
    const names = Array.from({ length: OSV_BATCH_LIMIT + 1 }, (_, index) => `package-${index}`);
    const rows = await readOsvAdvisories(answer, [...names, "package-0"]);
    expect(rows.map((row) => row.package)).toEqual(names);
    expect(sizes).toEqual([OSV_BATCH_LIMIT, 1]);
    expect(await readOsvAdvisories(answer, [])).toEqual([]);
    expect(sizes).toHaveLength(2);
  });
});

/** The registry of a host whose `http.request` sends the requests for OSV to the scripted server */
function registryOf(url: () => string, inputs: object[] = []): ProcedureRegistry {
  const request = createProcedure()
    .path(["http", "request"])
    .input(z.object({ url: z.string(), method: z.string(), headers: z.record(z.string(), z.string()), body: z.string() }).loose())
    .output(z.object({ status: z.number(), body: z.string() }))
    .meta({ description: "Send a request to the scripted server", effects: { reads: ["network"], writes: [] } })
    .handler(async (input) => {
      inputs.push(input);
      const { url: target, method, headers, body } = input;
      expect(target.startsWith(`${OSV_API}/`)).toBe(true);
      const response = await fetch(url() + target.slice(OSV_API.length), { method, headers, body });
      return { status: response.status, body: await response.text() };
    })
    .build();
  return createRegistry(defineModule("@procedures/http", [request]), npmModule);
}

describe("npm.advisories", () => {
  const call = async (input: unknown): Promise<NpmAdvisoriesOutput> => {
    const path = ["npm", "advisories"];
    return outputValue(await invokePath<NpmAdvisoriesOutput>(path, input, { registry: registryOf(() => server!.url) }), path);
  };

  it("gives the advisories of each package over all pages", async () => {
    await serve(results(NO_HIT, { ...HIT, next_page_token: "token-2" }), results({ vulns: [{ id: "MAL-2026-1" }] }));
    expect(await call({ packages: ["@scope/name", "minimist"] })).toEqual({
      advisories: [{ package: "@scope/name", ids: [] }, { package: "minimist", ids: ["GHSA-vh95-rmgr-6w4m", "GHSA-xvch-5gv4-984h", "MAL-2026-1"] }],
    });
    expect(server!.requests).toHaveLength(2);
  });

  it("gives the time limit to each request, and follows no redirect", async () => {
    await serve(results({ next_page_token: "token-2" }), results(NO_HIT));
    const inputs: object[] = [];
    await invokePath(["npm", "advisories"], { packages: ["zod"], timeout: 2000 }, { registry: registryOf(() => server!.url, inputs) });
    expect(inputs).toHaveLength(2);
    for (const input of inputs) expect(input).toMatchObject({ timeoutMs: 2000, redirect: "error" });
  });

  it("refuses an empty list and a name that cannot exist, and sends nothing", async () => {
    await serve(results(NO_HIT));
    await expect(call({ packages: [] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call({ packages: ["zod", "zod@4.0.0"] })).rejects.toThrow("package");
    expect(server!.requests).toHaveLength(0);
  });

  it("brings the module of http.request into the registry", () => {
    expect(createRegistry(npmModule).has(["http", "request"])).toBe(true);
  });
});

/** A name of the caller that no telemetry can hold */
const SECRET = "zq-private";

describe("the telemetry of npm.advisories", () => {
  let scripted: ScriptedServer;
  beforeAll(async () => {
    scripted = await startScriptedServer({ routes: [{ method: "POST", path: "/v1/querybatch", replies: [results({ ...HIT, next_page_token: "token-2" }), results(HIT), reply(400, { message: `Error in ${SECRET}` })] }] });
  });
  afterAll(() => scripted.close());

  const registry = registryOf(() => scripted.url);
  const input = { packages: [SECRET] };
  const capture = captureTelemetry();
  describeCallTelemetry(
    { describe, it, beforeAll, afterAll, expect },
    {
      name: "@procedures/npm (OSV)",
      registry,
      capture,
      registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
      cases: [
        { path: ["npm", "advisories"], input, secret: SECRET, output: (output) => expect(output).toMatchObject({ advisories: [{ ids: ["GHSA-vh95-rmgr-6w4m", "GHSA-xvch-5gv4-984h"] }] }) },
        { path: ["npm", "advisories"], input, error: "OSV_STATUS", secret: SECRET },
      ],
    },
  );

  it("gives a span to the request of each page in the trace of the call, on a host with the tracing interceptor", async () => {
    const pages = captureTelemetry();
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const unregister = pages.register();
    try {
      await serve(results({ next_page_token: "token-2" }), results(HIT));
      const transport = new LocalTransport({ registry: registryOf(() => server!.url), interceptors: [tracingInterceptor({ onSpan: () => undefined })] });
      await new Client({ transport }).call({ service: "npm", operation: "advisories" }, input);
      const spans = await pages.spans();
      const requests = spans.filter((span) => span.name === "http.request");
      expect(requests).toHaveLength(2);
      const ids = spans.filter((span) => span.name === "npm.advisories").map((span) => span.spanContext().spanId);
      for (const request of requests) expect(ids).toContain(request.parentSpanContext?.spanId);
      expect(JSON.stringify(spans.map(({ name, attributes, events, status }) => ({ name, attributes, events, status })))).not.toContain(SECRET);
    } finally {
      unregister();
      await pages.shutdown();
      context.disable();
    }
  });
});
