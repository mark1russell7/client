/**
 * The procedures of `@procedures/talk` as data. An import of this file registers nothing.
 *
 * `talk.start` and `talk.turn` need the talks of a host, so `talkModule` has no procedure. A host gives its talks to
 * `createTalkModule()`.
 */

import { createProcedure, defineModule, ServerError, type AnyProcedure, type Effects, type ProcedureContext, type ProcedureModule } from "@procedures/client";
import * as z from "zod";
import type { Talk, TalkTurn } from "./talk.js";
import { turnDone } from "./telemetry.js";

/** The most characters of a text of the person. */
export const MOST_TEXT = 2000;

/** The input of `talk.start`. */
export interface TalkStartInput {
  /** The name of the talk on the host. */
  readonly talk: string;
}

/** The input of `talk.turn`. */
export interface TalkTurnInput extends TalkStartInput {
  /** The state of the turn before. */
  readonly state?: unknown;
  /** The text of the person. */
  readonly text: string;
  /** The count of the last sentences that the person did not hear to their end. The default is 0. */
  readonly unheard?: number | undefined;
}

/** The output of a turn: the state for the next call, the sentences for the voice, and the data for a screen. */
export interface TalkOutput {
  readonly state?: unknown;
  readonly say: string[];
  readonly done: boolean;
  readonly view?: unknown;
  /** The sentences after a sound that the speech engine could not read. Only `talk.start` gives them. */
  readonly missed?: string[] | undefined;
}

const Name = z.string().min(1).max(64);

/** The schema of the input of `talk.start`. */
export const TalkStartInputSchema: z.ZodType<TalkStartInput> = z.object({ talk: Name }).strict();

/** The schema of the input of `talk.turn`. */
export const TalkTurnInputSchema: z.ZodType<TalkTurnInput> = z.object({ talk: Name, state: z.unknown(), text: z.string().max(MOST_TEXT), unheard: z.number().int().min(0).optional() }).strict();

/** The schema of the output of the two procedures. */
export const TalkOutputSchema: z.ZodType<TalkOutput> = z.object({ state: z.unknown(), say: z.array(z.string()), done: z.boolean(), view: z.unknown().optional(), missed: z.array(z.string()).optional() });

/** A talk changes nothing on the host: its state goes with each call. */
const TALK_EFFECTS: Effects = { reads: [], writes: [] };

/** The settings of a host. */
export interface TalkHostOptions {
  /** The talks of the host by name. */
  readonly talks: Readonly<Record<string, Talk>>;
  /** The procedures that the talks call, for example `llm.structured` with `understandWithModel`. */
  readonly calls?: readonly string[] | undefined;
}

/** This function gives the procedures with the talks of a host. */
export function createTalkProcedures({ talks, calls }: TalkHostOptions): AnyProcedure[] {
  const talkOf = (name: string): Talk => {
    const talk = Object.hasOwn(talks, name) ? talks[name] : undefined;
    if (talk === undefined) throw new ServerError("This host has no talk with that name.", "NOT_FOUND");
    return talk;
  };
  const outputOf = (talk: Talk, turn: TalkTurn<unknown>): TalkOutput => {
    turnDone(talk.kind, turn.done ? "done" : turn.say.length === 0 ? "silent" : "said");
    return { state: turn.state, say: [...turn.say], done: turn.done, ...(turn.view !== undefined && { view: turn.view }) };
  };
  return [
    createProcedure()
      .path(["talk", "start"])
      .input(TalkStartInputSchema)
      .output(TalkOutputSchema)
      .meta({ description: "Start a talk of the host: give its first state and the sentences of the greeting", args: ["talk"], output: "json", effects: TALK_EFFECTS })
      .handler(async (input: TalkStartInput): Promise<TalkOutput> => {
        const talk = talkOf(input.talk);
        return { ...outputOf(talk, talk.start()), ...(talk.missed !== undefined && { missed: [...talk.missed] }) };
      })
      .build(),
    createProcedure()
      .path(["talk", "turn"])
      .input(TalkTurnInputSchema)
      .output(TalkOutputSchema)
      .meta({
        description: "Do one turn of a talk: give the sentences that answer a text of the person, and the new state",
        args: ["talk", "text"],
        output: "json",
        effects: TALK_EFFECTS,
        ...(calls !== undefined && { calls: [...calls] }),
      })
      .handler(async (input: TalkTurnInput, ctx: ProcedureContext): Promise<TalkOutput> => {
        const talk = talkOf(input.talk);
        const state = talk.readState(input.state);
        if (state === undefined) throw new ServerError("The state is not a state of this talk. Start the talk again.", "VALIDATION_ERROR");
        return outputOf(talk, await talk.turn(state, input.text, { client: ctx.client, unheard: input.unheard }));
      })
      .build(),
  ];
}

/** The module of `@procedures/talk` with no procedure. The procedures come from `createTalkModule()`. */
export const talkModule: ProcedureModule = defineModule("@procedures/talk", []);

export default talkModule;

/** This function gives the module with the talks of a host. */
export function createTalkModule(options: TalkHostOptions): ProcedureModule {
  return defineModule("@procedures/talk", createTalkProcedures(options));
}
