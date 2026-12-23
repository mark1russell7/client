/**
 * The telemetry of the copilot: the spans of the procedures `copilot.*` and of `copilot.action`, their metrics and logs.
 *
 * - The time to the first text and the time of the answer are histograms in seconds, by the start of the session.
 *   The start is `warm`, `cold` or `resumed`.
 *   They have the scope of the question too: `CopilotScopeKind`. So the time of a question about each kind of place has its own series.
 * - A counter gives the starts, one counter gives the stops by cause, and one gauge gives the live sessions.
 * - Each call of a procedure by the model is a span `copilot.procedure_call` in the trace of its question, and a count by procedure and outcome.
 * - Each Keep and each Drop is a span `copilot.action` with the procedure and the outcome. The call of the procedure is in its trace.
 *   A counter gives the proposals, the Keeps and the Drops. A log record in the trace tells each one.
 * - The attributes of a metric have low cardinality. The id of the project goes to the span and to the log record only.
 * - The id of the session is an exemplar, and no attribute. The metrics SDK for JavaScript makes no exemplar yet. So each metric of a question
 *   is recorded in the active span of the question, and that span has the id on its event `COPILOT_SESSION_EVENT`.
 * - No signal has a question, an answer, a title, or an id of a thread or an item.
 */
import { metrics, type Counter, type Histogram, type MeterProvider, type UpDownCounter } from "@opentelemetry/api";
import { diagnostics, type Diagnostics } from "@mark1russell7/otel-ts/log";
import { COPILOT_SCOPE } from "./scope.js";

/** The names of the metrics of the copilot. */
export const COPILOT_METRICS = {
  /** The calls, by call and outcome. */
  calls: "procedures.copilot.calls",
  /** The time from the question to the first text, in seconds, by start and scope. */
  firstText: "procedures.copilot.first_text",
  /** The time from the question to the end of the answer, in seconds, by start, scope and outcome. */
  answer: "procedures.copilot.answer",
  /** The questions by start: `CopilotStart`. */
  starts: "procedures.copilot.starts",
  /** The stops of the sessions, by cause. */
  stops: "procedures.copilot.stops",
  /** The time of each call that is not a question, in seconds, by call and outcome. */
  callDuration: "procedures.copilot.call_duration",
  /** The sessions that run at this time. */
  sessions: "procedures.copilot.sessions",
  /** The calls of the procedures by the model, by procedure and outcome. */
  procedureCalls: "procedures.copilot.procedure_calls",
  /** The proposals, the Keeps and the Drops of the actions, by procedure and outcome. */
  actions: "procedures.copilot.actions",
} as const;

/** The event of the span of a question that has the id of its session. */
export const COPILOT_SESSION_EVENT = "procedures.copilot.session";

/** The event of the span of a question whose person left the page. The answer goes on, and the conversation of the person gets it. */
export const COPILOT_KEPT_EVENT = "procedures.copilot.reader_left";

/** The attribute names of the spans, the metrics and the log records of the copilot. */
export const COPILOT_ATTRIBUTES = {
  call: "procedures.copilot.call",
  outcome: "procedures.copilot.outcome",
  start: "procedures.copilot.start",
  /** The scope of a question: `CopilotScopeKind`. */
  scope: "procedures.copilot.scope",
  cause: "procedures.copilot.cause",
  project: "procedures.copilot.project",
  firstTextMs: "procedures.copilot.first_text_ms",
  answerMs: "procedures.copilot.answer_ms",
  tools: "procedures.copilot.tools",
  drafts: "procedures.copilot.drafts",
  /** The number of the cards of an answer. */
  cards: "procedures.copilot.cards",
  /** The count of the files of a question. */
  files: "procedures.copilot.files",
  /** The count of the files that a rule refused, and the causes. No file name goes into a signal. */
  refused: "procedures.copilot.files_refused",
  refusal: "procedures.copilot.refusal",
  /** The id of a session: on a span event and on a log record only. */
  session: "procedures.copilot.session_id",
  /** The path of the procedure of a tool or of an action. A path that the copilot cannot call is `other`. */
  procedure: "procedures.copilot.procedure",
} as const;

/** The start of a question. `warm`: the session ran. `cold`: a new session. `resumed`: a new session that got the earlier turns of the person. */
export type CopilotStart = "warm" | "cold" | "resumed";

/** The scope of a question: the open project, no project, or another kind of place of the host. The host gives a small set of kinds. */
export type CopilotScopeKind = string;

/** The outcome of a call. `left`: the reader closed the page before the end. `refused`: a rule refused the call. `dropped`: the person dropped an action. */
export type CopilotOutcome = "ok" | "left" | "refused" | "error" | "dropped";

/**
 * The cause of a stop of a session. `idle`: no message for the idle time. `evicted`: another reader needed the place. `revoked`: the reader
 * no longer reads a record that the session saw. `stuck`: an answer passed its time limit. `ended`: the process ended. `shutdown`: the host stops.
 *
 * `left`: the reader left in the middle of an answer, for example at the press of Stop, so the answer ended. `cleared`: the person cleared the chat.
 * `moved`: the history has words that the process does not know, for example from another host, so a new process reads the history again.
 */
export type CopilotStop = "idle" | "evicted" | "revoked" | "stuck" | "ended" | "shutdown" | "left" | "cleared" | "moved";

/** The procedures of the copilot. */
export type CopilotCall = "copilot.say" | "copilot.handoff" | "copilot.talk" | "copilot.stop" | "copilot.clear" | "copilot.round" | "copilot.act" | "copilot.connect" | "copilot.wake";

interface CopilotInstruments {
  readonly calls: Counter;
  readonly firstText: Histogram;
  readonly answer: Histogram;
  readonly starts: Counter;
  readonly stops: Counter;
  readonly sessions: UpDownCounter;
  readonly procedureCalls: Counter;
  readonly callDuration: Histogram;
  readonly actions: Counter;
}

/** The limits of the buckets, in seconds. The goal of the first text is 3 s. */
const BUCKETS = [0.25, 0.5, 1, 1.5, 2, 3, 5, 8, 13, 30, 60, 120];

/** The limits of the buckets of the other calls, in seconds. They read and write the memory of the process, so they are short. */
const CALL_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];

let made: { readonly provider: MeterProvider; readonly instruments: CopilotInstruments } | undefined;

/** This function gives the instruments of the global meter provider. A new provider gets new instruments. */
export function copilotInstruments(): CopilotInstruments {
  const provider = metrics.getMeterProvider();
  if (made?.provider === provider) return made.instruments;
  const meter = provider.getMeter(COPILOT_SCOPE);
  const advice = { explicitBucketBoundaries: BUCKETS };
  const instruments: CopilotInstruments = {
    calls: meter.createCounter(COPILOT_METRICS.calls, { description: "The calls of the copilot", unit: "{call}" }),
    firstText: meter.createHistogram(COPILOT_METRICS.firstText, { description: "The time from a question to the first text of its answer", unit: "s", advice }),
    answer: meter.createHistogram(COPILOT_METRICS.answer, { description: "The time from a question to the end of its answer", unit: "s", advice }),
    starts: meter.createCounter(COPILOT_METRICS.starts, { description: "The questions of the copilot, by start", unit: "{question}" }),
    stops: meter.createCounter(COPILOT_METRICS.stops, { description: "The stops of the sessions of the copilot, by cause", unit: "{session}" }),
    sessions: meter.createUpDownCounter(COPILOT_METRICS.sessions, { description: "The live sessions of the copilot", unit: "{session}" }),
    procedureCalls: meter.createCounter(COPILOT_METRICS.procedureCalls, { description: "The calls of the procedures by the copilot, by procedure and outcome", unit: "{call}" }),
    callDuration: meter.createHistogram(COPILOT_METRICS.callDuration, { description: "The time of each call of the copilot that is not a question, by call and outcome", unit: "s", advice: { explicitBucketBoundaries: CALL_BUCKETS } }),
    actions: meter.createCounter(COPILOT_METRICS.actions, { description: "The proposals, the Keeps and the Drops of the copilot, by procedure and outcome", unit: "{action}" }),
  };
  made = { provider, instruments };
  return instruments;
}

/** The log records of the copilot. Each record has the trace of its call. */
export const copilotRecords: Diagnostics = diagnostics(COPILOT_SCOPE);
