/**
 * The start, the stop and the error text of a program: `runMain()`, the root span of a run and `errorText()`.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { context, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { ClientError, createProcedure, InvocationError, outputSchema, type AnyProcedure } from "@procedures/client";
import { createProcedureCli, type ProcedureCliOptions } from "./cli.js";
import { errorText } from "./error-text.js";
import type { Print } from "./format.js";
import { runMain, type MainProcess, type RunMainOptions } from "./main.js";
import type { StopSignal } from "./stop-signal.js";
import { CLI_KIT_SCOPE, CLI_RUN_DURATION, CLI_RUN_FAILED } from "./telemetry.js";

/** A word of the command line and of an error. No signal of the telemetry holds it. */
const SECRET = "s3cr3t-fixture";

type Handler = (input: { word?: string | undefined }, signal: AbortSignal | undefined) => unknown;

function procedure(path: string[], handler: Handler): AnyProcedure {
  return createProcedure()
    .path(path)
    .input(z.object({ word: z.string().optional() }))
    .output(outputSchema<unknown>())
    .meta({ description: path.join(" "), args: ["word"], output: "json" })
    .handler(async (input, ctx) => handler(input, ctx.signal))
    .build() as unknown as AnyProcedure;
}

/** This function gives a promise that ends with the abort of the signal. */
const aborted = (signal: AbortSignal | undefined): Promise<void> => new Promise((resolve) => signal?.addEventListener("abort", () => resolve(), { once: true }));

const fault = (): Error => new Error(`no answer for ${SECRET}`, { cause: Object.assign(new Error("connect refused"), { code: "ECONNREFUSED" }) });

function program(more: Record<string, Handler> = {}, options: Partial<ProcedureCliOptions> = {}) {
  const lines: string[] = [];
  const errors: string[] = [];
  const print: Print = {
    info: (text) => lines.push(text),
    success: (text) => lines.push(text),
    warning: (text) => errors.push(text),
    error: (text) => errors.push(text),
    table: () => undefined,
    spin: (text) => ({ stop: () => {}, succeed: () => {}, fail: () => {}, text }),
  };
  const handlers: Record<string, Handler> = {
    "job.run": ({ word }) => ({ word }),
    "job.throw": () => {
      throw fault();
    },
    "job.fail": () => ({ success: false, error: SECRET }),
    ...more,
  };
  const procedures = Object.entries(handlers).map(([path, handler]) => procedure(path.split("."), handler));
  const cli = createProcedureCli({ name: "tool", procedures, print, terminal: { stdinIsTTY: false, stdoutIsTTY: false, env: {} }, ...options });
  return { cli, print, lines, errors };
}

/** A process with no operating system: a test sends its signals, and reads the signals that end it. */
function fakeProcess(...argv: string[]) {
  const listeners = new Map<StopSignal, Set<() => void>>([
    ["SIGINT", new Set()],
    ["SIGTERM", new Set()],
  ]);
  const ends: StopSignal[] = [];
  const host: MainProcess = {
    argv: ["node", "tool", ...argv],
    pid: 1,
    exitCode: undefined,
    on: (signal, listener) => listeners.get(signal)!.add(listener),
    off: (signal, listener) => listeners.get(signal)!.delete(listener),
    kill: (_pid, signal) => ends.push(signal),
  };
  const count = (): number => [...listeners.values()].reduce((sum, set) => sum + set.size, 0);
  const send = (signal: StopSignal): void => [...listeners.get(signal)!].forEach((listener) => listener());
  return { host, ends, count, send };
}

/** A clock with no time: a test starts its timers. */
function fakeClock() {
  const timers: { ms: number; run: () => void }[] = [];
  const after = (ms: number, run: () => void): (() => void) => {
    const timer = { ms, run };
    timers.push(timer);
    return () => void timers.splice(timers.indexOf(timer) >>> 0, 1);
  };
  return { clock: { after }, timers };
}

describe("the text of an error", () => {
  it("has the code and each cause", async () => {
    const { cli, errors } = program();
    expect(await cli.run(["job", "throw"])).toBe(1);
    expect(errors).toEqual([`Error: no answer for ${SECRET}: connect refused (ECONNREFUSED)`]);
  });

  it("has the cause of an error in the middle of a stream, and the code and the flag of an error with a code", async () => {
    const coded = (): Error => Object.assign(new Error("The daemon stops"), { code: "UNAVAILABLE", retryable: true, cause: new Error("drain") });
    const { cli, lines, errors } = program({
      "job.stream": async function* () {
        yield 1;
        throw fault();
      },
      "job.coded": () => {
        throw coded();
      },
    });
    expect(await cli.run(["job", "stream"])).toBe(1);
    expect(lines).toEqual(["1"]);
    expect(await cli.run(["job", "coded"])).toBe(1);
    expect(errors).toEqual([`Error: no answer for ${SECRET}: connect refused (ECONNREFUSED)`, "Error: The daemon stops (UNAVAILABLE): drain\n  retryable: yes"]);
  });

  it("has the code and the retryable flag of an error of a remote call", async () => {
    const status = { type: "error", code: "UNAVAILABLE", message: "The daemon stops", retryable: true } as const;
    const { cli, errors } = program({}, { client: { call: async () => Promise.reject(new ClientError(status, "r1")) } });
    expect(await cli.run(["job", "run"])).toBe(1);
    expect(errors).toEqual(["Error: The daemon stops (UNAVAILABLE)\n  retryable: yes"]);
    expect(errorText(new InvocationError("FORBIDDEN", "No right", ["job", "run"]))).toBe("Error: No right (FORBIDDEN)\n  retryable: no");
  });

  it("does not throw for a value that is not an error", () => {
    const broken = Object.defineProperty({}, "retryable", { get: () => { throw new Error("no"); } });
    for (const value of [undefined, null, 7, "text", broken]) expect(errorText(value)).toMatch(/^Error: /);
  });
});

describe("the stop of a program", () => {
  it.each([["SIGINT", 130], ["SIGTERM", 143]] as const)("aborts the command at the first %s and gives the exit code %i", async (signal, exitCode) => {
    let reason: unknown;
    const { cli, errors } = program({
      "job.wait": async (_input, abort) => {
        send(signal);
        await aborted(abort);
        reason = abort?.reason;
        throw new Error("stopped in the middle");
      },
    });
    const { host, send, ends, count } = fakeProcess("job", "wait");
    const { clock } = fakeClock();
    expect(await runMain(cli, { process: host, clock })).toBe(exitCode);
    expect(host.exitCode).toBe(exitCode);
    expect(errors).toHaveLength(1);
    expect(count()).toBe(0);
    expect(ends).toEqual([]);
    if (reason !== undefined) expect(reason).toMatchObject({ signal, exitCode });
  });

  it("keeps the exit code 0 of a command that ends well after the signal", async () => {
    const stopped = { call: async (_method: unknown, _input: unknown, options?: { signal?: AbortSignal | undefined }) => (send("SIGTERM"), { stopped: options?.signal?.aborted }) };
    const { cli, lines } = program({}, { client: stopped });
    const { host, send } = fakeProcess("job", "run");
    expect(await runMain(cli, { process: host, clock: fakeClock().clock })).toBe(0);
    expect(JSON.parse(lines.join("\n"))).toEqual({ stopped: true });
  });

  it("gives a second signal, and the time limit after the first one, back to the process", async () => {
    for (const second of [true, false]) {
      let release = (): void => undefined;
      const { cli } = program({}, { client: { call: () => new Promise((resolve) => (release = () => resolve({}))) } });
      const { host, send, ends, count } = fakeProcess("job", "run");
      const { clock, timers } = fakeClock();
      const run = runMain(cli, { process: host, clock, stopMs: 250 });
      await new Promise((resolve) => setImmediate(resolve));
      send("SIGINT");
      expect([ends, count(), timers.map(({ ms }) => ms)]).toEqual([[], 2, [250]]);
      if (second) send("SIGTERM");
      else timers[0]!.run();
      expect([ends, count()]).toEqual([[second ? "SIGTERM" : "SIGINT"], 0]);
      release();
      await run;
    }
  });

  it("aborts with the signal of the caller, and then keeps the exit code of the command", async () => {
    const { cli } = program();
    const { host } = fakeProcess("job", "run");
    expect(await runMain(cli, { process: host, signal: AbortSignal.abort() })).toBe(1);
  });

  it("starts close after the run, and an error or a late close changes no exit code", async () => {
    const cases: { close: RunMainOptions["close"]; error: string[] }[] = [
      { close: () => undefined, error: [] },
      { close: () => Promise.reject(new Error("no collector")), error: ["Error: no collector"] },
      { close: () => new Promise(() => undefined), error: ["Error: The close of the program took more than 20 ms"] },
    ];
    for (const { close, error } of cases) {
      const { cli, print, lines, errors } = program();
      const { host } = fakeProcess("job", "run", "ok");
      const seen: number[] = [];
      const closed = (): void | Promise<void> => (seen.push(lines.length), close!());
      expect(await runMain(cli, { process: host, print, close: closed, closeMs: 20 })).toBe(0);
      expect([seen, errors, host.exitCode]).toEqual([[1], error, 0]);
    }
  });

  // Windows has no signals: there, a kill ends the process with no handler
  it.skipIf(process.platform === "win32")("stops a real process at SIGINT after its clean-up", async () => {
    // The addresses of the packages, because a script of `-e` resolves a name from the working folder
    const require = createRequire(import.meta.url);
    const packageUrl = (name: string): string => JSON.stringify(pathToFileURL(require.resolve(name)).href);
    // The source names the built files (`./x.js`). The hook gives the source file in their place, so the test needs no build of this package
    const script = `
      import { registerHooks } from "node:module";
      import * as z from ${packageUrl("zod")};
      import { createProcedure, outputSchema } from ${packageUrl("@procedures/client")};
      registerHooks({ resolve: (name, context, next) => next(name.startsWith("./") && context.parentURL.endsWith(".ts") ? name.replace(/\\.js$/, ".ts") : name, context) });
      const { createProcedureCli } = await import(${JSON.stringify(new URL("./cli.ts", import.meta.url).href)});
      const { runMain } = await import(${JSON.stringify(new URL("./main.ts", import.meta.url).href)});
      const wait = createProcedure().path(["wait"]).input(z.object({})).output(outputSchema()).meta({}).handler(async (_input, ctx) => {
        const alive = setInterval(() => {}, 1000);
        ctx.signal.addEventListener("abort", () => { clearInterval(alive); console.log("cleaned"); });
        console.log("ready");
        await new Promise(() => {});
      }).build();
      await runMain(createProcedureCli({ name: "tool", procedures: [wait] }), { argv: ["wait"], close: () => console.log("closed") });
    `;
    const child = spawn(process.execPath, ["--input-type=module", "-e", script], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stderr.on("data", (chunk: Buffer) => (err += chunk.toString()));
    child.stdout.on("data", (chunk: Buffer) => {
      out += chunk.toString();
      if (chunk.toString().includes("ready")) child.kill("SIGINT");
    });
    const [code, signal] = (await once(child, "close")) as [number | null, NodeJS.Signals | null];
    expect({ code, signal, out: out.trim().split("\n") }, err).toEqual({ code: 130, signal: null, out: ["ready", "cleaned", "closed"] });
    expect(err).toContain("Error: ");
  }, 30_000);
});

describe("the telemetry of a run", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  beforeEach(() => capture.reset());
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  const main = (cli: ReturnType<typeof program>["cli"], argv: string[], options: RunMainOptions = {}): Promise<number> => runMain(cli, { process: fakeProcess(...argv).host, ...options });
  const rootSpans = async () => (await capture.spans()).filter(({ instrumentationScope }) => instrumentationScope.name === CLI_KIT_SCOPE);

  it("gives one root span with the command and the exit code, and the span of the call is below it", async () => {
    let inner: string | undefined;
    const { cli } = program({ "job.trace": () => (inner = trace.getActiveSpan()?.spanContext().traceId) });
    expect(await main(cli, ["job", "trace", SECRET])).toBe(0);
    const [span, ...more] = await rootSpans();
    expect(more).toEqual([]);
    expect([span?.name, span?.kind, span?.status.code, span?.parentSpanContext]).toEqual(["tool", SpanKind.INTERNAL, SpanStatusCode.UNSET, undefined]);
    expect(span?.attributes).toEqual({ "process.executable.name": "tool", "cli.command": "job.trace", "process.exit.code": 0 });
    expect(inner).toBe(span?.spanContext().traceId);
    const points = (await capture.metricPoints()).filter(({ name }) => name === CLI_RUN_DURATION);
    expect(points.map(({ attributes }) => attributes)).toEqual([{ "process.executable.name": "tool" }]);
    expect(await capture.logRecords()).toEqual([]);
  });

  it("gives each failure the status ERROR, error.type and one log record with the trace link, and no text of a person", async () => {
    const cases: [string[], number, string][] = [
      [["job", "throw", SECRET], 1, "Error"],
      [["job", "fail"], 1, "FAILED_RESULT"],
      [["job", "run", `--${SECRET}`], 2, "USAGE"],
      [[SECRET], 2, "USAGE"],
    ];
    for (const [argv, exitCode, type] of cases) {
      await capture.reset();
      const { cli, errors } = program({}, { usageExitCode: 2 });
      expect(await main(cli, argv)).toBe(exitCode);
      const [span] = await rootSpans();
      expect([span?.status.code, span?.attributes["error.type"], span?.attributes["process.exit.code"]], argv[1]).toEqual([SpanStatusCode.ERROR, type, exitCode]);
      const points = (await capture.metricPoints()).filter(({ name }) => name === CLI_RUN_DURATION);
      expect(points.map(({ attributes }) => attributes["error.type"])).toEqual([type]);
      const records = (await capture.logRecords()).filter(({ eventName }) => eventName === CLI_RUN_FAILED);
      expect(records.map(({ attributes, spanContext }) => [attributes["error.type"], spanContext?.spanId])).toEqual([[type, span?.spanContext().spanId]]);
      expect(JSON.stringify([span?.name, span?.attributes, span?.events, span?.status, points, records.map(({ body, attributes }) => [body, attributes])])).not.toContain(SECRET);
      if (type === "Error") expect(errors[0]).toBe(`Error: no answer for ${SECRET}: connect refused (ECONNREFUSED)\n  trace: ${span?.spanContext().traceId}`);
    }
  });

  it("gives the exit code of the signal to the span of a run that a signal stopped", async () => {
    const { cli } = program({}, { client: { call: async () => (send("SIGINT"), Promise.reject(new Error("stopped"))) } });
    const { host, send } = fakeProcess("job", "run");
    expect(await runMain(cli, { process: host, clock: fakeClock().clock })).toBe(130);
    expect((await rootSpans()).map(({ attributes }) => attributes["process.exit.code"])).toEqual([130]);
  });

  it("gives no root span when the program runs inside a span of its host", async () => {
    const { cli } = program();
    await cli.run(["job", "run"]);
    await main(cli, ["job", "run"], { telemetry: false });
    expect(await rootSpans()).toEqual([]);
  });
});
