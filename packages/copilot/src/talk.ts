/**
 * The conversation of each person with the copilot: the panel of each page shows it.
 *
 * - The key is the owner of the session (`aiSessionKey`), as for the sessions. So a page change, a reload and a second tab show the same talk.
 * - The broker keeps the short memory of the model (`CopilotMemory`). A talk is what the person saw: each question, its place and its answer.
 * - A turn names the evidence of its answer: what the model knew. A reader gets only the turns whose evidence the reader still reads.
 * - The turns are in the store of the sessions (session-store.ts), from their question on. So a restart of the host, a new device and
 *   another host show the same talk. This process has the newest turns, and the parts of an answer that runs.
 * - A project has one talk for all its readers. A reader sees the question of another person at once, and its
 *   answer at its end, after the check of its evidence.
 * - The limits of this process are `COPILOT_CHAT_MAX` for one talk, and the people and the time of `COPILOT_MEMORY`. They drop nothing of the store.
 *   When each talk of the full process has a running answer, a question of a new person gets a refusal.
 */
import { randomUUID } from "node:crypto";
import type { AiSessionCause } from "./session.js";
import type { AiSessionStore, AiTurnEnd, Evidence, OpenAiTurn, StoredAiTurn } from "./session-store.js";
import type { CopilotSeen } from "./context.js";
import { COPILOT_MEMORY } from "./broker.js";
import { CopilotRefusal } from "./errors.js";
import type { CopilotStart } from "./telemetry.js";
import { chatEnded, COPILOT_CHAT_MAX, newTurn, turnStep, type ChatTurn, type TurnStep } from "./turn.js";

/** The place of a question: the page, its title, its project, its record and the selected text. */
export type TalkPlace = Pick<CopilotSeen, "page" | "title" | "project" | "record" | "selection">;

/** One turn of a talk, as `copilot.talk` gives it. */
export interface TalkTurn extends ChatTurn {
  readonly id: string;
  /** The time of the question, as an ISO time. */
  readonly at: string;
  readonly place?: TalkPlace | undefined;
  readonly start?: CopilotStart | undefined;
  /** `change` for a turn that a change of the project started, with no question of a person. */
  readonly cause?: "change" | undefined;
  /** True for a question of another person, in the talk of a project. */
  readonly other?: true | undefined;
}

/** The answer that runs. `stop` ends it, and it is undefined before and after the work of the engine. */
export interface Leave {
  /** True after the person stopped the answer, or left a page that does not keep it. */
  left: boolean;
  stop: (() => void) | undefined;
}

/** One turn of a talk, with the answer that fills it. */
export interface TalkEntry {
  turn: TalkTurn;
  /** What the model knew for this answer: the memory of the session while the answer runs, and its copy after the end. */
  memory: Evidence | undefined;
  readonly leave: Leave;
  /** The key of the person who asked. */
  readonly author: string;
}

/** A new question. The key of the talk is the default of `author`: the talk of a person has one writer. */
export interface TalkQuestion {
  readonly question: string;
  readonly leave: Leave;
  readonly id?: string | undefined;
  readonly place?: TalkPlace | undefined;
  /** The names of the files of the question. */
  readonly files?: readonly string[] | undefined;
  readonly author?: string | undefined;
  readonly cause?: AiSessionCause | undefined;
  /** True when the answer goes on after the page leaves. */
  readonly kept?: boolean | undefined;
  /** The input that lets a host ask the question again after a restart. */
  readonly input?: unknown;
}

/** The answer of `copilot.talk`. `turns` is absent when the talk did not change after the version of the caller. */
export interface TalkAnswer {
  readonly version: string;
  readonly turns?: readonly TalkTurn[] | undefined;
}

/** The last check of the rights of one reader of a talk. */
interface TalkCheck {
  at: number;
  readonly known: WeakSet<Evidence>;
  lost: ReadonlySet<Evidence>;
  /** The number of the last change of `lost`, or 0 with no change. It is a part of the version of the reader. */
  change: number;
}

interface Talk {
  entries: TalkEntry[];
  version: string;
  usedAt: number;
  /** The number of the changes in the store that this process has. */
  rev: number;
  readonly checks: Map<string, TalkCheck>;
}

/** This function gives what all the parts of some evidence have together. */
export function evidenceUnion(parts: readonly Evidence[]): Evidence {
  const proofs: Evidence["proofs"] = new Map();
  for (const [key, proof] of parts.flatMap((one) => [...one.proofs])) {
    const before = proofs.get(key);
    proofs.set(key, before?.keys === undefined || proof.keys === undefined ? proof : { ...proof, keys: new Set([...before.keys, ...proof.keys]) });
  }
  return { seen: new Set(parts.flatMap((one) => [...one.seen])), places: new Map(parts.flatMap((one) => [...one.places])), proofs, full: parts.some((one) => one.full) };
}

/** This function gives the parts of some evidence that a reader no longer reads. It asks for all of them together first, because most readers lost nothing. */
export async function lostEvidence(evidence: Iterable<Evidence | undefined>, permits: (one: Evidence) => Promise<boolean>): Promise<ReadonlySet<Evidence>> {
  const all = [...new Set(evidence)].filter((one) => one !== undefined);
  const lost = new Set<Evidence>();
  if (all.length === 0 || (all.length > 1 && (await permits(evidenceUnion(all))))) return lost;
  for (const one of all) if (!(await permits(one))) lost.add(one);
  return lost;
}

/** The talks of all the people. */
export class CopilotTalks {
  private readonly now: () => number;
  private readonly store: AiSessionStore | undefined;
  private readonly stepOf: TurnStep;
  private readonly talks = new Map<string, Talk>();
  /** A new process has another name, so a version of the process before does not fit. */
  private readonly process = randomUUID();
  private changes = 0;
  /** The version of a person with no talk. No change gives it, so a version of a dropped talk does not agree with it. */
  private readonly empty = `${this.process}-0`;

  /** `step` puts an event into a turn. A host with events of its own gives a step that wraps `turnStep`. */
  constructor(now: () => number = Date.now, store?: AiSessionStore, step: TurnStep = turnStep) {
    this.now = now;
    this.store = store;
    this.stepOf = step;
  }

  /** The number of the people with a talk. It is not more than `COPILOT_MEMORY.people`. */
  get size(): number {
    return this.talks.size;
  }

  /** This function puts a new question into a talk and into the store. It refuses an id that the talk has. */
  begin(key: string, { question, leave, id = randomUUID(), place, files, author = key, cause = "message", kept = false, input = {} }: TalkQuestion): TalkEntry {
    const talk = this.synced(key) ?? this.talkOf(key);
    const refusal = (): Error => new CopilotRefusal("the copilot has this question. Ask with a new turn id");
    if (talk.entries.some((one) => one.turn.id === id)) throw refusal();
    const turn: TalkTurn = { ...newTurn(question, files), id, at: new Date(this.now()).toISOString(), ...(place === undefined ? {} : { place }), ...(cause === "change" ? { cause } : {}) };
    const entry: TalkEntry = { turn, memory: undefined, leave, author };
    if (this.store !== undefined) {
      const rev = this.store.begin(key, { id, author, cause, kept, input, turn });
      if (rev === undefined) throw refusal();
      this.follow(talk, rev);
    }
    talk.entries.push(entry);
    this.trim(talk);
    this.touch(talk);
    return entry;
  }

  /** This function puts a message that lost its host back into the talk, for an answer of this host. */
  adopt(key: string, author: string, open: OpenAiTurn, leave: Leave): TalkEntry {
    const talk = this.synced(key) ?? this.talkOf(key);
    const { question, id, at, place, cause, files } = open.turn as TalkTurn;
    const entry: TalkEntry = { turn: { ...newTurn(question, files), id, at, ...(place === undefined ? {} : { place }), ...(cause === undefined ? {} : { cause }) }, memory: undefined, leave, author };
    const before = talk.entries.findIndex((one) => one.turn.id === id);
    talk.entries.splice(before < 0 ? talk.entries.length : before, before < 0 ? 0 : 1, entry);
    this.touch(talk);
    return entry;
  }

  /**
   * This function puts the end of an answer into the store, with a copy of what the model knew. It gives the number of the words of the
   * session after it. When the turn is no longer in the store of this host, it gives undefined.
   */
  end(key: string, entry: TalkEntry, state: TalkTurn["state"], words?: AiTurnEnd["words"]): number | undefined {
    if (entry.memory !== undefined) entry.memory = evidenceUnion([entry.memory]);
    const done = this.store?.end(key, entry.turn.id, { turn: { ...entry.turn, state }, evidence: entry.memory, words });
    const talk = this.talks.get(key);
    if (done !== undefined && talk !== undefined) this.follow(talk, done.rev);
    this.set(key, entry, { state });
    return done?.epoch;
  }

  /** This function drops the oldest ended turns over the limits. A turn that runs stays, so a stop finds it. */
  private trim(talk: Talk): void {
    for (let chars = talk.entries.reduce((sum, one) => sum + size(one.turn), 0); talk.entries.length > 1 && (talk.entries.length > COPILOT_CHAT_MAX.turns || chars > COPILOT_CHAT_MAX.chars); ) {
      const at = talk.entries.findIndex((one) => chatEnded(one.turn));
      if (at < 0) break;
      chars -= size(talk.entries.splice(at, 1)[0]!.turn);
    }
  }

  /** This function puts one event of the answer into its turn. An event after the talk was cleared changes nothing that a person sees. */
  step(key: string, entry: TalkEntry, event: unknown): void {
    this.set(key, entry, this.stepOf(entry.turn, event));
  }

  /** This function changes fields of a turn, for example its state at the end. */
  set(key: string, entry: TalkEntry, fields: Partial<TalkTurn>): void {
    entry.turn = { ...entry.turn, ...fields };
    const talk = this.talks.get(key);
    if (talk?.entries.includes(entry) === true) this.touch(talk);
  }

  /**
   * This function gives a talk to a reader, or only its version when nothing changed after the version `after`.
   * `permits` tells if the reader still reads some evidence. A check stays for `keepMs`. After a refusal, the reader does not get the turns of that evidence.
   */
  async read(key: string, after: string | undefined, permits: (evidence: Evidence) => Promise<boolean>, keepMs: number, reader: string = key): Promise<TalkAnswer> {
    const talk = this.synced(key);
    // A read makes no talk, so a reader with no question takes no place of the people.
    if (talk === undefined) return this.empty === after ? { version: this.empty } : { version: this.empty, turns: [] };
    let check = talk.checks.get(reader);
    if (check === undefined) talk.checks.set(reader, (check = { at: -Infinity, known: new WeakSet(), lost: new Set(), change: 0 }));
    // The entries that the answer shows are the entries of the check, also when an answer ends during the check.
    const entries = talk.entries.map((one) => ({ turn: one.turn, memory: one.memory, own: one.author === reader }));
    const { version } = talk;
    // The answer of another person never goes out before the check of its evidence.
    const strange = entries.some((one) => !one.own && one.memory !== undefined && !check.known.has(one.memory));
    if (strange || this.now() - check.at >= keepMs) {
      const lost = await lostEvidence(entries.map((one) => one.memory), permits);
      if (lost.size !== check.lost.size || [...lost].some((one) => !check.lost.has(one))) check.change = ++this.changes;
      check.lost = lost;
      for (const { memory } of entries) if (memory !== undefined) check.known.add(memory);
      check.at = this.now();
    }
    const mine = check.change === 0 ? version : `${version}.${check.change}`;
    if (mine === after) return { version: mine };
    const { lost } = check;
    return { version: mine, turns: entries.filter((one) => one.memory === undefined || !lost.has(one.memory)).map((one) => (one.own ? one.turn : strangeTurn(one.turn))) };
  }

  /** This function makes the next read check the rights again, for example after the broker refused a memory. */
  recheck(key: string): void {
    for (const check of this.talks.get(key)?.checks.values() ?? []) check.at = -Infinity;
  }

  /** This function stops the running answers of a person in a talk, or only the one of a turn. It gives their number. */
  stop(key: string, id?: string, author: string = key): number {
    const open = (this.talks.get(key)?.entries ?? []).filter((one) => one.author === author && !chatEnded(one.turn) && !one.leave.left && (id === undefined || one.turn.id === id));
    for (const { leave } of open) {
      leave.left = true;
      leave.stop?.();
    }
    return open.length;
  }

  /** This function drops the talk of a person, also from the store. It keeps the place of the talk, so the version of another tab is old. */
  clear(key: string): void {
    this.store?.clear(key);
    const talk = this.talks.get(key);
    if (talk === undefined) return;
    talk.rev = this.store?.rev(key) ?? 0;
    talk.entries = [];
    this.touch(talk);
  }

  /** This function drops each talk with no use for the time of a memory from this process. The store keeps it. */
  sweep(): void {
    const now = this.now();
    for (const [key, talk] of this.talks) if (now - talk.usedAt >= COPILOT_MEMORY.ms && talk.entries.every((one) => chatEnded(one.turn))) this.talks.delete(key);
  }

  /**
   * This function gives the talk of a key with the changes of the other hosts and of the time before the start of this process.
   * An answer that runs in this process stays as it is. A key with no turn in the store gets no talk.
   */
  private synced(key: string): Talk | undefined {
    const talk = this.talks.get(key);
    if (this.store === undefined) return talk;
    const rev = this.store.rev(key);
    if (talk?.rev === rev) return talk;
    const rows = this.store.turns(key, COPILOT_CHAT_MAX.turns);
    if (talk === undefined && rows.length === 0) return undefined;
    const next = talk ?? this.talkOf(key);
    const live = new Map(next.entries.filter((one) => !chatEnded(one.turn) && one.leave !== NO_LEAVE).map((one) => [one.turn.id, one]));
    const kept = new Map<string, Evidence | undefined>();
    next.entries = rows.map((row) => live.get(row.id) ?? this.stored(row, kept));
    next.rev = rev;
    this.trim(next);
    this.touch(next);
    return next;
  }

  /** This function gives the entry of a turn of the store. The turns with the same evidence share it, so one check is enough for them. */
  private stored({ turn, author, evidence }: StoredAiTurn, kept: Map<string, Evidence | undefined>): TalkEntry {
    if (evidence !== undefined && !kept.has(evidence)) kept.set(evidence, this.store?.evidence(evidence) ?? { ...evidenceUnion([]), full: true });
    return { turn: turn as TalkTurn, author, memory: evidence === undefined ? undefined : kept.get(evidence), leave: NO_LEAVE };
  }

  /** This function follows a change that this process made. A jump of more than one tells of a change of another host, which the next read gets. */
  private follow(talk: Talk, rev: number): void {
    if (rev === talk.rev + 1) talk.rev = rev;
  }

  private touch(talk: Talk): void {
    talk.version = `${this.process}-${++this.changes}`;
    talk.usedAt = this.now();
  }

  private talkOf(key: string): Talk {
    const kept = this.talks.get(key);
    if (kept !== undefined) return kept;
    if (this.talks.size >= COPILOT_MEMORY.people) {
      // Only a talk with no running answer leaves, because a stop must find a running answer. With none, the new person waits.
      const oldest = [...this.talks].filter(([, talk]) => talk.entries.every((one) => chatEnded(one.turn))).sort(([, a], [, b]) => a.usedAt - b.usedAt)[0];
      if (oldest === undefined) throw new CopilotRefusal("the copilot helps other people at this time. Ask again in a minute");
      this.talks.delete(oldest[0]);
    }
    const talk: Talk = { entries: [], version: "", usedAt: 0, rev: 0, checks: new Map() };
    this.touch(talk);
    this.talks.set(key, talk);
    return talk;
  }
}

/** The leave of a turn that no answer of this process fills. */
const NO_LEAVE: Leave = Object.freeze({ left: false, stop: undefined });

/** This function gives the turn of another person. An answer that runs is not in it, because its evidence still grows. */
function strangeTurn(turn: TalkTurn): TalkTurn {
  return chatEnded(turn) ? { ...turn, other: true } : { id: turn.id, at: turn.at, question: turn.question, answer: "", shows: [], drafts: [], state: "asked", other: true };
}

/** This function gives the approximate size of a turn, in characters. */
function size(turn: TalkTurn): number {
  return JSON.stringify(turn).length;
}
