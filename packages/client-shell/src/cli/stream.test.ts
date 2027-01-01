/**
 * `stream()` of `defineCliTool()`: the lines of a command while it runs, with the telemetry of each other command of the
 * tool, and the input of the program through `shell.stream`.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createProcedure, createRegistry, invokePath } from "@procedures/client";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import * as z from "zod";
import { SHELL_TRACER_NAME } from "../command/trace.js";
import { shellModule } from "../module.js";
import { fakeShell } from "../testing.js";
import type { ShellStreamItem } from "../types.js";
import { CLI_TOOL_ATTRIBUTES, CLI_TOOL_DURATION, CLI_TOOL_SCOPE } from "./telemetry.js";
import { defineCliTool } from "./tool.js";

const SECRET = "s3cr3t-fixture";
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

const node = defineCliTool({ name: "node", resolve: () => process.execPath });

/** A program that writes each line of its input again, and then waits for a time. */
const ECHO = (waitMs: number): string => `
  let text = "";
  process.stdin.on("data", (data) => { text += data; });
  process.stdin.on("end", () => { process.stdout.write(text); setTimeout(() => process.exit(0), ${waitMs}); });
`;

/** The registry of a wrapper: one procedure that streams the lines of a real program. */
function wrapper(waitMs: number) {
  const lines = createProcedure()
    .path(["test", "lines"])
    .input(z.object({ text: z.string() }))
    .output(z.unknown())
    .meta({ description: "The lines of a program", args: [], shorts: {}, output: "json", streaming: true, calls: ["shell.stream"] })
    .handler(async function* ({ text }, ctx) {
      yield* node.stream(["-e", ECHO(waitMs)], { stdin: text, timeout: 20_000 }, ctx);
    })
    .build();
  return createRegistry(shellModule, { name: "test", procedures: [lines] });
}

/** This function calls the procedure of the wrapper and gives its stream. */
async function linesOf(text: string, waitMs: number): Promise<AsyncIterable<unknown>> {
  const output = await invokePath(["test", "lines"], { text }, { registry: wrapper(waitMs) });
  if (output.kind !== "stream") throw new Error("the procedure gave no stream");
  return output.items;
}

const commandSpans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === CLI_TOOL_SCOPE);

describe("stream of a CLI tool", () => {
  it("gives the input to the real program, and its lines and its exit to the reader", async () => {
    const items: unknown[] = [];
    for await (const item of await linesOf(`one\n${SECRET}\n`, 0)) items.push(item);
    expect(items).toEqual([
      { type: "stdout", line: "one" },
      { type: "stdout", line: SECRET },
      expect.objectContaining({ type: "exit", exitCode: 0 }),
    ]);

    const spans = await capture.spans();
    const [command] = await commandSpans();
    expect(command).toMatchObject({ name: "node", status: { code: SpanStatusCode.UNSET } });
    expect(command!.attributes[CLI_TOOL_ATTRIBUTES.exitCode]).toBe(0);
    // The process is in the trace of the command, and no input is in the telemetry
    const process = spans.find((span) => span.instrumentationScope.name === SHELL_TRACER_NAME);
    expect(process?.spanContext().traceId).toBe(command!.spanContext().traceId);
    expect(JSON.stringify(spans.map(({ name, attributes, status }) => ({ name, attributes, status })))).not.toContain(SECRET);
    expect((await capture.metricPoints()).filter((point) => point.name === CLI_TOOL_DURATION)).toHaveLength(1);
  });

  it("stops the program when the reader stops, and records the stop", async () => {
    const started = Date.now();
    for await (const item of await linesOf("one\n", 15_000)) {
      expect(item).toEqual({ type: "stdout", line: "one" });
      break;
    }
    expect(Date.now() - started).toBeLessThan(10_000);
    const [command] = await commandSpans();
    expect(command!.attributes[CLI_TOOL_ATTRIBUTES.errorType]).toBe("aborted");
  });

  it("ends the nested stream when the reader stops", async () => {
    let ended = false;
    const nested = async function* (): AsyncGenerator<unknown> {
      try {
        yield { type: "stdout", line: "one" };
        yield { type: "stdout", line: "two" };
      } finally {
        ended = true;
      }
    };
    for await (const _ of defineCliTool({ name: "tool" }).stream([], {}, { client: { stream: nested } as never })) break;
    expect(ended).toBe(true);
  });

  it("records a failed exit as a failure, and gives it to the reader", async () => {
    const shell = fakeShell({ exitCode: 3, stderr: SECRET });
    const items: ShellStreamItem[] = [];
    for await (const item of defineCliTool({ name: "tool" }).stream(["say"], { stdin: "x" }, { client: shell.client })) items.push(item);
    expect(items.at(-1)).toMatchObject({ type: "exit", exitCode: 3 });
    expect(shell.streams).toEqual([{ command: "tool", args: ["say"], stdin: "x" }]);
    const [command] = await commandSpans();
    expect(command!.status.code).toBe(SpanStatusCode.ERROR);
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === CLI_TOOL_SCOPE);
    expect(records).toHaveLength(1);
    expect(records[0]!.spanContext?.spanId).toBe(command!.spanContext().spanId);
    expect(JSON.stringify(records[0]!.attributes)).not.toContain(SECRET);
  });

  it("throws for a program that is not found and for a host that cannot stream, each with its failure", async () => {
    const missing = defineCliTool({ name: "tool", resolve: () => { throw Object.assign(new Error("no tool here"), { code: "ENOENT" }); } });
    await expect(missing.stream([], {}, { client: fakeShell().client }).next()).rejects.toThrow("no tool here");
    const { call } = fakeShell().client;
    await expect(defineCliTool({ name: "tool" }).stream([], {}, { client: { call } as never }).next()).rejects.toThrow("cannot stream");
    expect((await commandSpans()).map((span) => span.attributes[CLI_TOOL_ATTRIBUTES.errorType])).toEqual(["ENOENT", "TypeError"]);
  });
});
