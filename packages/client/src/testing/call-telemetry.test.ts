/**
 * The gate of the telemetry suite `describeCallTelemetry`. The suite passes for a correct module, and it fails for each
 * fault that it looks for: a wrong error code, a private value in a span, a command outside the trace of the
 * call, and a private text that the input does not have.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { context, ROOT_CONTEXT, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createProcedure, createRegistry } from "../index.js";
import { describeCallTelemetry, type CallTelemetryCase, type CallTelemetryRunner } from "./index.js";

const COMMANDS = "test.commands";

/** A procedure `test.<name>` that takes a text and gives it back after `work` */
const procedure = (name: string, work: (text: string) => void) =>
  createProcedure()
    .path(["test", name])
    .input(z.object({ text: z.string() }))
    .output(z.string())
    .meta({ effects: { reads: [], writes: [] } })
    .handler(async ({ text }: { text: string }) => {
      work(text);
      return text;
    })
    .build();

const registry = createRegistry({
  name: "call-telemetry",
  procedures: [
    procedure("echo", () => undefined),
    procedure("leak", (text) => trace.getTracer("test.leak").startSpan("work", { attributes: { text } }).end()),
    procedure("command", () => trace.getTracer(COMMANDS).startSpan("tool run").end()),
    procedure("lost", () => trace.getTracer(COMMANDS).startSpan("tool run", {}, ROOT_CONTEXT).end()),
  ],
});

/** This function runs the suite with one case on a runner that keeps the test, and gives the failure of the test. */
async function failureOf(one: CallTelemetryCase): Promise<string | undefined> {
  const before: (() => void)[] = [];
  const after: (() => Promise<void>)[] = [];
  const tests: (() => Promise<void>)[] = [];
  const runner: CallTelemetryRunner = {
    describe: (_name, body) => body(),
    it: (_name, body) => void tests.push(body),
    beforeAll: (body) => void before.push(body),
    afterAll: (body) => void after.push(body),
    expect,
  };
  describeCallTelemetry(runner, {
    name: "test",
    registry,
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: COMMANDS,
    cases: [one],
  });
  for (const body of before) body();
  try {
    for (const body of tests) await body();
    return undefined;
  } catch (error) {
    return (error as Error).message;
  } finally {
    for (const body of after) await body();
  }
}

describe("the failures of the telemetry suite", () => {
  it("has no failure for a correct case", async () => {
    expect(await failureOf({ path: ["test", "echo"], input: { text: "zq-private" }, secret: "zq-private" })).toBeUndefined();
  });

  it("fails for a private value in a span", async () => {
    expect(await failureOf({ path: ["test", "leak"], input: { text: "zq-private" }, secret: "zq-private" })).toContain("zq-private");
  });

  it("fails for a private text that the input does not have", async () => {
    expect(await failureOf({ path: ["test", "echo"], input: { text: "a" }, secret: "zq-private" })).toContain("the input of the case must have the private text");
  });

  it("fails for a call that succeeds in place of its error, and for the opposite", async () => {
    expect(await failureOf({ path: ["test", "echo"], input: { text: "a" }, error: "VALIDATION_ERROR" })).toContain("the error code of test.echo");
    expect(await failureOf({ path: ["test", "echo"], input: { text: 1 } })).toContain("the error code of test.echo");
  });

  it("fails for a command outside the trace of the call, and for a command that did not run", async () => {
    expect(await failureOf({ path: ["test", "lost"], input: { text: "a" }, commands: ["tool run"] })).toContain("the trace of tool run");
    expect(await failureOf({ path: ["test", "echo"], input: { text: "a" }, commands: ["tool run"] })).toBeDefined();
  });

  it("fails for an output that the case refuses", async () => {
    expect(await failureOf({ path: ["test", "echo"], input: { text: "a" }, output: (output) => expect(output).toBe("b") })).toBeDefined();
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "a test module",
    registry: () => registry,
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: COMMANDS,
    cases: [
      { path: ["test", "echo"], input: { text: "zq-private" }, secret: "zq-private", output: (output) => expect(output).toBe("zq-private") },
      { path: ["test", "echo"], input: () => ({ text: 7 }), error: "VALIDATION_ERROR" },
      { path: ["test", "none"], input: {}, error: "NOT_FOUND" },
      { path: ["test", "command"], input: { text: "a" }, commands: ["tool run"] },
    ],
  },
);
