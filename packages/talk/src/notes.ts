/**
 * The talk of a helper in a meeting. The helper has a name and prepared notes, and it listens.
 *
 * - It stays silent until a person says its name. Then it says the note that agrees best with the question.
 * - A question is about a note when it has a word of the title or of `words`. The text of the note only orders the notes.
 * - It says only the text of a note. No model writes a sentence, so it tells no fact that the notes do not have.
 * - After its name alone, it says "Yes?" and the next text is the question.
 */

import { bm25Index, bm25Rank } from "@mark1russell7/text/bm25";
import { ENGLISH_STOP_WORDS, sStem } from "@mark1russell7/text/english-search";
import { matchKey } from "@mark1russell7/text/search";
import * as z from "zod";
import type { Talk, TalkTurn } from "./talk.js";

/** One prepared note. */
export interface TalkNote {
  /** The subject of the note, for example `Price of the plan`. A question with no word of it, and of `words`, is not about the note. */
  readonly title: string;
  /** The sentences that the helper says. */
  readonly text: string;
  /** Other words of a question about the note, for example `cost`. */
  readonly words?: readonly string[] | undefined;
}

/** The settings of a helper. */
export interface NotesTalkOptions {
  /** The name of the helper. */
  readonly name: string;
  /** Other spellings of the name, because a speech engine writes a name as it hears it. */
  readonly names?: readonly string[] | undefined;
  readonly notes: readonly TalkNote[];
}

/** The state of a helper. */
export interface NotesTalkState {
  readonly format: "talk-notes/1";
  /** True after a person said only the name: the next text is the question. */
  readonly called: boolean;
}

const StateSchema = z.object({ format: z.literal("talk-notes/1"), called: z.boolean() }).strict();

/** This function gives the words of a text that carry its subject. */
const subjectWords = (text: string): string[] =>
  matchKey(text.replace(/['’]/g, ""))
    .split(" ")
    .filter((word) => word !== "" && !ENGLISH_STOP_WORDS.has(word))
    .map(sStem);

/** This function gives the talk of a helper with prepared notes. */
export function createNotesTalk(options: NotesTalkOptions): Talk<NotesTalkState> {
  const names = [options.name, ...(options.names ?? [])].map((name) => matchKey(name)).filter((name) => name !== "");
  if (names.length === 0) throw new RangeError("The helper of a meeting needs a name.");
  const index = bm25Index(options.notes.map((note) => subjectWords([note.title, ...(note.words ?? []), note.text].join(" "))));
  const subjects = options.notes.map((note) => new Set(subjectWords([note.title, ...(note.words ?? [])].join(" "))));
  const turnOf = (called: boolean, say: readonly string[]): TalkTurn<NotesTalkState> => ({ state: { format: "talk-notes/1", called }, say, done: false });
  /** This function gives the text with no name, or `undefined` when the text does not have the name. */
  const question = (text: string): string | undefined => {
    const key = ` ${matchKey(text)} `;
    const name = names.find((each) => key.includes(` ${each} `));
    return name === undefined ? undefined : key.replace(` ${name} `, " ").trim();
  };
  return {
    kind: "notes",
    start: () => turnOf(false, []),
    readState(value) {
      const state = StateSchema.safeParse(value);
      return state.success ? state.data : undefined;
    },
    turn(state, text) {
      const asked = question(text) ?? (state.called ? text : undefined);
      if (asked === undefined) return turnOf(false, []);
      const words = subjectWords(asked);
      if (words.length === 0) return turnOf(true, state.called ? [] : ["Yes?"]);
      const best = bm25Rank(index, words).find(({ index: at }) => words.some((word) => subjects[at]!.has(word)));
      return turnOf(false, [best === undefined ? "I have no note about that." : options.notes[best.index]!.text]);
    },
  };
}
