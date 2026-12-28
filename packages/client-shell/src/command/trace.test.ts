/**
 * The span of a command: one span for each program that `runCommand` and `streamCommand` start,
 * with the program name, its subcommand, the process id and the exit code. The span of a failure has the
 * first line of the error output, with no known secret. The span holds no other argument. The child gets `TRACEPARENT` and `TRACESTATE` of the span.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { context, createTraceState, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace, TraceFlags, type Context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { shellExec, shellRun, shellStream } from "../procedures/shell/index.js";
import { ShellExecInputSchema, ShellRunInputSchema, ShellStreamInputSchema } from "../types.js";
import { runCommand } from "./run.js";
import { streamCommand } from "./stream.js";
import { COMMAND_SPAN_ATTRIBUTES, SHELL_TRACER_NAME, commandErrorType, executableName, traceEnv } from "./trace.js";

// Each test starts real programs, and it reads the span, not the time. The first start of git on a Windows runner can take more than the 5 s of the default.
vi.setConfig({ testTimeout: 30_000 });

/** The secret of the fixture. No span may hold it. */
const SECRET = "s3cr3t-fixture";

/** A Node program that prints its trace variables and its arguments as JSON, then exits with its first argument. */
const PRINT_ENV = [
  "process.stdout.write(JSON.stringify({ traceparent: process.env.TRACEPARENT ?? null, tracestate: process.env.TRACESTATE ?? null, argv: process.argv.slice(1) }));",
  "process.exitCode = Number(process.argv[1] ?? 0);",
].join("\n");

/** The arguments of the program: the exit code, then the secret. */
const argsOf = (exitCode: number): string[] => ["-e", PRINT_ENV, "--", String(exitCode), `--token=${SECRET}`];

interface Printed {
  readonly traceparent: string | null;
  readonly tracestate: string | null;
  readonly argv: readonly string[];
}

const capture = captureTelemetry();
const NODE = executableName(process.execPath);

/** A parent span context of a remote caller, with a trace state */
const remoteParent = (): Context =>
  trace.setSpanContext(ROOT_CONTEXT, {
    traceId: "0af7651916cd43dd8448eb211c80319c",
    spanId: "b7ad6b7169203331",
    traceFlags: TraceFlags.SAMPLED,
    isRemote: true,
    traceState: createTraceState("vendor=value"),
  });

/** This function gives the text of each part of a span that an exporter sends: name, attributes, events, links and status. */
const exported = (span: ReadableSpan): string =>
  JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, links: span.links, status: span.status, resource: span.resource.attributes });

const commandSpans = async (): Promise<ReadableSpan[]> => (await capture.spans()).filter((span) => span.instrumentationScope.name === SHELL_TRACER_NAME);

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
});

afterAll(async () => {
  await capture.shutdown();
  context.disable();
});

describe("the span of a command, with an SDK", () => {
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

  it("is a child of the active span, with the program name, the process id and the exit code", async () => {
    const tracer = trace.getTracer("test");
    const parent = tracer.startSpan("handler");
    const result = await context.with(trace.setSpan(context.active(), parent), () => runCommand(process.execPath, { args: argsOf(0) }));
    parent.end();
    expect(result.exitCode).toBe(0);

    const [span] = await commandSpans();
    expect(await commandSpans()).toHaveLength(1);
    expect(span!.name).toBe(NODE);
    expect(span!.kind).toBe(SpanKind.INTERNAL);
    expect(span!.parentSpanContext?.spanId).toBe(parent.spanContext().spanId);
    expect(span!.spanContext().traceId).toBe(parent.spanContext().traceId);
    expect(span!.attributes[COMMAND_SPAN_ATTRIBUTES.executableName]).toBe(NODE);
    expect(span!.attributes[COMMAND_SPAN_ATTRIBUTES.exitCode]).toBe(0);
    expect(typeof span!.attributes[COMMAND_SPAN_ATTRIBUTES.pid]).toBe("number");
    expect(span!.status.code).toBe(SpanStatusCode.UNSET);
  });

  it("gives the child TRACEPARENT and TRACESTATE of its span", async () => {
    const result = await context.with(remoteParent(), () => runCommand(process.execPath, { args: argsOf(0) }));
    const printed = JSON.parse(result.stdout) as Printed;
    const [span] = await commandSpans();
    const own = span!.spanContext();
    expect(own.traceId).toBe("0af7651916cd43dd8448eb211c80319c");
    expect(printed.traceparent).toBe(`00-${own.traceId}-${own.spanId}-01`);
    expect(printed.tracestate).toBe("vendor=value");
  });

  it("keeps a TRACEPARENT of the option env", async () => {
    const given = "00-11111111111111111111111111111111-2222222222222222-01";
    const result = await runCommand(process.execPath, { args: argsOf(0), env: { TRACEPARENT: given } });
    expect((JSON.parse(result.stdout) as Printed).traceparent).toBe(given);
  });

  it("holds no argument in a span of a success or a failure", async () => {
    const ok = await context.with(remoteParent(), () => runCommand(process.execPath, { args: argsOf(0) }));
    const failed = await context.with(remoteParent(), () => runCommand(process.execPath, { args: argsOf(3) }));
    // The child got the secret, so the check below is not empty
    expect((JSON.parse(ok.stdout) as Printed).argv).toContain(`--token=${SECRET}`);
    expect(failed.exitCode).toBe(3);
    const spans = await commandSpans();
    expect(spans).toHaveLength(2);
    for (const span of spans) {
      expect(exported(span)).not.toContain(SECRET);
      expect(exported(span)).not.toContain("--token");
    }
  });

  it("gives a failed exit the status of an error, with the exit code as error.type", async () => {
    const result = await runCommand(process.execPath, { args: argsOf(3) });
    expect(result.exitCode).toBe(3);
    const [span] = await commandSpans();
    expect(span!.status).toEqual({ code: SpanStatusCode.ERROR });
    expect(span!.attributes[COMMAND_SPAN_ATTRIBUTES.exitCode]).toBe(3);
    expect(span!.attributes[COMMAND_SPAN_ATTRIBUTES.errorType]).toBe("3");
  });

  it("gives an exit code that is an answer no error, and the result stays the same", async () => {
    const seen: number[] = [];
    const result = await runCommand(process.execPath, { args: argsOf(3), isAnswer: ({ exitCode }) => seen.push(exitCode) === 1 });
    expect([result.exitCode, result.success, seen]).toEqual([3, false, [3]]);
    const [span] = await commandSpans();
    expect(span!.status.code).toBe(SpanStatusCode.UNSET);
    expect(span!.attributes[COMMAND_SPAN_ATTRIBUTES.exitCode]).toBe(3);
    expect(span!.attributes[COMMAND_SPAN_ATTRIBUTES.errorType]).toBeUndefined();
  });

  it("asks about an answer only for an exit code that is not 0, and a throw of the question is a fault", async () => {
    let asked = 0;
    const isAnswer = (): boolean => {
      asked++;
      throw new Error("no rule");
    };
    await runCommand(process.execPath, { args: argsOf(0), isAnswer });
    await runCommand("no-such-program-of-the-trace-test", { isAnswer });
    await runCommand(process.execPath, { args: ["-e", "setInterval(() => {}, 1000)"], timeout: 100, isAnswer });
    expect(asked).toBe(0);
    expect((await runCommand(process.execPath, { args: argsOf(3), isAnswer })).exitCode).toBe(3);
    expect(asked).toBe(1);
    expect((await commandSpans()).map((span) => span.attributes[COMMAND_SPAN_ATTRIBUTES.errorType])).toEqual([undefined, "ENOENT", "timeout", "3"]);
  });

  it("gives a program that does not start the code of its start error, and no exit code", async () => {
    const result = await runCommand("no-such-program-of-the-trace-test", { args: [`--token=${SECRET}`] });
    expect(result.success).toBe(false);
    const [span] = await commandSpans();
    expect(span!.name).toBe("no-such-program-of-the-trace-test");
    expect(span!.attributes[COMMAND_SPAN_ATTRIBUTES.errorType]).toBe("ENOENT");
    expect(span!.status.message).toBe("spawn no-such-program-of-the-trace-test ENOENT");
    expect(span!.attributes[COMMAND_SPAN_ATTRIBUTES.exitCode]).toBeUndefined();
    expect(span!.status.code).toBe(SpanStatusCode.ERROR);
    expect(exported(span!)).not.toContain(SECRET);
  });

  // A measurement for one run: the next commit takes it out
  it("MEASURE git", async () => {
    const known = ["check-ref-format", "refs/heads/a"];
    const cases: [string, string[]][] = [
      ["known 1", known],
      ["known 2", known],
      ["unknown 1", [SECRET]],
      ["unknown 2", [SECRET]],
      ["unknown 3", [SECRET]],
      ["never 1", ["-c", "help.autocorrect=never", SECRET]],
      ["never 2", ["-c", "help.autocorrect=never", SECRET]],
    ];
    const lines: string[] = [];
    for (const [name, args] of cases) {
      const start = performance.now();
      await runCommand("git", { args });
      lines.push(`MEASURE ${name}: ${Math.round(performance.now() - start)} ms`);
    }
    (await import("node:fs")).writeSync(1, `\n${lines.join("\n")}\n`);
  });

  it("names the subcommand, and no other argument", async () => {
    await runCommand("git", { args: ["-C", process.cwd(), "-c", `x.token=${SECRET}`, "check-ref-format", "refs/heads/a"] });
    await runCommand("git", { args: [SECRET] });
    const [known, unknown] = await commandSpans();
    expect(known!.name).toBe("git check-ref-format");
    expect(known!.attributes[COMMAND_SPAN_ATTRIBUTES.executableName]).toBe("git");
    expect(known!.attributes[COMMAND_SPAN_ATTRIBUTES.operation]).toBe("check-ref-format");
    // The word is no command of git, and git writes it to its error output. This word has the form of no secret, so it stays in the words
    expect(unknown!.name).toBe("git");
    expect(unknown!.attributes[COMMAND_SPAN_ATTRIBUTES.operation]).toBeUndefined();
    expect(exported(known!)).not.toContain(SECRET);
  });

  it("gives a failure the first line of its error output, with the known secrets removed", async () => {
    const script = `console.error("fatal: no login with " + process.argv.at(-1) + "\\nhint: more"); process.exit(128)`;
    const args = ["-e", script, "--", "--token", SECRET];
    expect((await runCommand(process.execPath, { args })).stderr).toContain(SECRET);
    for await (const item of streamCommand(process.execPath, { args })) expect(item).toBeDefined();
    const spans = await commandSpans();
    expect(spans.map((span) => span.status)).toEqual(Array.from({ length: 2 }, () => ({ code: SpanStatusCode.ERROR, message: "fatal: no login with [secret]" })));
    for (const span of spans) expect(exported(span)).not.toContain(SECRET);
  });

  it("gives a success with an error output no words", async () => {
    await runCommand(process.execPath, { args: ["-e", "console.error('a warning')"] });
    expect((await commandSpans())[0]!.status).toEqual({ code: SpanStatusCode.UNSET });
  });

  it("gives the exit codes of answerExitCodes no error, in a run and in a stream, and the result stays the same", async () => {
    const run = (code: number) => runCommand(process.execPath, { args: argsOf(code), answerExitCodes: [1, 3] });
    expect(await run(3)).toMatchObject({ exitCode: 3, success: false });
    await run(4);
    for (const code of [3, 4]) for await (const item of streamCommand(process.execPath, { args: argsOf(code), answerExitCodes: [1, 3] })) if (item.type === "exit") expect(item.exitCode).toBe(code);
    // A time limit is a fault, also with the exit code that taskkill gives on Windows
    await runCommand(process.execPath, { args: ["-e", "setInterval(() => {}, 1000)"], timeout: 100, answerExitCodes: [1] });
    const spans = await commandSpans();
    expect(spans.map((span) => [span.status.code, span.attributes[COMMAND_SPAN_ATTRIBUTES.errorType]])).toEqual([
      [SpanStatusCode.UNSET, undefined],
      [SpanStatusCode.ERROR, "4"],
      [SpanStatusCode.UNSET, undefined],
      [SpanStatusCode.ERROR, "4"],
      [SpanStatusCode.ERROR, "timeout"],
    ]);
  });

  it("takes the answer codes of the input of each procedure", async () => {
    const line = `"${process.execPath}" -e "process.exit(3)"`;
    await shellRun(ShellRunInputSchema.parse({ command: process.execPath, args: argsOf(3), answerExitCodes: [3] }));
    await shellExec(ShellExecInputSchema.parse({ command: line, answerExitCodes: [3] }));
    for await (const item of shellStream(ShellStreamInputSchema.parse({ command: process.execPath, args: argsOf(3), answerExitCodes: [3] }))) expect(item).toBeDefined();
    const spans = await commandSpans();
    expect(spans.map((span) => [span.attributes[COMMAND_SPAN_ATTRIBUTES.exitCode], span.status.code])).toEqual(Array.from({ length: 3 }, () => [3, SpanStatusCode.UNSET]));
  });

  it("makes one span for a stream, with its exit code and the trace variables", async () => {
    const lines: string[] = [];
    await context.with(remoteParent(), async () => {
      for await (const item of streamCommand(process.execPath, { args: argsOf(0) })) if (item.type === "stdout") lines.push(item.line);
    });
    const [span] = await commandSpans();
    expect(await commandSpans()).toHaveLength(1);
    expect(span!.attributes[COMMAND_SPAN_ATTRIBUTES.exitCode]).toBe(0);
    const own = span!.spanContext();
    expect((JSON.parse(lines.join("")) as Printed).traceparent).toBe(`00-${own.traceId}-${own.spanId}-01`);
    expect(exported(span!)).not.toContain(SECRET);
  });
});

describe("a command with no SDK", () => {
  it("makes no span, and gives the child the context of the active span", async () => {
    const result = await context.with(remoteParent(), () => runCommand(process.execPath, { args: argsOf(0) }));
    expect((JSON.parse(result.stdout) as Printed).traceparent).toBe("00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01");
    expect(await commandSpans()).toHaveLength(0);
  });

  it("adds no trace variable when no span is active", async () => {
    // Only the variables of env go to the child, so a TRACEPARENT of the host cannot reach it
    const result = await runCommand(process.execPath, { args: argsOf(0), env: {}, inheritEnv: false });
    expect(JSON.parse(result.stdout) as Printed).toMatchObject({ traceparent: null, tracestate: null });
  });
});

describe("the parts of the span", () => {
  it("gives the base name of a program, with no folder", () => {
    expect(executableName("git")).toBe("git");
    expect(executableName("/usr/bin/git")).toBe("git");
    expect(executableName("C:\\Program Files\\nodejs\\node.exe")).toBe("node.exe");
  });

  it("gives the W3C variables of a span context", () => {
    const span = { traceId: "0af7651916cd43dd8448eb211c80319c", spanId: "b7ad6b7169203331", traceFlags: TraceFlags.NONE };
    expect(traceEnv(span)).toEqual({ TRACEPARENT: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-00" });
    expect(traceEnv({ ...span, traceState: createTraceState("a=1,b=2") })).toEqual({
      TRACEPARENT: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-00",
      TRACESTATE: "a=1,b=2",
    });
  });

  it("gives error.type for each end of a command", () => {
    expect(commandErrorType({ code: 0 })).toBeUndefined();
    expect(commandErrorType({ code: 2 })).toBe("2");
    expect(commandErrorType({ code: null, signal: "SIGKILL" })).toBe("SIGKILL");
    expect(commandErrorType({ code: null })).toBe("_OTHER");
    expect(commandErrorType({ code: null, timedOut: true })).toBe("timeout");
    expect(commandErrorType({ code: 1, aborted: true })).toBe("aborted");
    expect(commandErrorType({ code: null, startError: Object.assign(new Error("spawn x ENOENT"), { code: "ENOENT" }) })).toBe("ENOENT");
    expect(commandErrorType({ code: null, startError: new Error("no code") })).toBe("_OTHER");
  });
});
