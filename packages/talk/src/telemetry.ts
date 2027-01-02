/**
 * The telemetry of a talk. `@procedures/client` gives the span and the duration of each call, and the client of a procedure
 * carries the trace to the model. This file adds the result of each turn. No text and no name goes into it.
 */

import { metrics, type Attributes } from "@opentelemetry/api";

/** The name of the scope of the telemetry of this package. */
export const TALK_SCOPE = "@procedures/talk";

/** The name of the counter of the turns. */
export const TALK_TURNS = "procedures.talk.turns";

/** The attribute with the kind of the talk, for example `order`. */
export const TALK_KIND = "procedures.talk.kind";

/** The attribute with the result of a turn: `said`, `silent` or `done`. */
export const TALK_OUTCOME = "procedures.talk.outcome";

/** The name of the histogram of the wait in a page, in seconds. The wait is from the text of the person to the first sound of the answer. */
export const TALK_WAIT = "procedures.talk.wait";

/** The name of the counter of the sentences that the person interrupted. */
export const TALK_INTERRUPTIONS = "procedures.talk.interruptions";

/** The name of the counter of the calls that a page did again after an error. */
export const TALK_RETRIES = "procedures.talk.retries";

/** The attribute with the procedure of a call, for example `speech.live.push`. */
export const TALK_OPERATION = "procedures.talk.operation";

/** The name of the counter of the ended talks of a page: `done`, `stopped` or `failed`. */
export const TALK_ENDS = "procedures.talk.ends";

const pageCounter = (name: string, unit: string, description: string, attributes: Attributes = {}): void => metrics.getMeter(TALK_SCOPE).createCounter(name, { unit, description }).add(1, attributes);

/** This function records the wait for the voice. */
export function voiceStarted(seconds: number): void {
  metrics.getMeter(TALK_SCOPE).createHistogram(TALK_WAIT, { unit: "s", description: "The wait from the text of a person to the first sound of the answer.", advice: { explicitBucketBoundaries: [0.1, 0.25, 0.5, 1, 1.5, 2, 3, 5, 10] } }).record(seconds);
}

/** This function counts a sentence that the person interrupted. */
export const voiceInterrupted = (): void => pageCounter(TALK_INTERRUPTIONS, "{interruption}", "The sentences that a person interrupted.");

/** This function counts a call that the page does again. */
export const callAgain = (operation: string): void => pageCounter(TALK_RETRIES, "{retry}", "The calls that a page did again after an error.", { [TALK_OPERATION]: operation });

/** This function counts the end of a talk in a page. An error gives only its type. */
export const talkEnded = (outcome: "done" | "stopped" | "failed", error?: unknown): void =>
  pageCounter(TALK_ENDS, "{talk}", "The ended talks of a page.", { [TALK_OUTCOME]: outcome, ...(outcome === "failed" && { "error.type": error instanceof Error ? error.name : "unknown" }) });

/** This function counts one turn of a talk. */
export function turnDone(kind: string, outcome: "said" | "silent" | "done"): void {
  metrics.getMeter(TALK_SCOPE).createCounter(TALK_TURNS, { unit: "{turn}", description: "The turns of the talks of this host." }).add(1, { [TALK_KIND]: kind, [TALK_OUTCOME]: outcome });
}
