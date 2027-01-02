/**
 * `@procedures/gh/calls`: the spans of the outside calls of a step. Each call of `gh` or of another program has one client span, a
 * child of the active span. A program makes its recorder with `outsideCalls` and its own names.
 *
 * - A call of the GitHub API has the names of the OpenTelemetry HTTP conventions: the name is `{method} {url.template}`, with
 *   `http.request.method`, `url.template` and `server.address`. The template has no number, no commit and no free name, so it has low cardinality.
 *   A command that is no API call, for example `gh pr list`, has the name of the command and `process.executable.name`.
 * - A call that fails gives its span the status error with `error.type`, and a WARN record with the same attributes. The cause is the
 *   HTTP status of the message of `gh` (`HTTP 502`), a time-out, a program that did not start, or the exit code.
 *   A call that throws gets the same record, with the name of its error.
 *   The option `judge` gives a failed call the type, the attributes and the message of the caller.
 * - The histogram of the recorder has the time of each call by its span name and its outcome. Its count gives the rate and the errors.
 * - With no SDK, the API of OpenTelemetry does nothing, and the call runs the same.
 *
 * The procedures of this package do not need it: each one has its span and its metric. This entry point registers no procedures.
 */

import { logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Histogram, type MeterProvider, type Span } from "@opentelemetry/api";
import { ghApiArgs, ghApiMethod } from "./api-words.js";
import { urlTemplate } from "./url-template.js";

export { urlTemplate } from "./url-template.js";

/** The host of the GitHub API that `gh api` calls. */
export const GITHUB_API_HOST = "api.github.com";

/** The result of one program: its exit code (null when it did not start or end) and its error text. */
export interface CallResult {
  readonly code: number | null;
  readonly stderr: string;
}

/** The attributes of a call: names with plain values, for a span and for a log record. */
export type CallAttributes = Readonly<Record<string, string | number | boolean>>;

/** The description of one outside call: the name of its span, its attributes, and the exit codes that are no fault. */
export interface CallDescription {
  readonly name: string;
  readonly attributes: CallAttributes;
  readonly okCodes: readonly number[];
}

/** This function gives the words of a `gh` command that name it: at most two, before the first flag. It skips the repository of `-R`. */
function commandWords(args: readonly string[]): string[] {
  const words: string[] = [];
  for (let i = 0; i < args.length && words.length < 2; i++) {
    const arg = args[i] ?? "";
    if (arg === "-R" || arg === "--repo") i++;
    else if (!arg.startsWith("-")) words.push(arg);
    else if (!arg.startsWith("-R") && !arg.startsWith("--repo=")) break;
  }
  return words;
}

/** This function describes one call of `gh` from its arguments. It reads the words of `gh api` with `ghApiArgs`. */
export function describeGh(args: readonly string[]): CallDescription {
  const base = { "process.executable.name": "gh" };
  if (args[0] !== "api") return { name: ["gh", ...commandWords(args)].join(" "), attributes: base, okCodes: [0] };
  const call = ghApiArgs(args);
  const template = urlTemplate(call.endpoint ?? "");
  // An empty method is no method, as in `gh`.
  const verb = ghApiMethod({ ...call, method: call.method || undefined });
  return {
    name: `${verb} ${template}`,
    attributes: { ...base, "http.request.method": verb, "url.template": template, "server.address": GITHUB_API_HOST },
    okCodes: [0],
  };
}

/** This function gives the cause of a failed call. It is the HTTP status of `gh`, `no_exit` for a time-out or a program that did not start, or the exit code. */
export function errorTypeOf(result: CallResult): { readonly type: string; readonly status?: number } {
  if (result.code === null) return { type: "no_exit" };
  const match = /\bHTTP (\d{3})\b/.exec(result.stderr);
  if (match) return { type: match[1] ?? "", status: Number(match[1]) };
  return { type: `exit_${result.code}` };
}

/** The words of the caller for one failed call. Each field that is absent keeps the word of this module. */
export interface CallFault {
  /** The `error.type` of the span and of the record, in place of the type of `errorTypeOf`. The HTTP status stays in its own attribute. */
  readonly type?: string;
  /** More attributes for the span and for the record. */
  readonly attributes?: CallAttributes;
  /** The message of the error status of the span, in place of the type. */
  readonly message?: string;
}

/** The names of one recorder: its scope, the start of each WARN record, its histogram and its attributes. */
export interface OutsideCallNames {
  /** The scope name of the tracer, the meter and the default logger. */
  readonly service: string;
  /** The name of the step at the start of each WARN record. */
  readonly label: string;
  /** The name and the description of the histogram of the time of each call. */
  readonly metric: string;
  readonly description: string;
  /** The attribute keys of the name of the call (metric), of the outcome (span and metric) and of the exit code (span). */
  readonly call: string;
  readonly outcome: string;
  readonly exitCode: string;
  /**
   * This function writes the WARN record of a failed call. The default is a log record of the scope `service`.
   * When it throws, the span gets its error as an exception event, and the caller still gets the result of the call.
   */
  readonly warn?: (text: string, attributes: CallAttributes) => void;
  /**
   * This function gives the words of the caller for a call that failed: by its exit code, or with no exit, where the `code` of the result is `null`.
   * With undefined, the words of this module stay. When it throws, they stay too, and the span gets its error as an exception event.
   */
  readonly judge?: (call: CallDescription, result: CallResult) => CallFault | undefined;
}

/** The recorder of the outside calls of one step. */
export interface OutsideCalls {
  /** This function starts one outside call in a client span, a child of the active span. A result or an error goes to the caller as it is. */
  tracedCall<T extends CallResult>(call: CallDescription, run: () => Promise<T>): Promise<T>;
  /** This function is `tracedCall` for a program that blocks. */
  tracedCallSync<T extends CallResult>(call: CallDescription, run: () => T): T;
}

/** The end of a call: its result, or the value that it threw. The value can be `undefined`, so the name of the field tells the failure. */
type CallEnd = { readonly result: CallResult } | { readonly thrown: unknown };

/** This function makes the recorder of the outside calls of one step. */
export function outsideCalls(names: OutsideCallNames): OutsideCalls {
  const warn = names.warn ?? ((body, attributes): void => logs.getLogger(names.service).emit({ severityNumber: SeverityNumber.WARN, severityText: "WARN", body, attributes }));
  let made: { readonly provider: MeterProvider; readonly duration: Histogram } | undefined;

  function durationHistogram(): Histogram {
    const provider = metrics.getMeterProvider();
    if (made?.provider !== provider) {
      made = { provider, duration: provider.getMeter(names.service).createHistogram(names.metric, { description: names.description, unit: "s" }) };
    }
    return made.duration;
  }

  /** This function asks the judge of the caller. An error of the judge is an event of the span, because the result of the call goes to the caller. */
  function judged(span: Span, call: CallDescription, result: CallResult): CallFault | undefined {
    try {
      return names.judge?.(call, result);
    } catch (error) {
      span.recordException(error instanceof Error ? error : String(error));
      return undefined;
    }
  }

  /** This function writes the WARN record of a failed call. An error of the writer is an event of the span, because the end of the call goes to the caller. */
  function writeWarn(span: Span, call: CallDescription, type: string, attributes: CallAttributes): void {
    try {
      warn(`${names.label}: ${call.name} failed (${type})`, { ...call.attributes, ...attributes });
    } catch (error) {
      span.recordException(error instanceof Error ? error : String(error));
    }
  }

  /** This function ends a call span with the end of the call, its record and its metric. */
  function endCall(span: Span, call: CallDescription, from: number, end: CallEnd): void {
    let failed = false;
    if ("thrown" in end) {
      failed = true;
      const { thrown } = end;
      const message = thrown instanceof Error ? thrown.message : String(thrown);
      const type = thrown instanceof Error ? thrown.name : "Error";
      span.recordException(thrown instanceof Error ? thrown : message);
      span.setAttribute("error.type", type);
      span.setStatus({ code: SpanStatusCode.ERROR, message });
      writeWarn(span, call, type, { "error.type": type });
    } else {
      const { result } = end;
      if (result.code !== null) span.setAttribute(names.exitCode, result.code);
      if (result.code === null || !call.okCodes.includes(result.code)) {
        failed = true;
        const cause = errorTypeOf(result);
        const fault = judged(span, call, result);
        const type = fault?.type ?? cause.type;
        const more = { ...fault?.attributes, "error.type": type };
        span.setAttributes(more);
        if (cause.status !== undefined) span.setAttribute("http.response.status_code", cause.status);
        span.setStatus({ code: SpanStatusCode.ERROR, message: fault?.message ?? type });
        writeWarn(span, call, type, more);
      }
    }
    const outcome = failed ? "error" : "ok";
    span.setAttribute(names.outcome, outcome);
    durationHistogram().record((performance.now() - from) / 1000, { [names.call]: call.name, [names.outcome]: outcome });
    span.end();
  }

  async function tracedCall<T extends CallResult>(call: CallDescription, run: () => Promise<T>): Promise<T> {
    return trace.getTracer(names.service).startActiveSpan(call.name, { kind: SpanKind.CLIENT, attributes: call.attributes }, async (span) => {
      const from = performance.now();
      let result: T;
      try {
        result = await run();
      } catch (thrown) {
        endCall(span, call, from, { thrown });
        throw thrown;
      }
      endCall(span, call, from, { result });
      return result;
    });
  }

  function tracedCallSync<T extends CallResult>(call: CallDescription, run: () => T): T {
    return trace.getTracer(names.service).startActiveSpan(call.name, { kind: SpanKind.CLIENT, attributes: call.attributes }, (span) => {
      const from = performance.now();
      let result: T;
      try {
        result = run();
      } catch (thrown) {
        endCall(span, call, from, { thrown });
        throw thrown;
      }
      endCall(span, call, from, { result });
      return result;
    });
  }

  return { tracedCall, tracedCallSync };
}
