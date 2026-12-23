/**
 * One turn of the chat with the copilot, and its change at each event of the stream of `copilot.say`.
 *
 * - The panel of a page and the talk of the host use the same step. So a page that reloads shows the same turn.
 * - An event that `turnStep` does not know changes nothing. A host with events of its own wraps the step, and gives the wrapper to `CopilotTalks`.
 * - This module reaches no Node.js built-in, so a page can use it.
 */
import { isRecord, textOf } from "@mark1russell7/optional/read";

/** The most turns of one conversation, and the most characters of them. The oldest turns leave first. */
export const COPILOT_CHAT_MAX = { turns: 20, chars: 400_000 } as const;

/** A message that the copilot wrote. It goes out only at a press of the person. */
export interface ChatDraft {
  readonly title: string;
  readonly text: string;
}

/** The states of a turn that ended. */
const ENDED_STATES = ["done", "stopped", "failed"] as const;

/** The state of a turn. A turn in `asked`, `looking` or `answering` waits for a part of its answer. */
export type ChatState = "asked" | "looking" | "answering" | (typeof ENDED_STATES)[number];

/** One turn of the chat: a question of the person and its answer. */
export interface ChatTurn {
  readonly question: string;
  readonly answer: string;
  /** The rich parts of the answer, for example a table: the events `show`, with no field `type`. The host gives them their form. */
  readonly shows: readonly Readonly<Record<string, unknown>>[];
  readonly drafts: readonly ChatDraft[];
  /** The names of the files of the question. */
  readonly files?: readonly string[] | undefined;
  readonly state: ChatState;
}

/** The step of a turn: the turn after one event of the stream. */
export type TurnStep = <T extends ChatTurn>(turn: T, event: unknown) => T;

/** This function tells if the answer of a turn ended. */
export function chatEnded(turn: Pick<ChatTurn, "state">): boolean {
  return ENDED_STATES.some((state) => state === turn.state);
}

/** This function gives the turn of a new question, with the names of its files. */
export function newTurn(question: string, files: readonly string[] = []): ChatTurn {
  return { question, answer: "", shows: [], drafts: [], state: "asked", ...(files.length === 0 ? {} : { files }) };
}

/** This function reads the title and the text of a draft, or gives undefined. */
function draftOf(event: Readonly<Record<string, unknown>>): ChatDraft | undefined {
  const title = textOf(event, "title");
  const text = textOf(event, "text");
  return title === undefined || text === undefined ? undefined : { title, text };
}

/** This function gives the turn after one event of the stream of `copilot.say`. An event that it does not know changes nothing. */
export function turnStep<T extends ChatTurn>(turn: T, event: unknown): T {
  if (!isRecord(event)) return turn;
  switch (event["type"]) {
    case "text":
      return typeof event["text"] === "string" ? { ...turn, answer: turn.answer + event["text"], state: "answering" } : turn;
    case "tool":
      return { ...turn, state: "looking" };
    case "show": {
      const { type: _type, ...show } = event;
      return { ...turn, shows: [...turn.shows, show] };
    }
    case "draft": {
      const draft = draftOf(event);
      return draft === undefined ? turn : { ...turn, drafts: [...turn.drafts, draft] };
    }
    case "end":
      return { ...turn, state: "done" };
    case "stopped":
      return { ...turn, state: "stopped" };
    default:
      return turn;
  }
}
