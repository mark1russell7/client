/**
 * The telemetry of each PowerShell run, with the fake shell of `@procedures/shell/testing`. Each
 * run gives a span in the trace of the procedure call, for example `powershell invoke` or
 * `pwsh version`, with the process attributes of the semantic conventions. Each run gives a point
 * of `procedure.cli.duration`, and each failure gives a log record in the trace. A seeded property
 * holds that no script, parameter or output goes into the telemetry.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell, type FakeShellResult, type FakeShellResults } from "@procedures/shell/testing";
import { CLI_TOOL_ATTRIBUTES, CLI_TOOL_DURATION, CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { createPowershellModule, powershellModule } from "./module.js";
import { SCRIPT_VARIABLE } from "./script.js";

/** The parameters of each property: a seed from the name of the test, and 60 runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`powershell telemetry: ${name}`), numRuns: 60 });

/** The programs of the host in the tests: each has a folder, and the span keeps only its base name */
const module = createPowershellModule({ edition: "desktop", executables: { desktop: "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe", core: "/opt/microsoft/powershell/7/pwsh" } });

const capture = captureTelemetry();
let shell: FakeShell;

/** The result of a run of the wrapper with these values */
const ok = (values: unknown[]): FakeShellResult => ({ stdout: `${JSON.stringify({ ok: true, values, messages: [] })}\r\n` });
const VERSION = ok([{ version: "5.1.26100.9818", edition: "Desktop", os: "", platform: "" }]);
const FAILED = { exitCode: 1, stdout: `${JSON.stringify({ ok: false, error: { phase: "run", message: "boom", line: 1, column: 1 }, messages: [] })}\r\n` };

function useShell(results: FakeShellResults = ok([])): FakeShell {
  shell = fakeShell(results);
  return shell;
}

/** This function calls a procedure through a registry with the fake shell. It gives the error of a failed call. */
async function call(path: ProcedurePath, input: unknown): Promise<unknown> {
  try {
    return outputValue(await invokePath(path, input, { registry: createRegistry(shell.module, module) }));
  } catch (error) {
    return error;
  }
}

const commandSpans = async (): Promise<ReadableSpan[]> => (await capture.spans()).filter((span) => span.instrumentationScope.name === CLI_TOOL_SCOPE);
const commandRecords = async () => (await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE);

/** The attributes of a point as a key */
const pointKey = (attributes: Record<string, unknown>): string => JSON.stringify(attributes, Object.keys(attributes).sort());

/** The count of the points of the histogram for each set of attributes */
async function durationCounts(): Promise<Map<string, number>> {
  const { resourceMetrics } = await capture.metricReader.collect();
  const counts = new Map<string, number>();
  for (const scope of resourceMetrics.scopeMetrics) {
    for (const metric of scope.metrics) {
      if (metric.descriptor.name !== CLI_TOOL_DURATION) continue;
      for (const point of metric.dataPoints as readonly { attributes: Record<string, unknown>; value: unknown }[]) {
        counts.set(pointKey(point.attributes), (point.value as { count: number }).count);
      }
    }
  }
  return counts;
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
});

describe("the span of a PowerShell run", () => {
  it("is in the trace of the procedure call, with the process attributes", async () => {
    const client = new Client({ transport: new LocalTransport({ registry: createRegistry(shell.module, module) }) });
    await client.call(pathToMethod(["powershell", "invoke"]), { script: "Get-Date" });

    const spans = await capture.spans();
    const procedure = spans.find((span) => span.name === "powershell.invoke" && span.kind === SpanKind.CLIENT);
    const [command] = await commandSpans();
    expect(procedure).toBeDefined();
    expect(command?.name).toBe("powershell invoke");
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
    expect(chain).toContain("powershell.invoke");
    expect(command?.attributes).toEqual({
      [CLI_TOOL_ATTRIBUTES.executableName]: "powershell",
      [CLI_TOOL_ATTRIBUTES.operation]: "invoke",
      [CLI_TOOL_ATTRIBUTES.command]: "powershell.exe",
      [CLI_TOOL_ATTRIBUTES.exitCode]: 0,
    });
  });

  it("has the program of the edition and the operation of each procedure in its name", async () => {
    useShell([ok([]), ok([]), VERSION, ok([]), VERSION]);
    const cases: [ProcedurePath, unknown, string][] = [
      [["powershell", "invoke"], { script: "1" }, "powershell invoke"],
      [["powershell", "processes"], {}, "powershell processes"],
      [["powershell", "version"], {}, "powershell version"],
      [["powershell", "invoke"], { script: "1", edition: "core" }, "pwsh invoke"],
      [["powershell", "version"], { edition: "core" }, "pwsh version"],
    ];
    expect([...new Set(cases.map(([path]) => path.join(".")))]).toEqual(powershellModule.procedures.map((procedure) => procedure.path.join(".")));
    for (const [path, input] of cases) await call(path, input);
    const spans = await commandSpans();
    expect(spans.map((span) => span.name)).toEqual(cases.map(([, , name]) => name));
    expect(spans.map((span) => [span.attributes[CLI_TOOL_ATTRIBUTES.executableName], span.attributes[CLI_TOOL_ATTRIBUTES.command]])).toEqual([
      ["powershell", "powershell.exe"],
      ["powershell", "powershell.exe"],
      ["powershell", "powershell.exe"],
      ["pwsh", "pwsh"],
      ["pwsh", "pwsh"],
    ]);
  });
});

describe("the failures of a PowerShell run", () => {
  it("give a failed script error.type, the ERROR status and a log record in the trace of the span", async () => {
    useShell(FAILED);
    expect(await call(["powershell", "invoke"], { script: "throw 'boom'" })).toMatchObject({ code: "POWERSHELL_SCRIPT" });
    const [span] = await commandSpans();
    expect(span?.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBe("1");
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    const records = await commandRecords();
    expect(records).toHaveLength(1);
    expect(records[0]?.attributes).toMatchObject({ [CLI_TOOL_ATTRIBUTES.operation]: "invoke", [CLI_TOOL_ATTRIBUTES.exitCode]: 1 });
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
  });

  it("give no span for a version call on a host with no program: found false is an answer", async () => {
    const empty = createPowershellModule({ platform: "linux", env: {}, exists: () => false });
    const out = await outputValue(await invokePath(["powershell", "version"], {}, { registry: createRegistry(shell.module, empty) }));
    expect(out).toEqual({ found: false });
    expect(await commandSpans()).toEqual([]);
    expect(await commandRecords()).toEqual([]);
  });
});

describe("the metric of the PowerShell runs", () => {
  it("counts the runs by program, operation and error: the rate, the errors and the durations", async () => {
    useShell([ok([]), ok([]), FAILED, VERSION, ok([])]);
    await call(["powershell", "invoke"], { script: "1" });
    await call(["powershell", "invoke"], { script: "1" });
    await call(["powershell", "invoke"], { script: "1" });
    await call(["powershell", "version"], {});
    await call(["powershell", "processes"], { edition: "core" });
    const desktop = { [CLI_TOOL_ATTRIBUTES.executableName]: "powershell" };
    expect(await durationCounts()).toEqual(
      new Map([
        [pointKey({ ...desktop, [CLI_TOOL_ATTRIBUTES.operation]: "invoke" }), 2],
        [pointKey({ ...desktop, [CLI_TOOL_ATTRIBUTES.operation]: "invoke", [CLI_TOOL_ATTRIBUTES.errorType]: "1" }), 1],
        [pointKey({ ...desktop, [CLI_TOOL_ATTRIBUTES.operation]: "version" }), 1],
        [pointKey({ [CLI_TOOL_ATTRIBUTES.executableName]: "pwsh", [CLI_TOOL_ATTRIBUTES.operation]: "processes" }), 1],
      ])
    );
  });
});

describe("the properties of the telemetry", () => {
  /** A word with this mark is a value of a caller. No telemetry can hold it. */
  const MARK = "zq9mark";
  const value = fc.stringMatching(/^[A-Za-z0-9 ]{0,10}$/).map((text) => `${MARK}${text}`);

  it("puts no script, parameter or output into a span, a record or a point", async () => {
    await fc.assert(
      fc.asyncProperty(value, value, value, fc.constantFrom(0, 1, 3), async (script, parameter, output, exitCode) => {
        const document = exitCode === 0 ? { ok: true, values: [output], messages: [{ stream: "warning", text: output }] } : { ok: false, error: { phase: "run", message: output }, messages: [] };
        useShell({ exitCode, stdout: exitCode === 3 ? output : `${output}\r\n${JSON.stringify(document)}\r\n`, stderr: output });
        await call(["powershell", "invoke"], { script, params: { name: parameter } });
        // The program got the values, so the check below is not empty
        expect(shell.calls[0]?.env?.[SCRIPT_VARIABLE]).toContain(MARK);
        expect(await commandSpans()).toHaveLength(1);
        expect(await exported()).not.toContain(MARK);
        await capture.reset();
      }),
      params("no value")
    );
  });
});
