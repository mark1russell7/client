/**
 * The plain starters (`spawnProgram`, `spawnProgramSync`) and the process registry have the telemetry of a command: the trace
 * variables of the child, a span, a duration point and a log record. Before, only the three command forms had it.
 */

import type { ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { context, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  COMMAND_DURATION,
  COMMAND_SPAN_ATTRIBUTES,
  NO_FOLDER_CODE,
  ProcessRegistry,
  SHELL_TRACER_NAME,
  spawnProgram,
  spawnProgramSync,
  startCommandSpan,
} from "./index.js";
import { runCommand } from "./run.js";
import { tracedEnv } from "./trace.js";

const capture = captureTelemetry();
let unregister: () => void;
const host = { ...process.env };

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
});
beforeEach(() => {
  unregister = capture.register();
});
afterEach(async () => {
  unregister();
  await capture.reset();
  for (const name of ["TRACEPARENT", "TRACESTATE"]) {
    if (host[name] === undefined) delete process.env[name];
    else process.env[name] = host[name];
  }
});
afterAll(async () => {
  await capture.shutdown();
  context.disable();
});

/** A program that writes its two trace variables */
const TELLS = ["-e", "console.log(JSON.stringify([process.env.TRACEPARENT ?? null, process.env.TRACESTATE ?? null]))"];
const STATE_OF_HOST = "vendor=old";
const PARENT_OF_HOST = "00-11111111111111111111111111111111-2222222222222222-01";

const commandSpans = async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === SHELL_TRACER_NAME);
const points = async () => (await capture.metricPoints()).filter((point) => point.name === COMMAND_DURATION).map((point) => point.attributes);
const records = async () => (await capture.logRecords()).filter((record) => record.instrumentationScope.name === SHELL_TRACER_NAME);

async function stdoutText(child: ChildProcess): Promise<string> {
  let text = "";
  child.stdout!.on("data", (chunk: Buffer) => (text += chunk.toString()));
  await new Promise((resolve) => child.once("close", resolve));
  return text;
}

/** Each starter gives the output of the program. */
const starters: ReadonlyArray<{ starter: string; output: () => Promise<string> }> = [
  { starter: "spawnProgram", output: () => stdoutText(spawnProgram(process.execPath, TELLS, { stdio: ["ignore", "pipe", "ignore"] })) },
  {
    starter: "spawnProgram with a copy of the environment",
    output: () => stdoutText(spawnProgram(process.execPath, TELLS, { env: { ...process.env }, stdio: ["ignore", "pipe", "ignore"] })),
  },
  { starter: "spawnProgramSync", output: async () => spawnProgramSync(process.execPath, TELLS, { encoding: "utf8" }).stdout },
  {
    starter: "ProcessRegistry",
    async output() {
      const registry = new ProcessRegistry();
      const { id } = registry.start(process.execPath, { args: TELLS });
      await registry.exited(id);
      return registry.output(id);
    },
  },
];

describe.each(starters)("the telemetry of $starter", ({ output }) => {
  it("gives the child the span as its parent, and no trace state of the host", async () => {
    process.env["TRACEPARENT"] = PARENT_OF_HOST;
    process.env["TRACESTATE"] = STATE_OF_HOST;
    const [parent, state] = JSON.parse(await output()) as [string, string | null];
    const [span, ...more] = await commandSpans();
    expect(more).toEqual([]);
    expect(parent).toBe(`00-${span!.spanContext().traceId}-${span!.spanContext().spanId}-01`);
    expect(state).toBeNull();
  }, 20_000);

  it("gives one span and one duration point", async () => {
    await output();
    const [span] = await commandSpans();
    expect(span?.attributes).toMatchObject({ [COMMAND_SPAN_ATTRIBUTES.pid]: expect.any(Number) });
    expect(span?.status.code).toBe(SpanStatusCode.UNSET);
    expect(await points()).toEqual([{ [COMMAND_SPAN_ATTRIBUTES.executableName]: span!.attributes[COMMAND_SPAN_ATTRIBUTES.executableName] }]);
  }, 20_000);
});

describe("a program that the caller keeps", () => {
  it("has a log record at its end, in the trace of its start", async () => {
    const child = spawnProgram(process.execPath, ["-e", "process.exit(3)"], { stdio: "ignore" });
    await new Promise((resolve) => child.once("exit", resolve));
    const [span] = await commandSpans();
    const [record, ...more] = await records();
    expect(more).toEqual([]);
    expect(record?.attributes).toMatchObject({ [COMMAND_SPAN_ATTRIBUTES.exitCode]: 3, [COMMAND_SPAN_ATTRIBUTES.errorType]: "3" });
    expect(record?.spanContext?.spanId).toBe(span!.spanContext().spanId);
    expect(await points()).toMatchObject([{ [COMMAND_SPAN_ATTRIBUTES.errorType]: "3" }]);
  }, 20_000);

  it("tells a failed start in the span, the point and a record, with no folder", async () => {
    const folder = join(mkdtempSync(join(tmpdir(), "shell-starters-")), "secret-folder");
    const child = spawnProgram(process.execPath, ["-e", ""], { cwd: folder, stdio: "ignore" });
    const error = await new Promise<NodeJS.ErrnoException>((resolve) => child.once("error", resolve));
    rmSync(dirname(folder), { recursive: true, force: true });
    expect(error.code).toBe(NO_FOLDER_CODE);
    const [span] = await commandSpans();
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR, message: "The working folder does not exist, or it is no folder" });
    expect(await points()).toMatchObject([{ [COMMAND_SPAN_ATTRIBUTES.errorType]: NO_FOLDER_CODE }]);
    const written = await records();
    expect(written).toHaveLength(1);
    expect(JSON.stringify([span?.attributes, span?.status, written[0]?.body, written[0]?.attributes])).not.toContain("secret-folder");
  });

  it("gives the sync form the cause of a failed start and of a time limit", async () => {
    expect(spawnProgramSync("no-such-program-of-the-tests", []).error).toMatchObject({ code: "ENOENT" });
    const cwd = join(tmpdir(), "no-such-folder-of-the-shell-tests");
    expect(spawnProgramSync(process.execPath, ["-e", ""], { cwd }).error).toMatchObject({ code: NO_FOLDER_CODE });
    spawnProgramSync(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { timeout: 200 });
    const types = (await points()).map((point) => point[COMMAND_SPAN_ATTRIBUTES.errorType]);
    expect(types).toEqual(["ENOENT", NO_FOLDER_CODE, "timeout"]);
  }, 20_000);

  it("names a working folder that is a file in each form of the start", async () => {
    const folder = mkdtempSync(join(tmpdir(), "shell-start-"));
    const file = join(folder, "file");
    writeFileSync(file, "");
    try {
      // POSIX throws the error from `spawn`, and Windows gives it as an event
      const start = new Promise((_resolve, reject) => spawnProgram(process.execPath, ["-e", ""], { cwd: file, stdio: "ignore" }).once("error", reject));
      await expect(start).rejects.toMatchObject({ code: NO_FOLDER_CODE, path: file });
      expect(spawnProgramSync(process.execPath, ["-e", ""], { cwd: file }).error).toMatchObject({ code: NO_FOLDER_CODE, path: file });
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("makes no second span when the caller has one", async () => {
    const span = startCommandSpan("tool");
    const child = spawnProgram(process.execPath, ["-e", ""], { span, stdio: "ignore" });
    const code = await new Promise<number | null>((resolve) => child.once("exit", resolve));
    span.end({ code });
    expect((await commandSpans()).map((each) => each.name)).toEqual(["tool"]);
    expect(await points()).toHaveLength(1);
  }, 20_000);
});

describe("tracedEnv", () => {
  it("replaces the trace of the host, and keeps a parent that the caller chose", () => {
    const own = { TRACEPARENT: "00-33333333333333333333333333333333-4444444444444444-01" };
    process.env["TRACEPARENT"] = PARENT_OF_HOST;
    process.env["TRACESTATE"] = STATE_OF_HOST;
    expect(tracedEnv({ ...process.env }, own)).toMatchObject({ ...own, TRACESTATE: undefined });
    const chosen = { TRACEPARENT: "00-55555555555555555555555555555555-6666666666666666-01", TRACESTATE: "a=1" };
    expect(tracedEnv(chosen, own)).toBe(chosen);
    expect(tracedEnv(undefined, {})).toBeUndefined();
  });

  it("removes the trace state of the host for a parent that the caller chose, with a span and with no span", async () => {
    process.env["TRACEPARENT"] = PARENT_OF_HOST;
    process.env["TRACESTATE"] = STATE_OF_HOST;
    const TRACEPARENT = "00-55555555555555555555555555555555-6666666666666666-01";
    expect(tracedEnv({ TRACEPARENT }, {})).toStrictEqual({ TRACEPARENT, TRACESTATE: undefined });
    // A copy of the environment of the host has the state of the host, which is no choice of the caller
    const copy = { ...process.env, TRACEPARENT };
    expect(JSON.parse(spawnProgramSync(process.execPath, TELLS, { env: copy, encoding: "utf8" }).stdout)).toEqual([TRACEPARENT, null]);
    // A new parent in the trace of the host keeps the state of that trace
    const next = { TRACEPARENT: PARENT_OF_HOST.replace("2222222222222222", "7777777777777777"), TRACESTATE: STATE_OF_HOST };
    expect(tracedEnv(next, {})).toBe(next);
    const tell = async () => JSON.parse((await runCommand(process.execPath, { args: TELLS, env: { TRACEPARENT } })).stdout) as unknown;
    expect(await tell()).toEqual([TRACEPARENT, null]);
    unregister();
    expect(await tell()).toEqual([TRACEPARENT, null]);
  }, 20_000);
});

describe("a start of the registry that fails", () => {
  it("tells its reason to a caller that waits for the output", async () => {
    const registry = new ProcessRegistry();
    const { id, status } = registry.start("no-such-program-of-the-tests");
    expect(status).toBe("error");
    await expect(registry.waitFor(id, /ready/)).rejects.toThrow("exited (spawn no-such-program-of-the-tests ENOENT)");
  });

  it("has the status error at once, and the reason in the record", async () => {
    const registry = new ProcessRegistry();
    for (const [command, args, error] of [
      ["no-such-program-of-the-tests", [], /ENOENT/],
      [process.execPath, ["a\0b"], /null bytes/],
    ] as const) {
      const started = registry.start(command, { args: [...args] });
      expect(started.status).toBe("error");
      const end = await registry.exited(started.id);
      expect(end).toMatchObject({ status: "error", error: expect.stringMatching(error) });
      expect(await registry.stop(started.id)).toMatchObject({ stopped: false });
    }
  });
});
