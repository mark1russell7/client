/**
 * What one session of the copilot knows: its last turns, its files, and the records that the model saw.
 * The broker checks it before each question, and the store keeps the part that decides who reads an answer.
 */
import type { SeenIds } from "./tool.js";

/** One question and its answer, in the memory of a person. */
export interface CopilotTurn {
  readonly question: string;
  readonly answer: string;
}

/** A project that the sessions of a person read, with the choice of the page (for example a workspace) at that time. */
export interface CopilotPlace {
  readonly project: string;
  readonly choice: string | undefined;
}

/** A call of a procedure that the model has in its memory. `procedure-tools.ts` makes the call again before the next question. */
export interface CallProof {
  readonly path: string;
  readonly input: unknown;
  readonly choice: string | undefined;
  /** The names of the records of the answer. A connected tool has none, because only its grant counts. */
  readonly keys: ReadonlySet<string> | undefined;
}

/** The most files that a memory keeps. The oldest file leaves first. */
export const COPILOT_KEPT_FILES = 20;

/** A file that the person attached to a question. The bytes are in the media store of the host, under the SHA-256. */
export interface CopilotKept {
  readonly name: string;
  readonly kind: "text" | "image" | "pdf";
  readonly type: string;
  readonly size: number;
  /** The id of the bytes in the blob store: their SHA-256. */
  readonly sha256: string;
}

/** What one session knows. The broker makes it from the history of the store when the session starts. */
export interface CopilotMemory {
  readonly turns: CopilotTurn[];
  /** The files of the earlier turns, the oldest first. */
  readonly files: CopilotKept[];
  readonly seen: SeenIds;
  readonly places: Map<string, CopilotPlace>;
  readonly proofs: Map<string, CallProof>;
  /** True when the person made more calls than the proofs can hold. Then nothing proves the memory, and the next question starts a new one. */
  full: boolean;
}

/** This function gives a memory that knows nothing. */
export function emptyMemory(): CopilotMemory {
  return { turns: [], files: [], seen: new Set(), places: new Map(), proofs: new Map(), full: false };
}
