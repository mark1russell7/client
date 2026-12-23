/**
 * The telemetry of the copilot sessions: the runs, their tokens, their cost and the wakes.
 *
 * - A run is one answer of the engine. Its span is the span of its call (`copilot.say`), with the owner, the cause, the tokens and the cost.
 * - The attributes of a metric have low cardinality: the kind of the owner, the cause and the outcome. No signal has the id of a person,
 *   a question or an answer. The id of the project is on the span only (telemetry.ts).
 */
import { metrics, type Counter, type Histogram, type MeterProvider } from "@opentelemetry/api";
import type { AiSessionCause, AiSessionOwner, AiUsage } from "./session.js";
import { COPILOT_SCOPE } from "./scope.js";

/** The names of the metrics of the sessions. */
export const AI_SESSION_METRICS = {
  /** The runs, by owner, cause and outcome. */
  runs: "procedures.copilot.session.runs",
  /** The time of a run in seconds, by owner, cause and outcome. */
  runDuration: "procedures.copilot.session.run_duration",
  /** The tokens, by owner and kind: `input`, `output`, `cache_read` and `cache_write`. */
  tokens: "procedures.copilot.session.tokens",
  /** The cost in US dollars, by owner and cause. */
  cost: "procedures.copilot.session.cost",
  /** The checks of a project for a change, by outcome: `ran`, `same` or `first`. */
  wakes: "procedures.copilot.session.wakes",
  /** The messages that lost their host and got a new one. */
  recovered: "procedures.copilot.session.recovered",
} as const;

/** The attribute names of the sessions. The tokens on a span have the names of the semantic conventions for generative AI. */
export const AI_SESSION_ATTRIBUTES = {
  owner: "procedures.copilot.session.owner",
  cause: "procedures.copilot.session.cause",
  outcome: "procedures.copilot.session.outcome",
  tokenKind: "procedures.copilot.session.token_kind",
  costUsd: "procedures.copilot.session.cost_usd",
  inputTokens: "gen_ai.usage.input_tokens",
  outputTokens: "gen_ai.usage.output_tokens",
} as const;

interface AiSessionInstruments {
  readonly runs: Counter;
  readonly runDuration: Histogram;
  readonly tokens: Counter;
  readonly cost: Counter;
  readonly wakes: Counter;
  readonly recovered: Counter;
}

let made: { readonly provider: MeterProvider; readonly instruments: AiSessionInstruments } | undefined;

/** This function gives the instruments of the global meter provider. A new provider gets new instruments. */
export function aiSessionInstruments(): AiSessionInstruments {
  const provider = metrics.getMeterProvider();
  if (made?.provider === provider) return made.instruments;
  const meter = provider.getMeter(COPILOT_SCOPE);
  const instruments: AiSessionInstruments = {
    runs: meter.createCounter(AI_SESSION_METRICS.runs, { description: "The runs of the copilot sessions, by owner, cause and outcome", unit: "{run}" }),
    runDuration: meter.createHistogram(AI_SESSION_METRICS.runDuration, { description: "The time of a run of a copilot session", unit: "s", advice: { explicitBucketBoundaries: [0.5, 1, 2, 3, 5, 8, 13, 30, 60, 120] } }),
    tokens: meter.createCounter(AI_SESSION_METRICS.tokens, { description: "The tokens of the copilot sessions, by owner and kind", unit: "{token}" }),
    cost: meter.createCounter(AI_SESSION_METRICS.cost, { description: "The cost of the copilot sessions in US dollars, by owner and cause", unit: "{USD}" }),
    wakes: meter.createCounter(AI_SESSION_METRICS.wakes, { description: "The checks of a project for a change, by outcome", unit: "{check}" }),
    recovered: meter.createCounter(AI_SESSION_METRICS.recovered, { description: "The messages that a new host answered after a restart", unit: "{message}" }),
  };
  made = { provider, instruments };
  return instruments;
}

/** This function counts one run with its tokens and its cost. Call it in the context of the run, so an exemplar has its trace. */
export function countAiRun(owner: AiSessionOwner["kind"], cause: AiSessionCause, outcome: string, ms: number, usage: AiUsage): void {
  const { runs, runDuration, tokens, cost } = aiSessionInstruments();
  const by = { [AI_SESSION_ATTRIBUTES.owner]: owner, [AI_SESSION_ATTRIBUTES.cause]: cause };
  runs.add(1, { ...by, [AI_SESSION_ATTRIBUTES.outcome]: outcome });
  runDuration.record(ms / 1000, { ...by, [AI_SESSION_ATTRIBUTES.outcome]: outcome });
  const kinds = { input: usage.inputTokens, output: usage.outputTokens, cache_read: usage.cacheReadTokens, cache_write: usage.cacheWriteTokens };
  for (const [kind, count] of Object.entries(kinds)) if (count > 0) tokens.add(count, { [AI_SESSION_ATTRIBUTES.owner]: owner, [AI_SESSION_ATTRIBUTES.tokenKind]: kind });
  if (usage.costUsd > 0) cost.add(usage.costUsd, by);
}
