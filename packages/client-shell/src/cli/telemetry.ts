/**
 * The telemetry of each command of a CLI tool of `defineCliTool()`, with the API of OpenTelemetry.
 *
 * - Each command is one span of kind CLIENT. Its name is the name of the tool and the operation of
 *   the command, for example `pnpm install`. Its parent is the active span, for example the span of
 *   a procedure call. The nested `shell.run` call runs in the span, so the span of the process is
 *   its child.
 * - The span has the process attributes of the semantic conventions: `process.executable.name`
 *   (the tool), `process.command` (the base name of the program that the shell starts: the tool, a
 *   runtime, for example `node`, or the program of a lease), `process.exit.code` and `error.type`.
 * - Each command is one point of the histogram `procedure.cli.duration`, in seconds. The count of
 *   the points gives the rate, the points with `error.type` give the errors, and the values give
 *   the durations.
 * - Each failure is a log record of severity ERROR in the context of its span, so the record has
 *   the trace link. The record has the tool, the operation, the exit code and the error type.
 * - No span, point or record has an argument, the environment, the working folder, the output or
 *   the text of an error. Each one of them can hold a secret or a path.
 * - A command that did not end by itself has the cause as its error type: `timeout`, `aborted`, `output_limit`, the signal or
 *   the code of the start error. It has no exit code, because that code is no answer of the program.
 * - With no SDK, the API does nothing.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes, type Context, type Histogram, type MeterProvider } from "@opentelemetry/api";
import { stopWords, type CommandOutcome } from "../command/outcome.js";
import { commandErrorType, executableName } from "../command/trace.js";

/** The name of the tracer, the meter and the logger of the commands of a CLI tool */
export const CLI_TOOL_SCOPE = "@procedures/shell/cli";

/**
 * The names of the attributes of the span and the metric of a command. The `process.*` names and
 * `error.type` are the names of the semantic conventions of OpenTelemetry. The conventions have no
 * name for the operation of a command, so `procedure.cli.operation` is a name of this package. The
 * names are the names of the span of a program (`COMMAND_SPAN_ATTRIBUTES`).
 */
export const CLI_TOOL_ATTRIBUTES = {
  /** The name of the tool, for example `pnpm` */
  executableName: "process.executable.name",
  /** The base name of the program that the shell starts. It has no folder. It is only on the span. */
  command: "process.command",
  /** The exit code of the program. It is only on the span. */
  exitCode: "process.exit.code",
  /** The class of the failure: the exit code, the cause of a stop (`timeout`, `aborted`), or the code or the class of the error */
  errorType: "error.type",
  /** The operation of the command, for example `install` */
  operation: "procedure.cli.operation",
  /** True when a lease of the job runs the command. A command with no lease does not have it. */
  leased: "procedure.cli.leased",
} as const;

/** The name of the histogram of the durations of the commands of a CLI tool */
export const CLI_TOOL_DURATION = "procedure.cli.duration";

/** The event name of the log record of a failed command */
export const CLI_TOOL_FAILURE_EVENT = "procedure.cli.failure";

/**
 * The bucket boundaries of the histogram, in seconds: from 5 milliseconds to 30 minutes. A command
 * under a lease can wait many minutes for its memory.
 */
export const CLI_TOOL_DURATION_BUCKETS: readonly number[] = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120, 300, 600, 1800];

/** The value of an attribute of a tool. It comes from a small set, because each metric point has it. */
export type CliToolAttributeValue = string | number | boolean;

/** The value of `error.type` for an error with no code and no class name */
const OTHER_ERROR_TYPE = "_OTHER";

/** The histogram of each meter provider. A test or a host can replace the global provider. */
const histograms = new WeakMap<MeterProvider, Histogram>();

/** This function gives the histogram of the durations from the global meter provider. */
function durationHistogram(): Histogram {
  const provider = metrics.getMeterProvider();
  let histogram = histograms.get(provider);
  if (histogram === undefined) {
    histogram = provider.getMeter(CLI_TOOL_SCOPE).createHistogram(CLI_TOOL_DURATION, {
      unit: "s",
      description: "The duration of each command of a CLI tool. The count gives the rate, and the points with error.type give the errors.",
      advice: { explicitBucketBoundaries: [...CLI_TOOL_DURATION_BUCKETS] },
    });
    histograms.set(provider, histogram);
  }
  return histogram;
}

/** This function gives the value of `error.type` of an error: its code, else the name of its class, else `_OTHER`. */
export function cliToolErrorType(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string" && code !== "") return code;
  if (error instanceof Error && error.name !== "") return error.name;
  return OTHER_ERROR_TYPE;
}

/** The telemetry of one command of a CLI tool */
export interface CliToolTelemetry {
  /** The context of the span of the command. The nested `shell.run` call runs in it. */
  readonly context: Context;
  /** This method records the program that the shell starts: only its base name. */
  launched(command: string): void;
  /** This method ends the telemetry of a command that ran. A command that did not end by itself is a failure. An exit code other than 0 is a failure, unless it is an answer. */
  exited(end: CommandOutcome & { readonly exitCode: number }, answer: boolean): void;
  /** This method ends the telemetry of a command that did not run, or whose call failed. */
  failed(error: unknown): void;
}

/**
 * This function starts the telemetry of a command of the tool `tool` in the active context. The
 * caller runs the command in `context`, then calls `exited()` or `failed()`. A second end does
 * nothing.
 */
export function startCliToolCommand(
  tool: string,
  operation: string | undefined,
  attributes: Readonly<Record<string, CliToolAttributeValue>> = {}
): CliToolTelemetry {
  const parent = context.active();
  const common: Attributes = { ...attributes, [CLI_TOOL_ATTRIBUTES.executableName]: tool };
  if (operation !== undefined) common[CLI_TOOL_ATTRIBUTES.operation] = operation;
  const name = operation === undefined ? tool : `${tool} ${operation}`;
  const span = trace.getTracer(CLI_TOOL_SCOPE).startSpan(name, { kind: SpanKind.CLIENT, attributes: common }, parent);
  const active = trace.setSpan(parent, span);
  const start = performance.now();
  let ended = false;

  const finish = (exitCode: number | undefined, errorType: string | undefined): void => {
    if (ended) return;
    ended = true;
    const seconds = (performance.now() - start) / 1000;
    const point: Attributes = { ...common };
    if (exitCode !== undefined) span.setAttribute(CLI_TOOL_ATTRIBUTES.exitCode, exitCode);
    if (errorType !== undefined) {
      point[CLI_TOOL_ATTRIBUTES.errorType] = errorType;
      span.setAttribute(CLI_TOOL_ATTRIBUTES.errorType, errorType);
      // The status has no message: the text of a failure can hold an argument
      span.setStatus({ code: SpanStatusCode.ERROR });
      const record: Attributes = { ...point };
      if (exitCode !== undefined) record[CLI_TOOL_ATTRIBUTES.exitCode] = exitCode;
      logs.getLogger(CLI_TOOL_SCOPE).emit({
        eventName: CLI_TOOL_FAILURE_EVENT,
        severityNumber: SeverityNumber.ERROR,
        severityText: "ERROR",
        body: exitCode === undefined ? `${name} failed: ${errorType}` : `${name} exited with code ${exitCode}`,
        attributes: record,
        context: active,
      });
    }
    span.end();
    durationHistogram().record(seconds, point);
  };

  return {
    context: active,
    launched(command) {
      if (!ended) span.setAttribute(CLI_TOOL_ATTRIBUTES.command, executableName(command));
    },
    exited(end, answer) {
      const stopped = stopWords(end) !== undefined;
      const { exitCode, errorCode: code } = end;
      const startError = end.error === undefined ? undefined : { code };
      finish(stopped ? undefined : exitCode, commandErrorType({ ...end, code: stopped ? null : exitCode, answer, startError }));
    },
    failed(error) {
      finish(undefined, cliToolErrorType(error));
    },
  };
}
