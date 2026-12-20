/**
 * The telemetry of `ps.list`, with the fake shell. Each run gives a span, a point of
 * `procedure.cli.duration` and, for a failure, a log record. No name and no command line goes into
 * the telemetry.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { CLI_TOOL_DURATION, CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { createPsModule } from "./module.js";

const module = createPsModule({ executable: "/usr/bin/ps", platform: "linux" });
const capture = captureTelemetry();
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
afterEach(async () => {
  await capture.reset();
});

async function list(shell: FakeShell, input: unknown): Promise<unknown> {
  try {
    return outputValue(await invokePath(["ps", "list"], input, { registry: createRegistry(shell.module, module) }));
  } catch (error) {
    return error;
  }
}

const spans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === CLI_TOOL_SCOPE);
const records = async () => (await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE);
const exported = async (): Promise<string> =>
  JSON.stringify({
    spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
    records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes })),
    points: await capture.metricPoints(),
  });

describe("the telemetry of ps.list", () => {
  it("gives one span for each run and a point of the duration, with no name or command line", async () => {
    await list(fakeShell([{ stdout: "1 0 1 0 S 1 00:01 zq9name\n" }, { stdout: "1 zq9command --token=zq9secret\n" }]), {});
    const commands = await spans();
    expect(commands.map((span) => [span.name, span.kind])).toEqual([
      ["ps list", SpanKind.CLIENT],
      ["ps list", SpanKind.CLIENT],
    ]);
    expect((await capture.metricPoints()).some((point) => JSON.stringify(point).includes(CLI_TOOL_DURATION))).toBe(true);
    expect(await records()).toEqual([]);
    expect(await exported()).not.toContain("zq9");
  });

  it("gives ids with no process no error, and another failure an error span and a log record", async () => {
    await list(fakeShell({ exitCode: 1 }), { pids: [99] });
    expect((await spans())[0]?.status.code).toBe(SpanStatusCode.UNSET);
    expect(await records()).toEqual([]);
    await capture.reset();
    await list(fakeShell({ exitCode: 2, stderr: "zq9error" }), {});
    const [span] = await spans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    expect((await records())[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
    expect(await exported()).not.toContain("zq9");
  });
});
