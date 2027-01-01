/**
 * The span of a command: one span for each program that `runCommand` and `streamCommand` start,
 * with the program name, its subcommand, the process id and the exit code. The span of a failure has the
 * first line of the error output, with no known secret. The span holds no other argument. The child gets `TRACEPARENT` and `TRACESTATE` of the span.
 */

import { Writable } from "node:stream";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { context, createTraceState, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace, TraceFlags, type Context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { shellExec, shellRun, shellStream } from "../procedures/shell/index.js";
import { ShellExecInputSchema, ShellRunInputSchema, ShellStreamInputSchema } from "../types.js";
import { execProgram } from "./exec.js";
import { runCommand } from "./run.js";
import { streamCommand } from "./stream.js";
import { COMMAND_SPAN_ATTRIBUTES, SHELL_TRACER_NAME, commandErrorType, executableName, traceEnv } from "./trace.js";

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

  it("names the subcommand, and no other argument", async () => {
    await runCommand("git", { args: ["-C", process.cwd(), "-c", `x.token=${SECRET}`, "check-ref-format", "refs/heads/a"] });
    // For a word that is no command, git lists each of its programs to suggest one. On a Windows runner the first listing
    // took 2 s, and the start of git 0.03 s. With it, this test took 1.5 s to more than 5 s. `never` keeps git from the listing.
    const { stderr } = await runCommand("git", { args: ["-c", "help.autocorrect=never", "check-ref-formats", SECRET] });
    expect(stderr.trim().split("\n")).toHaveLength(1); // A suggestion is more lines: git made the listing
    const [known, unknown] = await commandSpans();
    expect(known!.name).toBe("git check-ref-format");
    expect(known!.attributes[COMMAND_SPAN_ATTRIBUTES.executableName]).toBe("git");
    expect(known!.attributes[COMMAND_SPAN_ATTRIBUTES.operation]).toBe("check-ref-format");
    // The word is no command of git
    expect(unknown!.name).toBe("git");
    expect(unknown!.attributes[COMMAND_SPAN_ATTRIBUTES.operation]).toBeUndefined();
    for (const span of [known!, unknown!]) expect(exported(span)).not.toContain(SECRET);
  });

  it("takes the operation of the input of shell.run and shell.stream", async () => {
    await shellRun(ShellRunInputSchema.parse({ command: process.execPath, args: ["-e", ""], operation: "probe" }));
    for await (const item of shellStream(ShellStreamInputSchema.parse({ command: process.execPath, args: ["-e", ""], operation: "watch" }))) expect(item).toBeDefined();
    expect((await commandSpans()).map((span) => span.attributes[COMMAND_SPAN_ATTRIBUTES.operation])).toEqual(["probe", "watch"]);
  });

  it.each(["", "fetch branch user-4711 for ticket 99", "x".repeat(65), "a\nb"])("does not use the operation %j, which is no short name", async (operation) => {
    await runCommand("git", { args: ["check-ref-format", "refs/heads/a"], operation });
    expect((await commandSpans()).map((span) => span.name)).toEqual(["git check-ref-format"]);
  });

  it("takes the operation of the caller, for a program with no list and for a known one", async () => {
    await runCommand(process.execPath, { args: ["-e", ""], operation: "probe" });
    await runCommand("git", { args: ["check-ref-format", "refs/heads/a"], operation: "check" });
    const spans = await commandSpans();
    expect(spans.map((span) => span.attributes[COMMAND_SPAN_ATTRIBUTES.operation])).toEqual(["probe", "check"]);
    expect(spans.map((span) => span.name)).toEqual([`${executableName(process.execPath)} probe`, "git check"]);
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

describe("the span of a stopped command", () => {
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

  /** This function runs a Node program with `onTerm` as its handler of SIGTERM, and it aborts the command when the program is ready. */
  const abortWhenReady = async (onTerm: string): Promise<ReadableSpan> => {
    const abort = new AbortController();
    const stdoutTo = new Writable({
      write(_chunk, _encoding, done) {
        abort.abort();
        done();
      },
    });
    const script = `process.on("SIGTERM", () => { ${onTerm} }); setInterval(() => {}, 1000); console.log("ready")`;
    await runCommand(process.execPath, { args: ["-e", script], signal: abort.signal, killGraceMs: onTerm === "" ? 0 : undefined, stdoutTo });
    const [span] = await commandSpans();
    return span!;
  };

  it.skipIf(process.platform === "win32")("is an error with the cause of the stop, also when the program exits with 0 after SIGTERM", async () => {
    const span = await abortWhenReady("process.exit(0)");
    expect(span.attributes).toMatchObject({
      [COMMAND_SPAN_ATTRIBUTES.errorType]: "aborted",
      [COMMAND_SPAN_ATTRIBUTES.exitCode]: 0,
      [COMMAND_SPAN_ATTRIBUTES.signal]: "SIGTERM",
    });
    expect(span.status.code).toBe(SpanStatusCode.ERROR);
  });

  it.skipIf(process.platform === "win32")("has SIGKILL for a program that ignored SIGTERM", async () => {
    const span = await abortWhenReady("");
    expect(span.attributes).toMatchObject({ [COMMAND_SPAN_ATTRIBUTES.errorType]: "aborted", [COMMAND_SPAN_ATTRIBUTES.signal]: "SIGKILL" });
    expect(span.attributes[COMMAND_SPAN_ATTRIBUTES.exitCode]).toBeUndefined();
  });

  it("tells the output limit of execProgram and of runCommand", async () => {
    const args = ["-e", "process.stdout.write('x'.repeat(100)); setInterval(() => {}, 1000)"];
    await expect(execProgram(process.execPath, args, { maxBuffer: 10 })).rejects.toMatchObject({ killed: true });
    await runCommand(process.execPath, { args, maxOutputBytes: 10, onLimit: "stop" });
    const spans = await commandSpans();
    expect(spans.map((span) => span.attributes[COMMAND_SPAN_ATTRIBUTES.errorType])).toEqual(["output_limit", "output_limit"]);
  });

  it("is made for execProgram too, and a success has no error", async () => {
    await execProgram(process.execPath, argsOf(0));
    const spans = await commandSpans();
    expect(spans).toHaveLength(1);
    expect(spans[0]!.name).toBe(NODE);
    expect(spans[0]!.attributes[COMMAND_SPAN_ATTRIBUTES.exitCode]).toBe(0);
    expect(spans[0]!.status.code).toBe(SpanStatusCode.UNSET);
    expect(exported(spans[0]!)).not.toContain(SECRET);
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
    expect(traceEnv(span)).toStrictEqual({ TRACEPARENT: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-00", TRACESTATE: undefined });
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
    expect(commandErrorType({ code: null, timedOut: true, startError: { code: "ERR_NO_END" } })).toBe("timeout");
    expect(commandErrorType({ code: 1, aborted: true })).toBe("aborted");
    expect(commandErrorType({ code: null, startError: Object.assign(new Error("spawn x ENOENT"), { code: "ENOENT" }) })).toBe("ENOENT");
    expect(commandErrorType({ code: null, startError: new Error("no code") })).toBe("_OTHER");
  });
});
