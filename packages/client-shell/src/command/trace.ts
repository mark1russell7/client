/**
 * The span of a command of `runCommand` and `streamCommand`, with an SDK of OpenTelemetry.
 *
 * - Each command that starts a program is one span. Its name is the name of the program, for
 *   example `git`. Its parent is the active span, for example the span of a procedure call.
 * - The span has the program name (`process.executable.name`), the process id (`process.pid`) and
 *   the exit code (`process.exit.code`). The names come from the semantic conventions of OpenTelemetry.
 * - The span never has the arguments, the environment, the working folder or the output: an
 *   argument can hold a secret. The conventions also tell that `process.command_args` is not a default.
 * - The child gets the variables `TRACEPARENT` and `TRACESTATE` of the span. Thus a program that
 *   reads them continues the trace. A variable of the option `env` wins over them.
 * - With no SDK, the helpers make no span. The child gets the context of the active span, when it has one.
 */

import { context, isSpanContextValid, SpanKind, SpanStatusCode, trace, type Span, type SpanContext } from "@opentelemetry/api";

/** The name of the tracer of the spans of this package */
export const SHELL_TRACER_NAME = "@procedures/shell";

/**
 * The names of the attributes of a command span. They are the names of the process attributes of
 * `@opentelemetry/semantic-conventions` 1.45, and `error.type`. The source copies them, because that
 * package is not a dependency of the published code.
 */
export const COMMAND_SPAN_ATTRIBUTES = {
  /** The base name of the program, for example `git` or `node.exe`. It has no folder. */
  executableName: "process.executable.name",
  /** The id of the process of the program */
  pid: "process.pid",
  /** The exit code of the program. A program that ended on a signal has none. */
  exitCode: "process.exit.code",
  /** The class of the failure: the exit code, the code of a start error, `timeout`, `aborted` or the signal */
  errorType: "error.type",
} as const;

/** The names of the environment variables of the trace context of a child */
export const TRACE_ENV = { traceparent: "TRACEPARENT", tracestate: "TRACESTATE" } as const;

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
  /** True when the exit code is an answer of the program, and no fault */
  readonly answer?: boolean | undefined;
  /** The error that kept the program from starting */
  readonly startError?: unknown;
}

/** The span of one command */
export interface CommandSpan {
  /** The variables `TRACEPARENT` and `TRACESTATE` for the environment of the child. It is empty when no span is active. */
  readonly env: Readonly<Record<string, string>>;
  /** This method records the process id of the child. */
  started(pid: number | undefined): void;
  /** This method ends the span. A second call does nothing. */
  end(end: CommandEnd): void;
}

/** This function gives the base name of a program: the text after the last `/` or `\`. */
export function executableName(command: string): string {
  const name = command.split(/[\\/]/).pop();
  return name === undefined || name === "" ? command : name;
}

/** This function gives the variables `TRACEPARENT` and `TRACESTATE` of a span context (W3C Trace Context). */
export function traceEnv(span: SpanContext): Record<string, string> {
  const flags = (span.traceFlags & 0xff).toString(16).padStart(2, "0");
  const env: Record<string, string> = { [TRACE_ENV.traceparent]: `00-${span.traceId}-${span.spanId}-${flags}` };
  const state = span.traceState?.serialize();
  if (state !== undefined && state !== "") env[TRACE_ENV.tracestate] = state;
  return env;
}

/** This function gives the value of `error.type` of the end of a command, or undefined for a success or an answer. */
export function commandErrorType(end: CommandEnd): string | undefined {
  if (end.startError !== undefined) {
    const code = (end.startError as { code?: unknown } | null)?.code;
    return typeof code === "string" && code !== "" ? code : "_OTHER";
  }
  if (end.timedOut === true) return "timeout";
  if (end.aborted === true) return "aborted";
  if (end.code === null) return end.signal ?? "_OTHER";
  return end.code === 0 || end.answer === true ? undefined : String(end.code);
}

/**
 * This function starts the span of the command `command` in the active context. The caller gives
 * `env` to the child, calls `started()` after the spawn and `end()` at the end of the child.
 */
export function startCommandSpan(command: string): CommandSpan {
  const name = executableName(command);
  const parent = context.active();
  const parentSpan = trace.getSpanContext(parent);
  const candidate = trace
    .getTracer(SHELL_TRACER_NAME)
    .startSpan(name, { kind: SpanKind.INTERNAL, attributes: { [COMMAND_SPAN_ATTRIBUTES.executableName]: name } }, parent);
  const own = candidate.spanContext();
  // With no SDK, the API gives a span with no ids, or with the ids of its parent: that is no span
  const span: Span | undefined = isSpanContextValid(own) && own.spanId !== parentSpan?.spanId ? candidate : undefined;
  if (span === undefined) candidate.end();
  const carried = span !== undefined ? own : parentSpan !== undefined && isSpanContextValid(parentSpan) ? parentSpan : undefined;
  let ended = false;
  return {
    env: carried === undefined ? {} : traceEnv(carried),
    started(pid) {
      if (span !== undefined && pid !== undefined) span.setAttribute(COMMAND_SPAN_ATTRIBUTES.pid, pid);
    },
    end(end) {
      if (ended || span === undefined) return;
      ended = true;
      if (end.code !== null) span.setAttribute(COMMAND_SPAN_ATTRIBUTES.exitCode, end.code);
      const errorType = commandErrorType(end);
      // The status has no message: the text of a failure can hold an argument
      if (errorType !== undefined) {
        span.setAttribute(COMMAND_SPAN_ATTRIBUTES.errorType, errorType);
        span.setStatus({ code: SpanStatusCode.ERROR });
      }
      span.end();
    },
  };
}
