/**
 * The span and the metric of a command, for each function of this package that starts a program, with an SDK of OpenTelemetry.
 *
 * - Each command that starts a program is one span. Its name is the name of the program and its subcommand,
 *   for example `git status`. Its parent is the active span, for example the span of a procedure call.
 * - The subcommand comes from a closed list of each program (`subcommand.ts`). Without one, the name is the program.
 * - The span has the program name (`process.executable.name`), the subcommand (`procedure.cli.operation`), the
 *   process id (`process.pid`) and the exit code (`process.exit.code`).
 * - The span tells how the command ended: `error.type` has the cause of a stop (`timeout`, `aborted`), also when the program
 *   then exited with 0, and `shell.command.signal` has the signal that ended the program.
 * - The span of a failure has the status `ERROR`. Its message is the first line of the error output, with the known
 *   secrets removed (`failure-words.ts`).
 * - The span does not have the list of the arguments, the environment, the working folder or the standard output: an
 *   argument can hold a secret. The conventions also tell that `process.command_args` is not a default.
 * - The child gets the variables `TRACEPARENT` and `TRACESTATE` of the span. Thus a program that
 *   reads them continues the trace. A variable of the option `env` wins over them. A span with no trace state removes the
 *   `TRACESTATE` of the host from the child, because that state is of another trace.
 * - Each command is one point of the histogram `shell.command.duration`, in seconds. The count of the points gives the rate,
 *   and the points with `error.type` give the errors. A point has the program name and the subcommand, and no process id.
 * - A program that its caller keeps (`spawnProgram`, `processes`) has a span of its start. Its end is one point of the
 *   histogram and one log record with the trace link.
 * - With no SDK, the helpers make no span. The child gets the context of the active span, when it has one.
 */

import type { ChildProcess } from "node:child_process";
import { errorMonitor } from "node:events";
import { context, isSpanContextValid, SpanKind, SpanStatusCode, trace, type Span, type SpanContext } from "@opentelemetry/api";
import { diagnostics } from "@mark1russell7/otel-ts/log";
import { createDurationHistograms, errorTypeOf } from "@procedures/client/observed";
import { FAILURE_BYTES_MAX, failureWords, type CommandSecrets } from "./failure-words.js";
import { OutputCollector } from "./output.js";
import { subcommandOf } from "./subcommand.js";

/** The name of the tracer of the spans of this package */
export const SHELL_TRACER_NAME = "@procedures/shell";

/**
 * The names of the attributes of a command span. They are the names of the process attributes of
 * `@opentelemetry/semantic-conventions` 1.45, and `error.type`. The source copies them, because that
 * package is not a dependency of the published code. The conventions have no name for a subcommand, so
 * `procedure.cli.operation` is a name of this package.
 */
export const COMMAND_SPAN_ATTRIBUTES = {
  /** The base name of the program, for example `git` or `node.exe`. It has no folder. */
  executableName: "process.executable.name",
  /** The subcommand of the program, for example `status` of `git`. A program with no known subcommand does not have it. */
  operation: "procedure.cli.operation",
  /** The id of the process of the program */
  pid: "process.pid",
  /** The exit code of the program. A program that ended on a signal has none. */
  exitCode: "process.exit.code",
  /** The class of the failure: the exit code, the code of a start error, `timeout`, `aborted`, `output_limit`, `output_error`, `input_error` or the signal */
  errorType: "error.type",
  /** The signal that ended the program. `SIGKILL` at a time limit tells that the program ignored the first signal. */
  signal: "shell.command.signal",
} as const;

/** The name of the histogram of the durations of the commands */
export const COMMAND_DURATION = "shell.command.duration";

/** The bucket boundaries of that histogram, in seconds: from 5 milliseconds to 30 minutes */
const DURATION_BUCKETS: readonly number[] = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120, 300, 600, 1800];

const histogramOf = createDurationHistograms({
  scope: SHELL_TRACER_NAME,
  descriptions: { [COMMAND_DURATION]: "The duration of each command. The count gives the rate, and the points with error.type give the errors." },
  buckets: DURATION_BUCKETS,
});

const log = diagnostics(SHELL_TRACER_NAME);

/** The names of the environment variables of the trace context of a child */
export const TRACE_ENV = { traceparent: "TRACEPARENT", tracestate: "TRACESTATE" } as const;

/** The variables of the trace context for a child. An undefined value removes the variable of the host. */
export type TraceVariables = Readonly<Record<string, string | undefined>>;

/** The end of a command, for its span */
export interface CommandEnd {
  /** The exit code of the program, or null when it ended on a signal or did not start */
  readonly code: number | null;
  /** The signal that ended the program */
  readonly signal?: string | null | undefined;
  /** True when the time limit stopped the program */
  readonly timedOut?: boolean | undefined;
  /** True when the abort signal stopped the program */
  readonly aborted?: boolean | undefined;
  /** True when an output limit stopped the program */
  readonly stoppedAtLimit?: boolean | undefined;
  /** True when an error of the stream of the caller stopped the program */
  readonly outputFailed?: boolean | undefined;
  /** True when an error of the input stream stopped the program */
  readonly inputFailed?: boolean | undefined;
  /** True when the exit code is an answer of the program, and no fault */
  readonly answer?: boolean | undefined;
  /** The error that kept the program from starting, or from ending */
  readonly startError?: unknown;
}

/** The span of one command */
export interface CommandSpan {
  /** The variables `TRACEPARENT` and `TRACESTATE` for the environment of the child. It is empty when no span is active. */
  readonly env: TraceVariables;
  /** This method records the process id of the child. */
  started(pid: number | undefined): void;
  /** This method takes the next part of the error output. A failure writes its first line to the span, with no known secret. */
  stderr(part: Buffer | string): void;
  /** This method ends the span and records the duration. A second call does nothing. */
  end(end: CommandEnd): void;
  /**
   * This method is for a program that the caller keeps. It ends the span at the start of `child`, and it records the duration
   * and a log record at the end of `child`. The caller calls no other method.
   */
  kept(child: ChildProcess): void;
}

/** This function gives the base name of a program: the text after the last `/` or `\`. */
export function executableName(command: string): string {
  const name = command.split(/[\\/]/).pop();
  return name === undefined || name === "" ? command : name;
}

/**
 * This function gives the variables `TRACEPARENT` and `TRACESTATE` of a span context (W3C Trace Context). A span with no
 * trace state gives an undefined `TRACESTATE`, so the child does not get the state of another trace from the host.
 */
export function traceEnv(span: SpanContext): TraceVariables {
  const flags = (span.traceFlags & 0xff).toString(16).padStart(2, "0");
  const state = span.traceState?.serialize();
  return { [TRACE_ENV.traceparent]: `00-${span.traceId}-${span.spanId}-${flags}`, [TRACE_ENV.tracestate]: state === "" ? undefined : state };
}

/** This function gives the id of the trace of a `TRACEPARENT`: the second of its four parts. */
const traceIdOf = (parent: string | undefined): string | undefined => parent?.split("-")[1];

/**
 * This function gives the environment of a child from its whole environment `env` (default: the environment of the host) and
 * the trace variables of its span. A `TRACEPARENT` that the caller chose wins. The `TRACEPARENT` of the host is no choice: the
 * host got it at its own start, so it is of another trace. The child does not get the `TRACESTATE` of the host, also when the
 * caller chose a `TRACEPARENT` with no `TRACESTATE` of its own. A copy of the state of the host counts as its own only in the trace
 * of the host.
 */
export function tracedEnv(env: NodeJS.ProcessEnv | undefined, trace: TraceVariables): NodeJS.ProcessEnv | undefined {
  const chosen = env?.[TRACE_ENV.traceparent];
  const parent = process.env[TRACE_ENV.traceparent];
  if (chosen !== undefined && chosen !== parent) {
    const state = env?.[TRACE_ENV.tracestate];
    // The state of the host is right for a new parent in the trace of the host
    const own = state !== undefined && (state !== process.env[TRACE_ENV.tracestate] || traceIdOf(chosen) === traceIdOf(parent));
    return own ? env : { ...env, [TRACE_ENV.tracestate]: undefined };
  }
  if (Object.keys(trace).length === 0) return env;
  return { ...(env ?? process.env), [TRACE_ENV.tracestate]: undefined, ...trace };
}

/** This function gives the value of `error.type` of the end of a command, or undefined for a success or an answer. */
export function commandErrorType(end: CommandEnd): string | undefined {
  if (end.timedOut === true) return "timeout";
  if (end.aborted === true) return "aborted";
  if (end.stoppedAtLimit === true) return "output_limit";
  if (end.outputFailed === true) return "output_error";
  if (end.inputFailed === true) return "input_error";
  // After the causes of a stop: a program that did not end after SIGKILL has the cause of the stop and an error too
  if (end.startError !== undefined) {
    const code = (end.startError as { code?: unknown } | null)?.code;
    return typeof code === "string" && code !== "" ? code : "_OTHER";
  }
  // A program that exits by itself after a signal of the host has an exit code and the signal
  if (end.code === null || typeof end.signal === "string") return end.signal ?? "_OTHER";
  return end.code === 0 || end.answer === true ? undefined : String(end.code);
}

/** The form of an operation: one to three names, for example `install` or `compose up`, with at most 64 characters. */
const OPERATION = /^(?=.{1,64}$)[\w.:/-]+(?: [\w.:/-]+){0,2}$/;

/**
 * This function starts the span of the command `command` in the active context. The caller gives
 * `env` to the child, calls `started()` after the spawn, `stderr()` for the error output and `end()` at
 * the end of the child. The `operation` of the caller, or
 * the arguments, give the subcommand. The span has none of the secrets.
 * An operation that is no short name, for example a free text, is not used: each text would make a new name of a span.
 */
export function startCommandSpan(command: string, secrets: CommandSecrets & { readonly operation?: string | undefined } = {}): CommandSpan {
  const run: CommandSecrets = { command, ...secrets };
  const name = executableName(command);
  const given = secrets.operation;
  const operation = given !== undefined && OPERATION.test(given) ? given : subcommandOf(name, run.args ?? []);
  const title = operation === undefined ? name : `${name} ${operation}`;
  const attributes: Record<string, string> = { [COMMAND_SPAN_ATTRIBUTES.executableName]: name, ...(operation === undefined ? {} : { [COMMAND_SPAN_ATTRIBUTES.operation]: operation }) };
  const parent = context.active();
  const parentSpan = trace.getSpanContext(parent);
  const candidate = trace
    .getTracer(SHELL_TRACER_NAME)
    .startSpan(title, { kind: SpanKind.INTERNAL, attributes }, parent);
  const own = candidate.spanContext();
  // With no SDK, the API gives a span with no ids, or with the ids of its parent: that is no span
  const span: Span | undefined = isSpanContextValid(own) && own.spanId !== parentSpan?.spanId ? candidate : undefined;
  if (span === undefined) candidate.end();
  const carried = span !== undefined ? own : parentSpan !== undefined && isSpanContextValid(parentSpan) ? parentSpan : undefined;
  const errors = new OutputCollector(FAILURE_BYTES_MAX);
  const start = performance.now();
  let ended = false;
  /** This function records the duration of the command. */
  const record = (errorType: string | undefined): void =>
    histogramOf(COMMAND_DURATION).record((performance.now() - start) / 1000, errorType === undefined ? attributes : { ...attributes, [COMMAND_SPAN_ATTRIBUTES.errorType]: errorType });
  const end = (fact: CommandEnd): void => {
    if (ended) return;
    ended = true;
    const errorType = commandErrorType(fact);
    record(errorType);
    if (span === undefined) return;
    if (fact.code !== null) span.setAttribute(COMMAND_SPAN_ATTRIBUTES.exitCode, fact.code);
    if (typeof fact.signal === "string") span.setAttribute(COMMAND_SPAN_ATTRIBUTES.signal, fact.signal);
    if (errorType !== undefined) {
      span.setAttribute(COMMAND_SPAN_ATTRIBUTES.errorType, errorType);
      const message = failureWords(fact.startError instanceof Error ? fact.startError.message : errors.text(), run);
      span.setStatus({ code: SpanStatusCode.ERROR, ...(message === undefined ? {} : { message }) });
    }
    span.end();
  };
  const started = (pid: number | undefined): void => {
    if (span !== undefined && pid !== undefined) span.setAttribute(COMMAND_SPAN_ATTRIBUTES.pid, pid);
  };
  return {
    env: carried === undefined ? {} : traceEnv(carried),
    started,
    stderr(part) {
      if (span !== undefined && !errors.truncated) errors.add(typeof part === "string" ? Buffer.from(part) : part);
    },
    end,
    kept(child) {
      const active = span === undefined ? parent : trace.setSpan(parent, span);
      if (child.pid === undefined) {
        (child as NodeJS.EventEmitter).once(errorMonitor, (error: Error) => {
          end({ code: null, startError: error });
          context.with(active, () => log.warn(`The program ${title} did not start`, { ...attributes, [COMMAND_SPAN_ATTRIBUTES.errorType]: errorTypeOf(error) }));
        });
        return;
      }
      started(child.pid);
      ended = true;
      span?.end();
      child.once("exit", (code, signal) => {
        const errorType = commandErrorType({ code, signal });
        record(errorType);
        const facts: Record<string, string | number | boolean> = { ...attributes, [COMMAND_SPAN_ATTRIBUTES.pid]: child.pid!, ...(code === null ? {} : { [COMMAND_SPAN_ATTRIBUTES.exitCode]: code }) };
        if (signal !== null) facts[COMMAND_SPAN_ATTRIBUTES.signal] = signal;
        if (errorType !== undefined) facts[COMMAND_SPAN_ATTRIBUTES.errorType] = errorType;
        context.with(active, () => log.info(`The program ${title} ended`, facts));
      });
    },
  };
}
