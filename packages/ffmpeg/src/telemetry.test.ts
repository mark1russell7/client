/**
 * The telemetry of the `ffmpeg` and `ffprobe` runs, with the fake shell. Each run gives a span and,
 * for a failure, a log record. No file, filter or output goes into the telemetry.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { createFfmpegModule } from "./module.js";

const module = createFfmpegModule({ ffmpeg: "/usr/bin/ffmpeg", ffprobe: "/usr/bin/ffprobe" });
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

async function call(shell: FakeShell, path: ProcedurePath, input: unknown): Promise<unknown> {
  try {
    return outputValue(await invokePath(path, input, { registry: createRegistry(shell.module, module) }));
  } catch (error) {
    return error;
  }
}

const spans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === CLI_TOOL_SCOPE);
const exported = async (): Promise<string> =>
  JSON.stringify({
    spans: (await capture.spans()).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
    records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes })),
    points: await capture.metricPoints(),
  });

describe("the telemetry of ffmpeg", () => {
  it("gives each run a span with its program and operation, with no file or filter", async () => {
    await call(fakeShell({}), ["ffmpeg", "convert"], { inputs: [{ file: "zq9in.png" }], videoFilter: "zq9filter", output: "zq9out.gif" });
    await call(fakeShell({ stdout: '{"format":{"format_name":"gif"},"streams":[]}' }), ["ffmpeg", "probe"], { file: "zq9in.png" });
    await call(fakeShell({ stdout: "ffmpeg version 7\n" }), ["ffmpeg", "version"], {});
    expect((await spans()).map((span) => span.name)).toEqual(["ffmpeg convert", "ffprobe probe", "ffmpeg version"]);
    expect(await exported()).not.toContain("zq9");
  });

  it("gives a failed conversion an error span and a log record in its trace", async () => {
    await call(fakeShell({ exitCode: 1, stderr: "zq9error" }), ["ffmpeg", "convert"], { inputs: [{ file: "a.png" }], output: "b.gif" });
    const [span] = await spans();
    expect(span?.status.code).toBe(SpanStatusCode.ERROR);
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE);
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
    expect(await exported()).not.toContain("zq9");
  });
});
