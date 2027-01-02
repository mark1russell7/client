/**
 * The telemetry of a talk. `@procedures/client` gives the span and the duration of each call, and the client of a procedure
 * carries the trace to the model. This file adds the result of each turn. No text and no name goes into it.
 */

import { metrics } from "@opentelemetry/api";

/** The name of the scope of the telemetry of this package. */
export const TALK_SCOPE = "@procedures/talk";

/** The name of the counter of the turns. */
export const TALK_TURNS = "procedures.talk.turns";

/** The attribute with the kind of the talk, for example `order`. */
export const TALK_KIND = "procedures.talk.kind";

/** The attribute with the result of a turn: `said`, `silent` or `done`. */
export const TALK_OUTCOME = "procedures.talk.outcome";

/** This function counts one turn of a talk. */
export function turnDone(kind: string, outcome: "said" | "silent" | "done"): void {
  metrics.getMeter(TALK_SCOPE).createCounter(TALK_TURNS, { unit: "{turn}", description: "The turns of the talks of this host." }).add(1, { [TALK_KIND]: kind, [TALK_OUTCOME]: outcome });
}
