/**
 * The telemetry of the run of a copilot session: the spans `copilot.run` and `copilot.runs`, their metrics and their log records.
 *
 * - The calls are a counter by call and outcome, and their time is a histogram in seconds, by call.
 * - The ends of the steps and the tool calls of the runs are a counter by kind and state.
 * - The attributes have low cardinality. No signal has a question, an answer, a key of a person or an id of a session.
 */
import { metrics, type Counter, type Histogram, type MeterProvider } from "@opentelemetry/api";
import { diagnostics, type Diagnostics } from "@mark1russell7/otel-ts/log";
import { COPILOT_SCOPE } from "./scope.js";

/** The names of the metrics of the copilot runs. */
export const COPILOT_RUN_METRICS = {
  /** The calls, by call and outcome. */
  calls: "procedures.copilot.run.calls",
  /** The time of a call, in seconds, by call. */
  duration: "procedures.copilot.run.duration",
  /** The ends of the nodes of the runs, by kind (`step` or `tool`) and state. */
  nodes: "procedures.copilot.run.nodes",
} as const;

/** The attribute names of the spans, the metrics and the log records of the copilot runs. */
export const COPILOT_RUN_ATTRIBUTES = {
  call: "procedures.copilot.run.call",
  outcome: "procedures.copilot.run.outcome",
  kind: "procedures.copilot.run.kind",
  state: "procedures.copilot.run.state",
  /** True when the answer has a new document, false when nothing changed since the last read. */
  changed: "procedures.copilot.run.changed",
  /** The nodes of the document of the answer. */
  nodes: "procedures.copilot.run.node_count",
} as const;

/** The procedures of the copilot runs. */
export type CopilotRunCall = "copilot.run" | "copilot.runs";

/** The outcome of a call. `refused`: the caller is not the owner, or the input is wrong. */
export type CopilotRunOutcome = "ok" | "refused" | "error";

interface CopilotRunInstruments {
  readonly calls: Counter;
  readonly duration: Histogram;
  readonly nodes: Counter;
}

/** The limits of the buckets, in seconds. A read of a run is a read of memory. */
const BUCKETS = [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1];

let made: { readonly provider: MeterProvider; readonly instruments: CopilotRunInstruments } | undefined;

/** This function gives the instruments of the global meter provider. A new provider gets new instruments. */
export function copilotRunInstruments(): CopilotRunInstruments {
  const provider = metrics.getMeterProvider();
  if (made?.provider === provider) return made.instruments;
  const meter = provider.getMeter(COPILOT_SCOPE);
  const instruments: CopilotRunInstruments = {
    calls: meter.createCounter(COPILOT_RUN_METRICS.calls, { description: "The reads of the runs of the copilot sessions", unit: "{call}" }),
    duration: meter.createHistogram(COPILOT_RUN_METRICS.duration, { description: "The time of a read of the run of a copilot session", unit: "s", advice: { explicitBucketBoundaries: BUCKETS } }),
    nodes: meter.createCounter(COPILOT_RUN_METRICS.nodes, { description: "The ends of the steps and the tool calls of the copilot runs, by kind and state", unit: "{node}" }),
  };
  made = { provider, instruments };
  return instruments;
}

/** The log records of the copilot runs. Each record has the trace of its call. */
export const copilotRunRecords: Diagnostics = diagnostics(COPILOT_SCOPE);
