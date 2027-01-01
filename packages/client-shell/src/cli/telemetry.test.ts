/**
 * The telemetry of each command of a CLI tool of `defineCliTool()`. Each command gives one span of
 * kind CLIENT and one point of the histogram `procedure.cli.duration`. A failure also gives a log
 * record with the trace link. The nested `shell.run` call runs in the span. No span, point or record holds an argument,
 * the environment, the working folder, the output or the text of an error.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SeverityNumber, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import type { ReadableLogRecord } from "@opentelemetry/sdk-logs";
import { JOB_LEASE_METADATA_KEY } from "@procedures/client";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { COMMAND_SPAN_ATTRIBUTES } from "../command/trace.js";
import { fakeShell, type FakeShellResults } from "../testing.js";
import { defineCliTool, type CliToolContext, type CliToolOptions } from "./tool.js";
import {
  CLI_TOOL_ATTRIBUTES,
  CLI_TOOL_DURATION,
  CLI_TOOL_DURATION_BUCKETS,
  CLI_TOOL_FAILURE_EVENT,
  CLI_TOOL_SCOPE,
  cliToolErrorType,
} from "./telemetry.js";

/** The secret of the fixture. No span, point or record can hold it. */
const SECRET = "s3cr3t-fixture";

const capture = captureTelemetry();

/** A tool with an operation, an answer exit code and an attribute. Its program is in a folder. */
const toolOptions: CliToolOptions = {
  name: "tool",
  resolve: () => ({ command: "/opt/runner/bin/runner.exe", prefix: ["--quiet"] }),
  operation: (args) => (args[0] === "build" || args[0] === "check" ? args[0] : undefined),
  answerExitCode: (exitCode, args) => exitCode === 1 && args[0] === "check",
  attributes: { "test.mode": "fixture" },
};

/** This function gives the tool and a context whose `shell.run` gives `results`. */
function setup(results: FakeShellResults = {}, options: CliToolOptions = toolOptions) {
  const shell = fakeShell(results);
  return { tool: defineCliTool(options), ctx: { client: shell.client } satisfies CliToolContext, shell };
}

const toolSpans = async (): Promise<ReadableSpan[]> => (await capture.spans()).filter((span) => span.instrumentationScope.name === CLI_TOOL_SCOPE);
const toolRecords = async (): Promise<ReadableLogRecord[]> => (await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE);

/** One point of the histogram of the durations */
interface DurationPoint {
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly count: number;
  readonly sum: number;
  readonly unit: string;
  readonly boundaries: readonly number[];
}

/** This function gives the points of the histogram since the last collection (the reader is a delta reader). */
async function durationPoints(): Promise<DurationPoint[]> {
  const { resourceMetrics } = await capture.metricReader.collect();
  return resourceMetrics.scopeMetrics
    .filter((scope) => scope.scope.name === CLI_TOOL_SCOPE)
    .flatMap((scope) => scope.metrics.filter((metric) => metric.descriptor.name === CLI_TOOL_DURATION))
    .flatMap((metric) =>
      (metric.dataPoints as readonly { attributes: Record<string, unknown>; value: unknown }[]).map((point) => {
        const value = point.value as { count: number; sum: number; buckets: { boundaries: number[] } };
        return { attributes: point.attributes, count: value.count, sum: value.sum, unit: metric.descriptor.unit, boundaries: value.buckets.boundaries };
      })
    );
}

/** This function gives the text of each part of the telemetry that an exporter sends. */
const exported = async (): Promise<string> =>
  JSON.stringify({
    spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
    records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes, eventName: record.eventName })),
    points: await capture.metricPoints(),
  });

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
});

afterAll(async () => {
  await capture.shutdown();
  context.disable();
});

describe("the telemetry of a command, with an SDK", () => {
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    unregister = capture.register();
  });
  afterAll(() => {
    unregister();
  });
  afterEach(async () => {
    await capture.reset();
  });

  it("is one span of kind CLIENT, named after the tool and the operation, with the process attributes", async () => {
    const { tool, ctx } = setup();
    const parent = trace.getTracer("test").startSpan("handler");
    const result = await context.with(trace.setSpan(context.active(), parent), () => tool.run(["build", "--fast"], {}, ctx));
    parent.end();
    expect(result.success).toBe(true);

    const spans = await toolSpans();
    expect(spans).toHaveLength(1);
    const span = spans[0]!;
    expect(span.name).toBe("tool build");
    expect(span.kind).toBe(SpanKind.CLIENT);
    expect(span.parentSpanContext?.spanId).toBe(parent.spanContext().spanId);
    expect(span.attributes).toEqual({
      [CLI_TOOL_ATTRIBUTES.executableName]: "tool",
      [CLI_TOOL_ATTRIBUTES.operation]: "build",
      [CLI_TOOL_ATTRIBUTES.command]: "runner.exe",
      [CLI_TOOL_ATTRIBUTES.exitCode]: 0,
      "test.mode": "fixture",
    });
    expect(span.status.code).toBe(SpanStatusCode.UNSET);
    expect(await toolRecords()).toEqual([]);
  });

  it("gives its operation to the span of the program", async () => {
    const { tool, ctx, shell } = setup();
    await tool.run(["build"], {}, ctx);
    await tool.run(["other"], {}, ctx);
    expect(shell.calls.map((call) => call["operation"])).toEqual(["build", undefined]);
    expect("operation" in shell.calls[1]!).toBe(false);
  });

  it("names the span after the tool alone when the command has no operation", async () => {
    const { tool, ctx } = setup();
    await tool.run(["other"], {}, ctx);
    const [span] = await toolSpans();
    expect(span!.name).toBe("tool");
    expect(span!.attributes[CLI_TOOL_ATTRIBUTES.operation]).toBeUndefined();
  });

  it("gives the nested shell.run call the exit codes that are an answer of the command, and no field without one", async () => {
    const { tool, ctx, shell } = setup();
    await tool.run(["check"], {}, ctx);
    await tool.run(["build"], {}, ctx);
    expect(shell.calls.map((call) => call["answerExitCodes"])).toEqual([[1], undefined]);
    expect(shell.calls[1]).not.toHaveProperty("answerExitCodes");
  });

  it("runs the nested shell.run call in the span of the command", async () => {
    let active: string | undefined;
    const client = {
      async call() {
        active = trace.getActiveSpan()?.spanContext().spanId;
        return { exitCode: 0, stdout: "", stderr: "" };
      },
    } as unknown as CliToolContext["client"];
    await defineCliTool(toolOptions).run(["build"], {}, { client });
    const [span] = await toolSpans();
    expect(active).toBeDefined();
    expect(active).toBe(span!.spanContext().spanId);
  });

  it("gives a failed exit code error.type, the ERROR status and a log record with the trace link", async () => {
    const { tool, ctx } = setup({ exitCode: 2, stderr: "failed" });
    const result = await tool.run(["build"], {}, ctx);
    expect(result.exitCode).toBe(2);

    const [span] = await toolSpans();
    expect(span!.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBe("2");
    expect(span!.attributes[CLI_TOOL_ATTRIBUTES.exitCode]).toBe(2);
    expect(span!.status).toEqual({ code: SpanStatusCode.ERROR });

    const records = await toolRecords();
    expect(records).toHaveLength(1);
    const record = records[0]!;
    expect(record.eventName).toBe(CLI_TOOL_FAILURE_EVENT);
    expect(record.severityNumber).toBe(SeverityNumber.ERROR);
    expect(record.body).toBe("tool build exited with code 2");
    expect(record.attributes).toEqual({
      [CLI_TOOL_ATTRIBUTES.executableName]: "tool",
      [CLI_TOOL_ATTRIBUTES.operation]: "build",
      [CLI_TOOL_ATTRIBUTES.errorType]: "2",
      [CLI_TOOL_ATTRIBUTES.exitCode]: 2,
      "test.mode": "fixture",
    });
    expect(record.spanContext?.traceId).toBe(span!.spanContext().traceId);
    expect(record.spanContext?.spanId).toBe(span!.spanContext().spanId);
  });

  it.each([
    { end: { exitCode: 0, signal: "SIGTERM", timedOut: true }, type: "timeout" },
    // The exit code 1 of a stopped command is no answer, also for a command that has 1 as an answer
    { end: { exitCode: 1, signal: "SIGTERM", aborted: true }, type: "aborted" },
    { end: { exitCode: 1, signal: "SIGKILL" }, type: "SIGKILL" },
    { end: { exitCode: 1, error: "spawn tool ENOENT", errorCode: "ENOENT" }, type: "ENOENT" },
    // The time limit is the cause of a program that did not end after SIGKILL
    { end: { exitCode: 1, timedOut: true, error: "the process 7 did not end after SIGKILL", errorCode: "ERR_NO_END" }, type: "timeout" },
  ])("tells the cause of a command that did not end by itself: $type", async ({ end, type }) => {
    const { tool, ctx } = setup(end);
    await tool.run(["check"], {}, ctx);
    const [span] = await toolSpans();
    expect(span!.status.code).toBe(SpanStatusCode.ERROR);
    expect(span!.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBe(type);
    expect(span!.attributes[CLI_TOOL_ATTRIBUTES.exitCode]).toBeUndefined();
    const [record] = await toolRecords();
    expect(record!.body).toBe(`tool check failed: ${type}`);
    expect(record!.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBe(type);
    const [point] = await durationPoints();
    expect(point!.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBe(type);
  });

  it("records no error for an exit code that is an answer, and keeps the result", async () => {
    const { tool, ctx } = setup({ exitCode: 1, stdout: "[]" });
    const result = await tool.run(["check"], {}, ctx);
    expect(result.success).toBe(false);
    const [span] = await toolSpans();
    expect(span!.attributes[CLI_TOOL_ATTRIBUTES.exitCode]).toBe(1);
    expect(span!.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBeUndefined();
    expect(span!.status.code).toBe(SpanStatusCode.UNSET);
    expect(await toolRecords()).toEqual([]);
    const points = await durationPoints();
    expect(points.map((point) => point.attributes[CLI_TOOL_ATTRIBUTES.errorType])).toEqual([undefined]);
  });

  it("gives a command that does not start the code of its error, and no text of the error", async () => {
    const missing = Object.assign(new Error(`no runner in /home/${SECRET}/bin`), { code: "TOOL_MISSING" });
    const { tool, ctx, shell } = setup({}, {
      ...toolOptions,
      resolve: () => {
        throw missing;
      },
    });
    const result = await tool.run(["build"], {}, ctx);
    expect([result.exitCode, result.stderr]).toEqual([1, missing.message]);
    await expect(tool.call(["build"], {}, ctx)).rejects.toBe(missing);
    expect(shell.calls).toEqual([]);

    const spans = await toolSpans();
    expect(spans).toHaveLength(2);
    for (const span of spans) {
      expect(span.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBe("TOOL_MISSING");
      expect(span.attributes[CLI_TOOL_ATTRIBUTES.exitCode]).toBeUndefined();
      expect(span.attributes[CLI_TOOL_ATTRIBUTES.command]).toBeUndefined();
      expect(span.status.code).toBe(SpanStatusCode.ERROR);
    }
    const records = await toolRecords();
    expect(records.map((record) => record.body)).toEqual(["tool build failed: TOOL_MISSING", "tool build failed: TOOL_MISSING"]);
    expect(await exported()).not.toContain(SECRET);
  });

  it("gives each command one point of procedure.cli.duration, in seconds, with the bucket boundaries", async () => {
    const { tool, ctx } = setup([{}, {}, {}, { exitCode: 2 }]);
    for (let index = 0; index < 4; index++) await tool.run(["build"], {}, ctx);
    const points = await durationPoints();
    const ok = points.find((point) => point.attributes[CLI_TOOL_ATTRIBUTES.errorType] === undefined);
    const failed = points.find((point) => point.attributes[CLI_TOOL_ATTRIBUTES.errorType] === "2");
    expect(points).toHaveLength(2);
    expect(ok?.count).toBe(3);
    expect(failed?.count).toBe(1);
    expect(ok?.attributes).toEqual({ [CLI_TOOL_ATTRIBUTES.executableName]: "tool", [CLI_TOOL_ATTRIBUTES.operation]: "build", "test.mode": "fixture" });
    expect(ok?.unit).toBe("s");
    expect(ok?.boundaries).toEqual(CLI_TOOL_DURATION_BUCKETS);
    // A fake command takes less than one second
    expect(ok!.sum).toBeGreaterThanOrEqual(0);
    expect(ok!.sum).toBeLessThan(3);
  });

  it("holds no argument, environment, working folder or output", async () => {
    const { tool, ctx, shell } = setup({ exitCode: 3, stdout: SECRET, stderr: SECRET });
    await tool.run(["build", `--token=${SECRET}`], { cwd: `/work/${SECRET}`, env: { TOKEN: SECRET } }, ctx);
    await tool.output(["check", SECRET], {}, ctx).catch(() => undefined);
    // The program got the secret, so the check below is not empty
    expect(shell.args(0)).toContain(`--token=${SECRET}`);
    expect(await toolSpans()).toHaveLength(2);
    expect(await toolRecords()).toHaveLength(2);
    expect(await exported()).not.toContain(SECRET);
  });
});

describe("the telemetry of a command, with no SDK", () => {
  it("makes no span, and the command runs", async () => {
    const { tool, ctx, shell } = setup({ exitCode: 2 });
    const result = await tool.run(["build"], {}, ctx);
    expect(result.exitCode).toBe(2);
    expect(shell.calls).toHaveLength(1);
    expect(await capture.spans()).toEqual([]);
  });
});

describe("the names of the attributes", () => {
  it("are the names of the span of a program, for the same facts", () => {
    expect(CLI_TOOL_ATTRIBUTES.executableName).toBe(COMMAND_SPAN_ATTRIBUTES.executableName);
    expect(CLI_TOOL_ATTRIBUTES.exitCode).toBe(COMMAND_SPAN_ATTRIBUTES.exitCode);
    expect(CLI_TOOL_ATTRIBUTES.errorType).toBe(COMMAND_SPAN_ATTRIBUTES.errorType);
  });
});

describe("cliToolErrorType", () => {
  it("gives the code, else the class name, else _OTHER", () => {
    expect(cliToolErrorType(Object.assign(new Error("x"), { code: "ENOENT" }))).toBe("ENOENT");
    expect(cliToolErrorType(new TypeError("x"))).toBe("TypeError");
    expect(cliToolErrorType("text")).toBe("_OTHER");
    expect(cliToolErrorType(null)).toBe("_OTHER");
  });
});

describe("the lease of a job", () => {
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    unregister = capture.register();
  });
  afterAll(() => {
    unregister();
  });
  afterEach(async () => {
    await capture.reset();
  });

  it("runs the command, and the span and the point tell it", async () => {
    const { tool, ctx, shell } = setup();
    await tool.run(["build"], { cwd: "/srv/app" }, { ...ctx, metadata: { [JOB_LEASE_METADATA_KEY]: ["/opt/lease/lease-run", "run", "--"] } });
    expect(shell.calls[0]).toMatchObject({ command: "/opt/lease/lease-run", args: ["run", "--", "/opt/runner/bin/runner.exe", "--quiet", "build"], cwd: "/srv/app" });
    const [span] = await toolSpans();
    expect(span?.attributes[CLI_TOOL_ATTRIBUTES.leased]).toBe(true);
    const [point] = await durationPoints();
    expect(point?.attributes[CLI_TOOL_ATTRIBUTES.leased]).toBe(true);
  });

  it("is absent for a context with no lease, so the command is the same as before", async () => {
    const { tool, ctx, shell } = setup();
    await tool.run(["build"], {}, { ...ctx, metadata: { tenant: "a" } });
    expect(shell.calls[0]).toMatchObject({ command: "/opt/runner/bin/runner.exe", args: ["--quiet", "build"] });
    const [span] = await toolSpans();
    expect(span?.attributes).not.toHaveProperty(CLI_TOOL_ATTRIBUTES.leased);
  });
});
