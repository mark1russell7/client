/**
 * The record of a talk. A talk is a set of turns: the person says a text, and the talk gives the sentences to say and its
 * new state. The state is plain data and goes with each call, so a host keeps nothing between two turns.
 */

import type { ProcedureContext } from "@procedures/client";

/** What a turn knows next to its text. */
export interface TalkContext extends Pick<ProcedureContext, "client"> {
  /** The count of the last sentences that the person did not hear to their end, because the person spoke. The default is 0. */
  readonly unheard?: number | undefined;
}

/** One turn of a talk. */
export interface TalkTurn<State> {
  /** The state for the next turn. */
  readonly state: State;
  /** The sentences for the voice, in sequence. An empty list is silence. */
  readonly say: readonly string[];
  /** True when the talk is complete. */
  readonly done: boolean;
  /** The data for a screen, for example the order with its prices. */
  readonly view?: unknown;
}

/** A talk of a host. */
export interface Talk<State = unknown> {
  /** The kind of the talk, for the telemetry: a fixed word of the code, and not a name of a person. */
  readonly kind: string;
  /** The sentences after a sound that the speech engine could not read. Without them, the talk stays silent. */
  readonly missed?: readonly string[] | undefined;
  /** This function gives the first turn, before the person says a text. */
  start(): TalkTurn<State>;
  /** This function reads a state that comes back from a caller. A state that is not correct gives `undefined`. */
  readState(value: unknown): State | undefined;
  /** This function gives the turn for a text of the person. */
  turn(state: State, text: string, ctx: TalkContext): TalkTurn<State> | Promise<TalkTurn<State>>;
}
