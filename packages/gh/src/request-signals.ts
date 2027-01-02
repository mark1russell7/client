/**
 * The signals of the requests to GitHub that this package sends with no `gh`: the REST client, the conditional GET client, the
 * meter of GraphQL and the hold of the rate.
 *
 * - Each request has one client span, a child of the active span, with the names of the OpenTelemetry HTTP conventions. A wait
 *   for a limit has its own span, so the span of the request has only the time of the exchange.
 * - The metrics have no path, because a path can have many values. The span has the template of the path.
 * - A block writes one WARN record: a refusal for the rate, a budget with no call left, or a floor. The next requests of the same
 *   block only count.
 * - No signal has a token, a query, a body or the text of an error. An error gives its code or its name.
 *
 * With no SDK, the API of OpenTelemetry does nothing, and each function gives the same result.
 */

import { logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes, type Counter, type Histogram, type MeterProvider } from "@opentelemetry/api";
import { urlTemplate } from "./calls.js";

const SCOPE = "@procedures/gh";

/** The names of the metrics of the requests to GitHub. */
export const REQUEST_METRICS = {
  /** The time of each request, in seconds (histogram) */
  duration: "gh.request.duration",
  /** The answers 304 that gave a stored answer */
  notModified: "gh.request.not_modified",
  /** The refusals for the rate */
  refusals: "gh.request.refusals",
  /** The time of each wait for a limit, in seconds (histogram). Its count is the count of the waits. */
  waits: "gh.request.wait.duration",
  /** The requests that did not start, because a limit holds them back */
  held: "gh.request.held",
  /** The failed reads and writes of a store or a count file. Such a fault does not stop a request. */
  storeFaults: "gh.store.faults",
  /** The requests of an installation token of a GitHub App, by their outcome */
  tokens: "gh.token.requests",
  /** The decisions of the rule for a pull request that is behind its base branch, by their code */
  mergeDecisions: "gh.merge.decisions",
} as const;

/** The names of the attributes of the requests to GitHub. */
export const REQUEST_ATTRIBUTES = {
  /** The client: `rest`, `conditional-get`, `graphql-meter` or `rate-hold` */
  client: "gh.client",
  /** The outcome: `ok` or `error` */
  outcome: "gh.outcome",
  /** The resource of the rate limit, for example `core` or `graphql`. The limit of the points and of the writes is `secondary`. */
  resource: "gh.rate.resource",
  /** The limit that makes a request wait, or that holds it back: `refusal`, `points`, `writes` or `floor` */
  cause: "gh.wait.cause",
  /** The time of a block, in milliseconds (record) */
  blockMs: "gh.block.ms",
  /** The operation of a store that failed: `get`, `set`, `touch`, `flush`, `prune` or `count` */
  operation: "gh.store.operation",
  /** The code of the decision of the merge rule */
  mergeCode: "gh.merge.code",
  /** The status of the answer */
  status: "http.response.status_code",
  /** The status of a failed answer, or the code or the name of an error */
  errorType: "error.type",
} as const;

/** The clients that give signals. */
export type SignalClient = "rest" | "conditional-get" | "graphql-meter" | "rate-hold";
/** The limits that make a request wait, or that hold it back. */
export type WaitCause = "refusal" | "points" | "writes" | "floor";
/** The operations of a store and of a count file that can fail. */
export type StoreOperation = "get" | "set" | "touch" | "flush" | "prune" | "count";

const A = REQUEST_ATTRIBUTES;
/** The resource of the limit of the points and of the writes. GitHub gives it no name in the headers. */
export const SECONDARY = "secondary";

interface Instruments {
  readonly provider: MeterProvider;
  readonly duration: Histogram;
  readonly waits: Histogram;
  readonly notModified: Counter;
  readonly refusals: Counter;
  readonly held: Counter;
  readonly storeFaults: Counter;
  readonly tokens: Counter;
  readonly mergeDecisions: Counter;
}

let made: Instruments | undefined;

/** This function gives the instruments of the active meter provider. */
function instruments(): Instruments {
  const provider = metrics.getMeterProvider();
  if (made?.provider === provider) return made;
  const meter = provider.getMeter(SCOPE);
  made = {
    provider,
    duration: meter.createHistogram(REQUEST_METRICS.duration, { unit: "s", description: "The time of each request to GitHub." }),
    waits: meter.createHistogram(REQUEST_METRICS.waits, { unit: "s", description: "The time of each wait for a limit of GitHub." }),
    notModified: meter.createCounter(REQUEST_METRICS.notModified, { unit: "{answer}", description: "The answers 304 that gave a stored answer." }),
    refusals: meter.createCounter(REQUEST_METRICS.refusals, { unit: "{answer}", description: "The refusals of GitHub for the rate." }),
    held: meter.createCounter(REQUEST_METRICS.held, { unit: "{request}", description: "The requests that a limit holds back." }),
    storeFaults: meter.createCounter(REQUEST_METRICS.storeFaults, { unit: "{fault}", description: "The failed reads and writes of a store or a count file." }),
    tokens: meter.createCounter(REQUEST_METRICS.tokens, { unit: "{request}", description: "The requests of an installation token." }),
    mergeDecisions: meter.createCounter(REQUEST_METRICS.mergeDecisions, { unit: "{decision}", description: "The decisions of the rule for a branch that is behind." }),
  };
  return made;
}

/** This function writes one WARN record. The record has the trace of the active span. */
function warn(body: string, attributes: Attributes): void {
  logs.getLogger(SCOPE).emit({ severityNumber: SeverityNumber.WARN, severityText: "WARN", body, attributes });
}

/**
 * This function gives the type of an error with no text of its message: its code, the code of its cause, or its name. The
 * message can hold a URL or a header, so it stays out of the telemetry.
 */
export function errorName(error: unknown): string {
  const codeOf = (value: unknown): string | undefined => {
    const code = (value as { readonly code?: unknown } | null | undefined)?.code;
    return typeof code === "string" && /^[A-Z][A-Z0-9_]{1,63}$/.test(code) ? code : undefined;
  };
  const code = codeOf(error) ?? codeOf((error as { readonly cause?: unknown } | null | undefined)?.cause);
  if (code !== undefined) return code;
  const name = (error as { readonly name?: unknown } | null | undefined)?.name;
  return typeof name === "string" && /^[A-Za-z]\w{0,63}$/.test(name) ? name : "Error";
}

/** This function gives the resource of a header of GitHub as an attribute with few values. */
export function resourceOf(text: string | null | undefined): string {
  if (text === null || text === undefined) return "core";
  return /^[a-z][a-z_]{0,39}$/.test(text) ? text : "other";
}

/** The errors that are no fault of the link: the caller stopped the request, or a floor held it back before its start. */
const NO_LINK_FAULT: ReadonlySet<string> = new Set(["AbortError", "GraphqlFloorError"]);

/** The description of one request. `path` is the endpoint after the base URL, and the signals have only its template. */
export interface RequestSignal {
  readonly client: SignalClient;
  readonly method: string;
  readonly path: string;
  /** This text is the host of the API. */
  readonly host: string;
}

/**
 * This function sends one request in a client span, a child of the active span, and records its time. An answer of 400 or more is
 * an error of the span. The answer or the error of `send` goes to the caller as it is.
 */
export async function tracedRequest<T extends { readonly status: number }>(request: RequestSignal, send: () => Promise<T>): Promise<T> {
  const template = urlTemplate(request.path);
  const attributes = { [A.client]: request.client, "http.request.method": request.method, "server.address": request.host };
  return trace.getTracer(SCOPE).startActiveSpan(`${request.method} ${template}`, { kind: SpanKind.CLIENT, attributes: { ...attributes, "url.template": template } }, async (span) => {
    const from = performance.now();
    const end = (type: string | undefined, status: number | undefined): void => {
      const result = { [A.outcome]: type === undefined ? "ok" : "error", ...(status === undefined ? {} : { [A.status]: status }), ...(type === undefined ? {} : { [A.errorType]: type }) };
      span.setAttributes(result);
      if (type !== undefined) span.setStatus({ code: SpanStatusCode.ERROR, message: type });
      instruments().duration.record((performance.now() - from) / 1000, { ...attributes, ...result });
      span.end();
    };
    let answer: T;
    try {
      answer = await send();
    } catch (error) {
      const type = errorName(error);
      if (!NO_LINK_FAULT.has(type)) warn(`The request ${request.method} ${template} got no answer: ${type}`, { ...attributes, "url.template": template, [A.errorType]: type });
      end(type, undefined);
      throw error;
    }
    const status = Number.isInteger(answer.status) ? answer.status : undefined;
    end(status !== undefined && status >= 400 ? String(status) : undefined, status);
    return answer;
  });
}

/** A limit that a request meets: the client, the cause and the resource. */
export interface LimitSignal {
  readonly client: SignalClient;
  readonly cause: WaitCause;
  readonly resource: string;
}

const limitAttributes = (limit: LimitSignal): Attributes => ({ [A.client]: limit.client, [A.cause]: limit.cause, [A.resource]: limit.resource });

/**
 * This function does one wait for a limit in a span, and records its time on the clock `now` (milliseconds). A wait of an hour
 * is thus visible in a trace, and a wait that a signal stops has the status error.
 */
export async function tracedWait(limit: LimitSignal, now: () => number, wait: () => Promise<unknown>): Promise<void> {
  const attributes = limitAttributes(limit);
  await trace.getTracer(SCOPE).startActiveSpan(`gh wait ${limit.cause}`, { kind: SpanKind.INTERNAL, attributes }, async (span) => {
    const from = now();
    try {
      await wait();
    } catch (error) {
      span.setAttribute(A.errorType, errorName(error));
      span.setStatus({ code: SpanStatusCode.ERROR, message: errorName(error) });
      throw error;
    } finally {
      instruments().waits.record(Math.max(0, now() - from) / 1000, attributes);
      span.end();
    }
  });
}

/** This function counts one answer 304 that gave a stored answer. */
export function notModifiedAnswer(client: SignalClient, resource: string): void {
  instruments().notModified.add(1, { [A.client]: client, [A.resource]: resource });
}

/** This function counts one refusal for the rate. */
export function rateRefusal(client: SignalClient, resource: string, status: number): void {
  instruments().refusals.add(1, { [A.client]: client, [A.resource]: resource, [A.status]: status });
}

/** This function counts one request that a limit holds back: it did not start. */
export function heldRequest(limit: LimitSignal): void {
  instruments().held.add(1, limitAttributes(limit));
}

/** This function writes the WARN record of a block. The caller calls it one time for each block, not for each request. */
export function blockStarted(limit: LimitSignal, blockMs: number): void {
  const ms = Math.max(0, Math.ceil(blockMs));
  const why = limit.cause === "floor" ? "is under its floor" : "has no call left";
  warn(`The ${limit.resource} budget of GitHub ${why}: the requests wait ${Math.ceil(ms / 1000)} s`, { ...limitAttributes(limit), [A.blockMs]: ms });
}

/** This function makes a function that tells if a key is new. A client uses it to write one record for each window of a budget. */
export function onceForEach(): (key: number | string) => boolean {
  let last: number | string | undefined;
  return (key) => {
    if (key === last) return false;
    last = key;
    return true;
  };
}

/** This function counts one fault of a store or of a count file, and writes a WARN record. The request goes on. */
export function storeFault(operation: StoreOperation, error: unknown): void {
  const attributes = { [A.operation]: operation, [A.errorType]: errorName(error) };
  instruments().storeFaults.add(1, attributes);
  warn(`The store of the answers of GitHub had a fault in ${operation}: ${errorName(error)}`, attributes);
}

/** This function counts one request of an installation token, and writes a WARN record when GitHub gave no token. */
export function tokenRequest(status: number, good: boolean): void {
  instruments().tokens.add(1, { [A.outcome]: good ? "ok" : "error", [A.status]: status });
  if (!good) warn(`GitHub gave no installation token: HTTP ${status}`, { [A.status]: status });
}

/** The codes of the merge rule that tell a failed read. The late read writes its own record for an unknown mergeable state. */
const MERGE_NO_READ: ReadonlySet<string> = new Set(["base-age-no-read", "main-files-no-read", "test-merge-no-read"]);

/** This function does the reads of the merge rule in a span, with the code of the decision. A decision with no read writes a WARN record. */
export async function tracedMergeRule<T extends { readonly code: string; readonly reason: string }>(read: () => Promise<T>): Promise<T> {
  return trace.getTracer(SCOPE).startActiveSpan("gh merge behind", { kind: SpanKind.INTERNAL }, async (span) => {
    try {
      const verdict = await read();
      span.setAttribute(A.mergeCode, verdict.code);
      instruments().mergeDecisions.add(1, { [A.mergeCode]: verdict.code });
      if (MERGE_NO_READ.has(verdict.code)) warn(`The merge rule had no read: ${verdict.reason}`, { [A.mergeCode]: verdict.code });
      return verdict;
    } catch (error) {
      span.setAttribute(A.errorType, errorName(error));
      span.setStatus({ code: SpanStatusCode.ERROR, message: errorName(error) });
      throw error;
    } finally {
      span.end();
    }
  });
}
