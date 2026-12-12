/**
 * The telemetry of each schtasks command, with the fake shell of `@procedures/shell/testing`. Each
 * command gives a span in the trace of the procedure call, for example `schtasks query`, with the
 * process attributes of the semantic conventions. Each command gives a point of
 * `procedure.cli.duration`, and each failure gives a log record in the trace. Exit code 1 of a
 * query of one name is an answer (the task does not exist), not a failure. A seeded property
 * holds that no task name, path or output goes into the telemetry.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell, type FakeShellResults } from "@procedures/shell/testing";
import { CLI_TOOL_ATTRIBUTES, CLI_TOOL_DURATION, CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { createSchtasksModule, schtasksModule } from "./module.js";

/** The parameters of each property: a seed from the name of the test, and 60 runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`schtasks telemetry: ${name}`), numRuns: 60 });

/** The program of the host in the tests: it has a folder, and the span keeps only its base name */
const PROGRAM = "C:\\Windows\\System32\\schtasks.exe";
const module = createSchtasksModule({ executable: PROGRAM });

const capture = captureTelemetry();
let shell: FakeShell;

function useShell(results: FakeShellResults = { stdout: "SUCCESS: done.\r\n" }): FakeShell {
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

describe("the span of a schtasks command", () => {
  it("is in the trace of the procedure call, with the process attributes", async () => {
    const client = new Client({ transport: new LocalTransport({ registry: createRegistry(shell.module, module) }) });
    await client.call(pathToMethod(["schtasks", "run"]), { name: "\\Tools\\Backup" });

    const spans = await capture.spans();
    const procedure = spans.find((span) => span.name === "schtasks.run" && span.kind === SpanKind.CLIENT);
    const [command] = await commandSpans();
    expect(procedure).toBeDefined();
    expect(command?.name).toBe("schtasks run");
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
    expect(chain).toContain("schtasks.run");
    expect(command?.attributes).toEqual({
      [CLI_TOOL_ATTRIBUTES.executableName]: "schtasks",
      [CLI_TOOL_ATTRIBUTES.operation]: "run",
      [CLI_TOOL_ATTRIBUTES.command]: "schtasks.exe",
      [CLI_TOOL_ATTRIBUTES.exitCode]: 0,
    });
  });

  it("has the schtasks command as the operation for each procedure of the module", async () => {
    const cases: [ProcedurePath, unknown, string][] = [
      [["schtasks", "create"], { name: "Backup", xmlFile: "C:\\tasks\\backup.xml" }, "create"],
      [["schtasks", "run"], { name: "Backup" }, "run"],
      [["schtasks", "end"], { name: "Backup" }, "end"],
      [["schtasks", "delete"], { name: "Backup" }, "delete"],
      [["schtasks", "change"], { name: "Backup", enabled: true }, "change"],
      [["schtasks", "query"], {}, "query"],
    ];
    expect(cases.map(([path]) => path.join("."))).toEqual(schtasksModule.procedures.map((procedure) => procedure.path.join(".")));
    for (const [path, input] of cases) await call(path, input);
    const spans = await commandSpans();
    expect(spans.map((span) => span.name)).toEqual(cases.map(([, , operation]) => `schtasks ${operation}`));
    expect(spans.map((span) => span.attributes[CLI_TOOL_ATTRIBUTES.operation])).toEqual(cases.map(([, , operation]) => operation));
  });
});

describe("the failures and the answers of a schtasks command", () => {
  it("gives a failed delete error.type, the ERROR status and a log record in the trace of the span", async () => {
    useShell({ exitCode: 1, stderr: "ERROR: The system cannot find the file specified.\r\n" });
    expect(await call(["schtasks", "delete"], { name: "Backup" })).toBeInstanceOf(Error);
    const [span] = await commandSpans();
    expect(span?.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBe("1");
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    const records = await commandRecords();
    expect(records).toHaveLength(1);
    expect(records[0]?.attributes).toMatchObject({ [CLI_TOOL_ATTRIBUTES.operation]: "delete", [CLI_TOOL_ATTRIBUTES.exitCode]: 1 });
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
  });

  it("gives exit code 1 of a query of one name no error: it is the answer found false", async () => {
    useShell({ exitCode: 1, stderr: "ERROR: The system cannot find the file specified.\r\n" });
    expect(await call(["schtasks", "query"], { name: "Backup" })).toMatchObject({ found: false });
    const [span] = await commandSpans();
    expect(span?.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBeUndefined();
    expect(span?.status.code).toBe(SpanStatusCode.UNSET);
    expect(await commandRecords()).toEqual([]);
  });

  it("gives exit code 1 of a query of all the tasks an error", async () => {
    useShell({ exitCode: 1, stderr: "ERROR: Access is denied.\r\n" });
    expect(await call(["schtasks", "query"], {})).toBeInstanceOf(Error);
    const [span] = await commandSpans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect(await commandRecords()).toHaveLength(1);
  });
});

describe("the metric of the schtasks commands", () => {
  it("counts the commands by operation and by error: the rate, the errors and the durations", async () => {
    useShell([{}, {}, { exitCode: 1 }, { exitCode: 1 }]);
    await call(["schtasks", "run"], { name: "Backup" });
    await call(["schtasks", "run"], { name: "Backup" });
    await call(["schtasks", "run"], { name: "Backup" });
    await call(["schtasks", "query"], { name: "Backup" });
    const base = { [CLI_TOOL_ATTRIBUTES.executableName]: "schtasks" };
    expect(await durationCounts()).toEqual(
      new Map([
        [pointKey({ ...base, [CLI_TOOL_ATTRIBUTES.operation]: "run" }), 2],
        [pointKey({ ...base, [CLI_TOOL_ATTRIBUTES.operation]: "run", [CLI_TOOL_ATTRIBUTES.errorType]: "1" }), 1],
        [pointKey({ ...base, [CLI_TOOL_ATTRIBUTES.operation]: "query" }), 1],
      ])
    );
  });
});

describe("the properties of the telemetry", () => {
  /** A word with this mark is a value of a caller. No telemetry can hold it. */
  const MARK = "zq9mark";
  const value = fc.stringMatching(/^[A-Za-z0-9 ]{0,10}$/).map((text) => `${MARK}${text}`);

  it("puts no task name, path or output into a span, a record or a point", async () => {
    await fc.assert(
      fc.asyncProperty(value, value, fc.constantFrom(0, 1, 2), fc.constantFrom("create", "delete", "query"), async (name, file, exitCode, operation) => {
        useShell({ exitCode, stdout: `SUCCESS: ${name}`, stderr: `ERROR: ${file}` });
        const input = operation === "create" ? { name, xmlFile: `C:\\tasks\\${file}.xml` } : { name };
        await call(["schtasks", operation], input);
        // The program got the values, so the check below is not empty
        expect(shell.args().join(" ")).toContain(MARK);
        expect(await commandSpans()).toHaveLength(1);
        expect(await exported()).not.toContain(MARK);
        await capture.reset();
      }),
      params("no value")
    );
  });
});
