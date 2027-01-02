/**
 * The telemetry of each pnpm command, with the fake shell of `@procedures/shell/testing`. Each
 * command gives a span in the trace of the procedure call, for example `pnpm install`. The span
 * has the attribute `procedure.pnpm.lease`. Each command gives a point of `procedure.cli.duration`,
 * and each failure gives a log record. Exit code 1 of `pnpm outdated` with JSON is an answer, not a
 * failure. A seeded property holds that no package name or selector goes into the telemetry. A
 * second property holds that the operation is the pnpm command.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import fc from "fast-check";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import { Client, createRegistry, headroomLease, invokePath, jobLeaseInterceptor, LocalTransport, outputValue, pathToMethod, type ProcedureModule, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell, type FakeShellResults } from "@procedures/shell/testing";
import { CLI_TOOL_ATTRIBUTES, CLI_TOOL_DURATION, CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { createPnpmModule, pnpmModule } from "./module.js";
import { PNPM_LEASE_ATTRIBUTE, PNPM_OPERATIONS, pnpmOperation, selectionArgs } from "./procedures/pnpm/shared.js";

/** The number of runs of each property */
const RUNS = 60;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`pnpm telemetry: ${name}`), numRuns: RUNS });

/** The lease of the host of the tests: its program has a folder */
const LEASE = ["/opt/lease/bin/lease-run", "run", "--mem", "auto", "--"];

const capture = captureTelemetry();
const saved = process.env["npm_execpath"];
let shell: FakeShell;

/** This function gives a fake shell, with pnpm found as a script that Node runs. */
function useShell(results: FakeShellResults = { stdout: "[]" }): FakeShell {
  const script = join(mkdtempSync(join(tmpdir(), "pnpm-telemetry-")), "pnpm.cjs");
  writeFileSync(script, "");
  process.env["npm_execpath"] = script;
  shell = fakeShell(results);
  return shell;
}

/** This function calls a procedure of the module through a registry with the fake shell. */
async function call(module: ProcedureModule, path: ProcedurePath, input: unknown): Promise<unknown> {
  return outputValue(await invokePath(path, input, { registry: createRegistry(shell.module, module) }));
}

const pnpmSpans = async (): Promise<ReadableSpan[]> => (await capture.spans()).filter((span) => span.instrumentationScope.name === CLI_TOOL_SCOPE);

/** The count of the points of the histogram for each set of attributes, as JSON */
async function durationCounts(): Promise<Map<string, number>> {
  const points = (await capture.metricPoints()).filter((point) => point.name === CLI_TOOL_DURATION);
  return new Map(points.map(({ attributes, value }) => [JSON.stringify(attributes, Object.keys(attributes).sort()), (value as { count: number }).count]));
}

/** The attributes of a point, as `durationCounts` writes them */
function pointKey(attributes: Record<string, unknown>): string {
  return JSON.stringify(attributes, Object.keys(attributes).sort());
}

/** The text of each part of the telemetry that an exporter sends */
const exported = async (): Promise<string> =>
  JSON.stringify({
    spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
    records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes })),
    points: await capture.metricPoints(),
  });

let unregister: () => void = () => undefined;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});

afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

beforeEach(() => {
  useShell();
});

afterEach(async () => {
  await capture.reset();
  if (saved === undefined) delete process.env["npm_execpath"];
  else process.env["npm_execpath"] = saved;
});

describe("the span of a pnpm command", () => {
  it("is in the trace of the procedure call, with the operation, the lease and the program of the lease", async () => {
    const client = new Client({ transport: new LocalTransport({ registry: createRegistry(shell.module, createPnpmModule({ lease: LEASE })) }) });
    await client.call(pathToMethod(["pnpm", "install"]), { frozen: true });

    const spans = await capture.spans();
    const procedure = spans.find((span) => span.name === "pnpm.install" && span.kind === SpanKind.CLIENT);
    const command = spans.find((span) => span.instrumentationScope.name === CLI_TOOL_SCOPE);
    expect(procedure).toBeDefined();
    expect(command?.name).toBe("pnpm install");
    expect(command?.kind).toBe(SpanKind.CLIENT);
    expect(command?.spanContext().traceId).toBe(procedure!.spanContext().traceId);
    // The procedure span is an ancestor of the command span
    const byId = new Map(spans.map((span) => [span.spanContext().spanId, span]));
    let parent = command?.parentSpanContext?.spanId;
    const chain: string[] = [];
    while (parent !== undefined && byId.has(parent)) {
      chain.push(byId.get(parent)!.name);
      parent = byId.get(parent)!.parentSpanContext?.spanId;
    }
    expect(chain).toContain("pnpm.install");
    expect(command?.attributes).toEqual({
      [CLI_TOOL_ATTRIBUTES.executableName]: "pnpm",
      [CLI_TOOL_ATTRIBUTES.operation]: "install",
      [CLI_TOOL_ATTRIBUTES.command]: "lease-run",
      [CLI_TOOL_ATTRIBUTES.exitCode]: 0,
      [PNPM_LEASE_ATTRIBUTE]: true,
    });
  });

  it("has lease false and the program of Node for a command with no lease", async () => {
    await call(pnpmModule, ["pnpm", "install"], {});
    const [span] = await pnpmSpans();
    expect(span?.attributes[PNPM_LEASE_ATTRIBUTE]).toBe(false);
    expect(span?.attributes[CLI_TOOL_ATTRIBUTES.command]).toBe(basename(process.execPath));
  });

  it("has the pnpm command as the operation for each procedure of the module", async () => {
    const cases: [ProcedurePath, unknown, string][] = [
      [["pnpm", "install"], { filter: ["-x"], recursive: true }, "install"],
      [["pnpm", "add"], { packages: ["zod"] }, "add"],
      [["pnpm", "remove"], { packages: ["zod"] }, "remove"],
      [["pnpm", "link"], {}, "link"],
      [["pnpm", "run"], { script: "build" }, "run"],
      [["pnpm", "store", "path"], {}, "store"],
      [["pnpm", "exec"], { command: "tsc" }, "exec"],
      [["pnpm", "list"], {}, "list"],
      [["pnpm", "why"], { packages: ["zod"] }, "why"],
      [["pnpm", "outdated"], {}, "outdated"],
      [["pnpm", "update"], {}, "update"],
      [["pnpm", "pack"], { dryRun: true }, "pack"],
    ];
    expect(cases.map(([path]) => path.join("."))).toEqual(pnpmModule.procedures.map((procedure) => procedure.path.join(".")));
    for (const [path, input] of cases) await call(pnpmModule, path, input);
    const spans = await pnpmSpans();
    expect(spans.map((span) => span.name)).toEqual(cases.map(([, , operation]) => `pnpm ${operation}`));
    expect(spans.map((span) => span.attributes[CLI_TOOL_ATTRIBUTES.operation])).toEqual(cases.map(([, , operation]) => operation));
  });
});

describe("the failures and the answers of a pnpm command", () => {
  it("gives a failed install error.type, the ERROR status and a log record in the trace of the span", async () => {
    useShell({ exitCode: 1, stderr: "ERR_PNPM_FETCH_404" });
    const out = (await call(createPnpmModule({ lease: LEASE }), ["pnpm", "install"], {})) as { success: boolean };
    expect(out.success).toBe(false);
    const [span] = await pnpmSpans();
    expect(span?.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBe("1");
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE);
    expect(records).toHaveLength(1);
    expect(records[0]?.attributes).toMatchObject({ [CLI_TOOL_ATTRIBUTES.operation]: "install", [PNPM_LEASE_ATTRIBUTE]: true, [CLI_TOOL_ATTRIBUTES.exitCode]: 1 });
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
  });

  it("gives exit code 1 of pnpm outdated with JSON no error: it is an answer", async () => {
    useShell({ exitCode: 1, stdout: "{}" });
    const out = (await call(pnpmModule, ["pnpm", "outdated"], {})) as { success: boolean };
    expect(out.success).toBe(true);
    const [span] = await pnpmSpans();
    expect(span?.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBeUndefined();
    expect(span?.status.code).toBe(SpanStatusCode.UNSET);
    expect((await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE)).toEqual([]);
  });
});

describe("the error document of pnpm outdated", () => {
  it("is an error of the command in its span and its log record", async () => {
    useShell({ exitCode: 1, stdout: '{"error":{"code":"ERR_PNPM_OUTDATED_REGISTRY_ERROR","message":"no registry"}}' });
    const out = (await call(pnpmModule, ["pnpm", "outdated"], {})) as { success: boolean };
    expect(out.success).toBe(false);
    const [span] = await pnpmSpans();
    expect(span?.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBe("1");
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect((await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE)).toHaveLength(1);
  });
});

describe("the metric of the pnpm commands", () => {
  it("counts the commands by operation, by lease and by error: the rate, the errors and the installs with no lease", async () => {
    useShell([{}, {}, { exitCode: 1 }, {}]);
    await call(createPnpmModule({ lease: LEASE }), ["pnpm", "install"], {});
    await call(createPnpmModule({ lease: LEASE }), ["pnpm", "install"], {});
    await call(createPnpmModule({ lease: LEASE }), ["pnpm", "install"], {});
    await call(pnpmModule, ["pnpm", "install"], {});
    const install = { [CLI_TOOL_ATTRIBUTES.executableName]: "pnpm", [CLI_TOOL_ATTRIBUTES.operation]: "install" };
    const counts = await durationCounts();
    expect(counts).toEqual(
      new Map([
        [pointKey({ ...install, [PNPM_LEASE_ATTRIBUTE]: true }), 2],
        [pointKey({ ...install, [PNPM_LEASE_ATTRIBUTE]: true, [CLI_TOOL_ATTRIBUTES.errorType]: "1" }), 1],
        [pointKey({ ...install, [PNPM_LEASE_ATTRIBUTE]: false }), 1],
      ])
    );
  });
});

describe("the properties of the telemetry", () => {
  /** A word with this mark is a value of a caller. No telemetry can hold it. */
  const MARK = "zq9mark";
  const value = fc.string({ minLength: 0, maxLength: 12 }).map((text) => `${MARK}${text.replaceAll("\n", " ")}`);

  it("gives the pnpm command as the operation, for each selection before it", () => {
    fc.assert(
      fc.property(fc.array(fc.string(), { maxLength: 4 }), fc.boolean(), fc.constantFrom(...PNPM_OPERATIONS), fc.array(fc.string(), { maxLength: 4 }), (filter, recursive, operation, rest) => {
        expect(pnpmOperation([...selectionArgs({ filter, recursive }), operation, ...rest])).toBe(operation);
      }),
      params("operation")
    );
  });

  it("gives no operation for a first word that is not a pnpm command of the package", () => {
    fc.assert(
      fc.property(value, fc.array(fc.string(), { maxLength: 3 }), (word, rest) => {
        expect(pnpmOperation([word, ...rest])).toBeUndefined();
      }),
      params("no operation")
    );
  });

  it("puts no package name and no selector into a span, a record or a point", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(value, { minLength: 1, maxLength: 3 }), fc.array(value, { maxLength: 2 }), fc.constantFrom(0, 1, 2), async (packages, filter, exitCode) => {
        useShell({ exitCode, stdout: packages.join(" "), stderr: filter.join(" ") });
        await call(createPnpmModule({ lease: LEASE }), ["pnpm", "add"], { packages, filter });
        // The program got the values, so the check below is not empty
        expect(shell.args().join(" ")).toContain(MARK);
        expect(await pnpmSpans()).toHaveLength(1);
        expect(await exported()).not.toContain(MARK);
        await capture.reset();
      }),
      params("no value")
    );
  });
});

describe("the lease of the job of a call", () => {
  const interceptors = [jobLeaseInterceptor({ lease: headroomLease() })];
  const run = async (module: ProcedureModule, path: ProcedurePath, input: unknown): Promise<unknown> =>
    outputValue(await invokePath(path, input, { registry: createRegistry(shell.module, module), interceptors }));

  it("runs pnpm install with its typed call, and the span has the lease", async () => {
    await run(pnpmModule, ["pnpm", "install"], { frozen: true, filter: ["core"] });
    const { command, args } = shell.calls[0]!;
    expect(command).toBe("headroom");
    expect(args.slice(0, 7)).toEqual(["run", "--mem", "auto", "--key", '{"procedure":"pnpm.install","kind":"install","filter":["core"],"input":{"frozen":true}}', "--", process.execPath]);
    expect(args).toContain("install");
    const [span] = await pnpmSpans();
    expect(span?.attributes[PNPM_LEASE_ATTRIBUTE]).toBe(true);
  });

  it("never puts two leases before pnpm: the lease of the module comes first", async () => {
    await run(createPnpmModule({ lease: LEASE }), ["pnpm", "install"], {});
    expect(shell.calls[0]?.command).toBe(LEASE[0]);
    expect(shell.args()).not.toContain("--key");
  });

  it("gives a command with no resource model no lease", async () => {
    await run(pnpmModule, ["pnpm", "list"], {});
    expect(shell.calls[0]?.command).toBe(process.execPath);
  });
});
