/**
 * The keeper of the copilot sessions: the port of the broker (broker.ts) to the store of the sessions.
 *
 * - `hold` waits while another host works for the session, so only one host at a time answers for one owner.
 * - `fill` gives a new process the last turns of the history. A turn whose evidence the reader no longer reads stays out.
 * - `historyTool` lets the model search the whole history, for the facts of an older turn. It obeys the same rule for the evidence.
 */
import { delay, realClock } from "@mark1russell7/algebra/clock";
import { bm25Index, bm25Rank } from "@mark1russell7/text/bm25";
import { searchWords } from "@mark1russell7/text/search";
import { z } from "zod";
import type { AiSessionCause } from "./session.js";
import type { AiHold, AiSessionStore, AiWords, Evidence } from "./session-store.js";
import { COPILOT_MEMORY, type SessionKeeper } from "./broker.js";
import { COPILOT_KEPT_FILES, type CopilotMemory } from "./memory.js";
import { evidenceUnion, lostEvidence } from "./talk.js";
import { dataText, type CopilotTool } from "./tool.js";

/** The time between two tries to claim a session that another host has, in ms. */
export const HOLD_POLL_MS = 250;

/** The limits of the tool `history`: the turns of one answer, the hits whose evidence the tool checks, and the characters of each text. */
export const HISTORY_LIMITS: Readonly<Record<"hits" | "checks" | "text", number>> = { hits: 5, checks: 20, text: 2_000 };

/** The options of the keeper. `Q` is the question of the broker. */
export interface AiKeeperOptions<Q> {
  readonly store: AiSessionStore;
  /** The longest wait for another host, in ms. */
  readonly waitMs: number;
  readonly causeOf: (question: Q) => AiSessionCause;
  readonly readerOf: (question: Q) => string;
  /** This function tells if the reader of a question still reads some evidence. */
  readonly permits: (evidence: Evidence, question: Q) => Promise<boolean>;
}

/** This function puts evidence into a memory. The tools of a session have the same memory, so it changes in its place. */
function learn(memory: CopilotMemory, evidence: Evidence): void {
  const all = evidenceUnion([memory, evidence]);
  for (const id of all.seen) memory.seen.add(id);
  for (const [key, place] of all.places) memory.places.set(key, place);
  for (const [key, proof] of all.proofs) memory.proofs.set(key, proof);
  memory.full = all.full;
}

/** This function gives the turns whose evidence the reader still reads, with that evidence. Evidence that the store lost permits nothing. */
async function permitted(store: AiSessionStore, words: readonly AiWords[], permits: (evidence: Evidence) => Promise<boolean>): Promise<readonly { readonly words: AiWords; readonly evidence: Evidence }[]> {
  const byHash = new Map([...new Set(words.map((one) => one.evidence))].map((hash) => [hash, hash === undefined ? undefined : store.evidence(hash)]));
  const lost = await lostEvidence(byHash.values(), permits);
  return words.flatMap((one) => {
    const evidence = byHash.get(one.evidence);
    return evidence === undefined || lost.has(evidence) ? [] : [{ words: one, evidence }];
  });
}

/** This function gives the keeper of the broker over the store of the sessions. */
export function aiSessionKeeper<Q>({ store, waitMs, causeOf, readerOf, permits }: AiKeeperOptions<Q>): SessionKeeper<Q> {
  return {
    readerOf,
    hold: async (key, question): Promise<AiHold | undefined> => {
      const until = performance.now() + waitMs;
      for (;;) {
        const hold = store.hold(key, causeOf(question));
        if (hold !== undefined) return hold;
        if (performance.now() >= until) return undefined;
        await delay(realClock, HOLD_POLL_MS);
      }
    },
    up: (key, { fence }) => void store.step(key, fence, "up"),
    release: (key, { fence }, { up, failed, warm }) => void store.step(key, fence, up && !failed ? "answered" : "failed", ...(warm ? [] : ["idle" as const])),
    slept: (key, { fence }) => void store.step(key, fence, "idle"),
    fill: async (key, memory, question) => {
      const newest = store.words(key, COPILOT_KEPT_FILES);
      const read = await permitted(store, newest, (evidence) => permits(evidence, question));
      const turns = read.filter((one) => one.words.answer !== "").slice(-COPILOT_MEMORY.turns);
      const files = read.flatMap((one) => one.words.files).slice(-COPILOT_KEPT_FILES);
      for (const { evidence } of [...turns, ...read.filter((one) => one.words.files.length > 0)]) learn(memory, evidence);
      memory.turns.push(...turns.map(({ words }) => ({ question: words.question.slice(0, COPILOT_MEMORY.text), answer: words.answer.slice(0, COPILOT_MEMORY.text) })));
      memory.files.push(...files);
      return read.length < newest.length;
    },
  };
}

/** A word of a search with this many characters or more agrees with each word that starts with it. A shorter word must be equal. */
const PREFIX_MIN = 2;

/** This function gives the words of each turn. It splits a turn again only when its text changed, because a history has many turns. */
function turnWords(): (turn: AiWords) => readonly string[] {
  const kept = new Map<string, { readonly question: string; readonly answer: string; readonly words: readonly string[] }>();
  return ({ id, question, answer }) => {
    const before = kept.get(id);
    if (before?.question === question && before.answer === answer) return before.words;
    const asked = searchWords(question);
    // The words of the question count two times, because they name the subject of the turn.
    const words = [...asked, ...asked, ...searchWords(answer)];
    kept.set(id, { question, answer, words });
    return words;
  };
}

/** This function gives the turns that fit a search, the best first. For an equal rank, the newer turn is first. A turn with each word is the best hit. With no such turn, a turn with one of the words is a hit too. */
function matches(turns: readonly AiWords[], wordsOf: (turn: AiWords) => readonly string[], query: string, most: number): AiWords[] {
  const newest = [...turns].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const corpus = newest.map((one) => [...wordsOf(one)]);
  const vocabulary = [...new Set(corpus.flat())];
  const asked = [...new Set(searchWords(query))].map((word) => new Set(vocabulary.filter((one) => one === word || (word.length >= PREFIX_MIN && one.startsWith(word)))));
  const ranked = bm25Rank(bm25Index(corpus), [...new Set(asked.flatMap((forms) => [...forms]))])
    .map(({ index }) => ({ turn: newest[index]!, found: asked.filter((forms) => corpus[index]!.some((word) => forms.has(word))).length }))
    .filter((one) => one.found > 0);
  const full = ranked.filter((one) => one.found === asked.length);
  return (full.length > 0 ? full : ranked).slice(0, most).map((one) => one.turn);
}

const HistoryInput = z.object({ q: z.string().trim().min(1).max(200).describe("Some words of the earlier question or answer") }).strict();

/** This function gives the tool that searches the earlier turns of a session. `question` gives the current question. */
export function historyTool<Q>(options: Pick<AiKeeperOptions<Q>, "store" | "permits">, key: string, memory: CopilotMemory, question: () => Q): CopilotTool {
  const { store, permits } = options;
  const wordsOf = turnWords();
  return {
    name: "history",
    description: "Search the earlier questions and answers of this conversation, also of weeks ago. Each hit has its time",
    input: HistoryInput,
    run: async (input) => {
      const { q } = HistoryInput.parse(input);
      const reader = question();
      const found = matches(store.words(key).filter((one) => one.answer !== ""), wordsOf, q, HISTORY_LIMITS.checks);
      const hits = (await permitted(store, found, (evidence) => permits(evidence, reader))).slice(0, HISTORY_LIMITS.hits);
      for (const { evidence } of hits) learn(memory, evidence);
      return dataText({ hits: hits.map((one) => ({ at: one.words.at, question: one.words.question.slice(0, HISTORY_LIMITS.text), answer: one.words.answer.slice(0, HISTORY_LIMITS.text) })) });
    },
  };
}
