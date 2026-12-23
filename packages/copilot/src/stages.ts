/**
 * The stages of the first words of the copilot: where the time goes from a question to the first text of its answer.
 *
 * - Each stage is a child span of the span `copilot.say`, in the one context of otel-ts. This module registers no tracer.
 * - `scope`: the first read of the open project. `session`: the take of the session of the person, with the check of its memory, and the
 *   start of a new process. `context`: the build of the message. `model`: from the send of the message to the first text of the engine.
 * - The engine of the Claude CLI adds the span `copilot.process_start`: from the start of a new process to its first line.
 * - Each stage is also a point of the histogram `procedures.copilot.stage`, by stage and start. The attributes have low cardinality.
 * - The event `end` of the stream gives the time of each stage, so a probe reads it with no sink.
 */
import { context, metrics, trace, type Context, type Histogram, type MeterProvider, type Span } from "@opentelemetry/api";
import { COPILOT_SCOPE, copilotTracer } from "./scope.js";

/** The stages of the first words, in their order. */
export const COPILOT_STAGES = ["scope", "session", "context", "model"] as const;

/** One stage of the first words. */
export type CopilotStage = (typeof COPILOT_STAGES)[number];

/** The time of each stage that ran, in milliseconds. */
export type CopilotStageTimes = Partial<Record<CopilotStage, number>>;

/** The names of the spans, the metric and the attributes of the stages. */
export const COPILOT_STAGE_NAMES = {
  /** The histogram of the time of each stage, in seconds, by stage and start. */
  metric: "procedures.copilot.stage",
  /** The attribute of the stage on a point of the histogram. */
  stage: "procedures.copilot.stage",
  /** The attribute of the start (`warm`, `cold` or `resumed`) on a point of the histogram. It is the attribute of telemetry.ts. */
  start: "procedures.copilot.start",
  /** The number of characters of the message that the context stage built. */
  messageChars: "procedures.copilot.message_chars",
  /** The span of the start of a new process of the engine, to its first line. */
  processStart: "copilot.process_start",
} as const;

/** The limits of the buckets, in seconds. The goal of the first text is 3 s. */
const BUCKETS = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 3, 5, 8, 13, 30, 60];

let made: { readonly provider: MeterProvider; readonly histogram: Histogram } | undefined;

function stageHistogram(): Histogram {
  const provider = metrics.getMeterProvider();
  if (made?.provider === provider) return made.histogram;
  const histogram = provider
    .getMeter(COPILOT_SCOPE)
    .createHistogram(COPILOT_STAGE_NAMES.metric, { description: "The time of one stage from a question of the copilot to the first text of its answer", unit: "s", advice: { explicitBucketBoundaries: BUCKETS } });
  made = { provider, histogram };
  return histogram;
}

/** The wall time of a mark of `performance.now()`, in milliseconds, for the start and the end of a span. */
const wall = (at: number): number => performance.timeOrigin + at;

/** The stages of one question. Each stage is a span under the span of the question, and its time goes into `times`. */
export class CopilotStages {
  readonly times: CopilotStageTimes = {};
  private readonly parent: Context;
  private readonly open = new Map<CopilotStage, { readonly span: Span; readonly at: number }>();

  /** `parent` is the context with the span `copilot.say`. */
  constructor(parent: Context) {
    this.parent = parent;
  }

  /** This function starts a stage at the mark `at` of `performance.now()`. A second start of the same stage has no effect. */
  start(stage: CopilotStage, at: number = performance.now()): void {
    if (this.open.has(stage) || this.times[stage] !== undefined) return;
    this.open.set(stage, { span: copilotTracer().startSpan(`copilot.${stage}`, { startTime: wall(at) }, this.parent), at });
  }

  /** This function ends a stage that runs. `attributes` go to its span. An end of a stage that does not run has no effect. */
  end(stage: CopilotStage, attributes: Readonly<Record<string, string | number>> = {}, at: number = performance.now()): void {
    const open = this.open.get(stage);
    if (open === undefined) return;
    this.open.delete(stage);
    open.span.setAttributes(attributes);
    open.span.end(wall(at));
    this.times[stage] = Math.round(at - open.at);
  }

  /** This function runs `run` as one stage. An error ends the stage too. */
  async run<T>(stage: CopilotStage, run: () => Promise<T>): Promise<T> {
    this.start(stage);
    try {
      return await run();
    } finally {
      this.end(stage);
    }
  }

  /** This function runs `run` as one stage, with no wait. */
  runNow<T>(stage: CopilotStage, run: () => T): T {
    this.start(stage);
    try {
      return run();
    } finally {
      this.end(stage);
    }
  }

  /**
   * This function ends each stage that still runs, and records the time of each stage in the histogram, by start.
   * The question calls it one time, at its end, in the context of its span.
   */
  record(start: string | undefined): void {
    for (const stage of [...this.open.keys()]) this.end(stage);
    const histogram = stageHistogram();
    context.with(this.parent, () => {
      for (const stage of COPILOT_STAGES) {
        const ms = this.times[stage];
        if (ms !== undefined) histogram.record(ms / 1000, { [COPILOT_STAGE_NAMES.stage]: stage, ...(start === undefined ? {} : { [COPILOT_STAGE_NAMES.start]: start }) });
      }
    });
  }
}

/**
 * This function starts the span of the start of a new process, in the active context. The engine ends it at the first line of the process.
 * With no active span (no question), it starts no span.
 */
export function processStartSpan(): Span | undefined {
  const parent = context.active();
  return trace.getSpan(parent) === undefined ? undefined : copilotTracer().startSpan(COPILOT_STAGE_NAMES.processStart, {}, parent);
}
