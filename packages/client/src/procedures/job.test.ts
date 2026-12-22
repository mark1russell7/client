/**
 * The resource model of a procedure (`metadata.job`), its typed call, and the interceptor of the leases. No test starts
 * a program: each handler gives the command that it would start.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { defineProcedure } from "./define.js";
import { outputSchema } from "./core/schemas.js";
import { invokePath, outputValue } from "./invoke.js";
import { JOB_ATTRIBUTES, JOB_KINDS, JOB_LEASE_METADATA_KEY, checkJobLease, headroomLease, jobCallOf, jobLeaseInterceptor, jobLeaseOf, jobModelOf, leasedCommand, type JobCall } from "./job.js";
import { ProcedureRegistry } from "./registry.js";
import type { AnyProcedure, JobModel, ProcedureContext } from "./types.js";
import { wireMetadata, withoutInternalKeys } from "../adapters/metadata.js";

const any = outputSchema<unknown>();
const INSTALL: JobModel = { kind: "install", inputs: ["packages", "dev", "frozen"], filter: "filter" };
const install = { path: ["pnpm", "install"], metadata: { job: INSTALL } };

/** The lease of the tests: the words name the procedure of the call. */
const lease = (call: JobCall): readonly string[] => ["lease", call.procedure, "--"];

/** A registry with an install, a test run that calls the install, and a list with no model. Each gives its lease. */
function setup(): ProcedureRegistry {
  const registry = new ProcedureRegistry();
  const add = (path: string[], job: JobModel | undefined, handler: (input: unknown, ctx: ProcedureContext) => unknown): void => {
    registry.register(defineProcedure({ path, input: any, output: any, metadata: { job }, handler: handler as never }) as AnyProcedure);
  };
  const own = (ctx: ProcedureContext): readonly string[] | null => jobLeaseOf(ctx.metadata) ?? null;
  add(["pnpm", "install"], INSTALL, (_input, ctx) => own(ctx));
  add(["pnpm", "list"], undefined, (_input, ctx) => own(ctx));
  add(["vitest", "run"], { kind: "test" }, async (_input, ctx) => ({
    own: own(ctx),
    install: await ctx.client.call<unknown, unknown>(["pnpm", "install"], {}),
    list: await ctx.client.call<unknown, unknown>(["pnpm", "list"], {}),
  }));
  return registry;
}

const call = async (path: string[], input: unknown, options: Parameters<typeof invokePath>[2]): Promise<unknown> => outputValue(await invokePath(path, input, options));

describe("the resource model and the typed call", () => {
  it("names the procedure, the kind, the sorted filter and the named inputs", () => {
    expect(jobCallOf(install, { packages: ["b", "a"], frozen: true, filter: ["web", "core"], cwd: "/srv/app" })).toEqual({
      procedure: "pnpm.install",
      kind: "install",
      filter: ["core", "web"],
      input: { packages: ["b", "a"], frozen: true },
    });
    expect(jobCallOf(install, { filter: "core" })?.filter).toEqual(["core"]);
  });

  it("gives one key for no input, false, an empty text and an empty list", () => {
    const bare = { procedure: "pnpm.install", kind: "install", input: {} };
    for (const input of [undefined, null, {}, { frozen: false }, { packages: [], dev: "", filter: [] }, { frozen: undefined }]) {
      expect(jobCallOf(install, input)).toEqual(bare);
    }
  });

  it("leaves out an input that is not plain, and an input that the model does not name", () => {
    expect(jobCallOf(install, { packages: { a: 1 }, frozen: Number.NaN, token: "secret" })?.input).toEqual({});
    expect(JSON.stringify(jobCallOf(install, { token: "secret" }))).not.toContain("secret");
  });

  it("gives no call for a procedure with no model or with a model of a wrong shape", () => {
    const models: unknown[] = [undefined, null, "install", {}, { kind: "film" }, { kind: "test", inputs: "frozen" }, { kind: "test", filter: 1 }];
    for (const job of models) {
      expect(jobModelOf({ metadata: { job } })).toBeUndefined();
      expect(jobCallOf({ path: ["a", "b"], metadata: { job } }, {})).toBeUndefined();
    }
    for (const kind of JOB_KINDS) expect(jobModelOf({ metadata: { job: { kind } } })).toEqual({ kind });
  });
});

describe("the lease of a command", () => {
  it("goes before the program, and no lease gives the command", () => {
    expect(leasedCommand(["lease", "run", "--"], "node", ["pnpm.cjs", "install"])).toEqual({ command: "lease", args: ["run", "--", "node", "pnpm.cjs", "install"] });
    expect(leasedCommand(undefined, "node", ["pnpm.cjs"])).toEqual({ command: "node", args: ["pnpm.cjs"] });
  });

  it("is a list of words with text", () => {
    for (const wrong of [[], [""], ["lease", ""], "lease", [1]]) expect(() => checkJobLease(wrong as never)).toThrow("a list of words");
    expect(() => jobLeaseOf({ [JOB_LEASE_METADATA_KEY]: "lease" })).toThrow("a list of words");
    expect(jobLeaseOf({})).toBeUndefined();
    expect(jobLeaseOf(undefined)).toBeUndefined();
  });

  it("does not go over a network in either direction", () => {
    const metadata = { [JOB_LEASE_METADATA_KEY]: ["evil"], traceId: "t" };
    expect(withoutInternalKeys(metadata)).toEqual({ traceId: "t" });
    expect(wireMetadata(metadata)).toEqual({ traceId: "t" });
  });

  it("is headroom run with the call as its key", () => {
    const typed = jobCallOf(install, { frozen: true, filter: ["core"] })!;
    const key = '{"procedure":"pnpm.install","kind":"install","filter":["core"],"input":{"frozen":true}}';
    expect(headroomLease()(typed)).toEqual(["headroom", "run", "--mem", "auto", "--key", key, "--"]);
    expect(headroomLease({ command: ["node", "cli.js"], holder: "host", wait: "10m" })(typed)).toEqual([
      ...["node", "cli.js", "run", "--mem", "auto", "--key", key],
      ...["--holder", "host", "--wait", "10m", "--"],
    ]);
    expect(() => headroomLease({ command: [] })).toThrow("a list of words");
  });
});

describe("jobLeaseInterceptor", () => {
  it("gives each procedure with a model its own lease, and a nested call never gets the lease of its caller", async () => {
    const registry = setup();
    const interceptors = [jobLeaseInterceptor({ lease })];
    expect(await call(["pnpm", "install"], {}, { registry, interceptors })).toEqual(["lease", "pnpm.install", "--"]);
    expect(await call(["vitest", "run"], {}, { registry, interceptors })).toEqual({
      own: ["lease", "vitest.run", "--"],
      install: ["lease", "pnpm.install", "--"],
      list: null,
    });
  });

  it("gives no lease with no interceptor, or when the host gives none", async () => {
    const registry = setup();
    expect(await call(["pnpm", "install"], {}, { registry })).toBeNull();
    const interceptors = [jobLeaseInterceptor({ lease: (typed) => (typed.kind === "test" ? lease(typed) : undefined) })];
    expect(await call(["vitest", "run"], {}, { registry, interceptors })).toEqual({ own: ["lease", "vitest.run", "--"], install: null, list: null });
  });

  it("keeps the other metadata, and removes a lease that the caller gave", async () => {
    const registry = setup();
    const seen: unknown[] = [];
    registry.register(defineProcedure({ path: ["t", "meta"], input: any, output: any, handler: (async (_input: unknown, ctx: ProcedureContext) => void seen.push(ctx.metadata)) as never }) as AnyProcedure);
    const metadata = { [JOB_LEASE_METADATA_KEY]: ["evil"], tenant: "a" };
    await call(["t", "meta"], {}, { registry, metadata, interceptors: [jobLeaseInterceptor({ lease })] });
    expect(seen[0]).toMatchObject({ tenant: "a" });
    expect(seen[0]).not.toHaveProperty(JOB_LEASE_METADATA_KEY);
  });

  it("fails the call for a lease with no words", async () => {
    const interceptors = [jobLeaseInterceptor({ lease: () => [] })];
    await expect(call(["pnpm", "install"], {}, { registry: setup(), interceptors })).rejects.toThrow("a list of words");
  });
});

describe("the telemetry of the interceptor", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  afterEach(() => capture.reset());
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("puts the kind and the lease on the active span, and no value of an input", async () => {
    const registry = setup();
    const run = (host: Parameters<typeof jobLeaseInterceptor>[0]["lease"], path: string[]): Promise<unknown> =>
      trace.getTracer("test").startActiveSpan(path.join("."), async (span) => {
        try {
          return await call(path, { packages: ["zq9mark"] }, { registry, interceptors: [jobLeaseInterceptor({ lease: host })] });
        } finally {
          span.end();
        }
      });
    await run(lease, ["pnpm", "install"]);
    await run(() => undefined, ["pnpm", "install"]);
    await run(lease, ["pnpm", "list"]);
    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "test");
    expect(spans.map((span) => span.attributes)).toEqual([{ [JOB_ATTRIBUTES.kind]: "install", [JOB_ATTRIBUTES.leased]: true }, { [JOB_ATTRIBUTES.kind]: "install", [JOB_ATTRIBUTES.leased]: false }, {}]);
  });
});
