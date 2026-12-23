/**
 * The broker of the copilot sessions: one headless session for each signed-in person, shared by all the tabs.
 * A project has one session too, shared by the people who read the project. A project is a named scope of the host.
 *
 * - The key of a session is its owner (`aiSessionKey`): a person, with the key that the host gives, or a project. The key of a person has
 *   no project, no tab and no choice of a page. Thus a second tab joins the session that runs, and the broker starts no second process.
 * - A session takes its place before the first await, so two questions at one time start one session. The second question waits for the first.
 * - A session ends after `COPILOT_IDLE_MS` with no question. A worker of the service calls `sweep` (`copilotLoop`).
 * - The keeper (`SessionKeeper`) has the record of each session and its history in a store. A new process gets the last turns from it, also after a
 *   restart of the host. Before a question, the keeper claims the session, so one host at a time works for one owner.
 * - Before each question, `permits` checks the records of the memory again. A refusal ends the session. The next one starts with only the
 *   turns that the reader still reads.
 * - `sessionsFor` is the capacity law: the sessions that an amount of memory holds.
 * - `prestart` starts the session of a person before the first question, for example when the person types in the box.
 *   It takes only a free place, and a session with no question ends after `COPILOT_PRESTART_IDLE_MS`.
 */
import { randomUUID } from "node:crypto";
import { seconds } from "@procedures/client";
import { workerLoop, type Clock, type WorkerLoop } from "@mark1russell7/service";
import type { AiUsage } from "./session.js";
import type { AiHold } from "./session-store.js";
import { CopilotRefusal, CopilotStopped } from "./errors.js";
import type { CopilotTool, SeenIds } from "./tool.js";
import { COPILOT_ATTRIBUTES as A, copilotInstruments, copilotRecords, type CopilotStart, type CopilotStop } from "./telemetry.js";

/** The memory of one session, in MB. A host with a memory lease takes this amount for each process. */
export const COPILOT_SESSION_MB = 900;

/** The memory that a host gives to all the sessions by default, in GB. */
export const COPILOT_BUDGET_GB = 4;

/** This function is the capacity law of the sessions: the most sessions whose leases fit in an amount of memory, in GB. */
export function sessionsFor(gb: number): number {
  return Math.floor((gb * 1000) / COPILOT_SESSION_MB);
}

/** The most sessions at one time, for all the people. */
export const COPILOT_MAX: number = sessionsFor(COPILOT_BUDGET_GB);

/** The time with no question after which a session ends. */
export const COPILOT_IDLE_MS: number = 30 * 60_000;

/** The time after which a session that started before its first question ends, when no question came. */
export const COPILOT_PRESTART_IDLE_MS: number = 5 * 60_000;

/** The time between two sweeps of the idle sessions, in seconds. */
export const COPILOT_SWEEP_S = 30;

/** The limits of a memory (the turns, and the characters of each text) and of the talks in this process (the people, and the time with no question). */
export const COPILOT_MEMORY: Readonly<Record<"turns" | "text" | "people" | "ms", number>> = { turns: 6, text: 2_000, people: 50, ms: 24 * 3_600_000 };

/** What an engine gives during an answer: a part of the text, or the name of a tool that the model uses. The end of the answer gives its tokens and its cost. */
export type EngineEvent = { readonly type: "text"; readonly text: string } | { readonly type: "tool"; readonly name: string } | EngineUsage;

/** The tokens and the cost of one answer. It goes into the record of the run, and not into the stream of the reader. */
export interface EngineUsage extends AiUsage {
  readonly type: "usage";
}

/** A file that goes to the model as a block of its own: an image or a PDF. A text file goes inside the text of the question. */
export interface EngineFile {
  readonly kind: "image" | "pdf";
  readonly name: string;
  /** The media type: `image/png`, `image/jpeg`, `image/gif`, `image/webp` or `application/pdf`. */
  readonly type: string;
  /** The bytes in base64. */
  readonly data: string;
}

/** One warm session of an engine. */
export interface EngineSession {
  /** This function sends one question, with its image and PDF files, and gives the answer as it comes. It ends at the end of the answer. After `stop()`, it throws. */
  ask(text: string, files?: readonly EngineFile[]): AsyncIterable<EngineEvent>;
  /** This function stops the session. A second call has no effect. */
  stop(): Promise<void>;
  /** A promise that resolves when the session ended, for each cause. It does not reject. */
  readonly ended: Promise<void>;
}

/** The engine of the copilot: it starts a session with the instructions and the read-only tools. */
export interface CopilotEngine {
  start(options: { readonly system: string; readonly tools: readonly CopilotTool[] }): Promise<EngineSession>;
}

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

/**
 * The port of the broker to the record and the history of the sessions (copilot.ts, over session-store.ts).
 * A broker with no keeper has sessions in this process only, and a new session then knows nothing.
 */
export interface SessionKeeper<Q> {
  /** This function claims a session for a question. It waits while another host works for the session, and then gives undefined. */
  hold(key: string, question: Q): Promise<AiHold | undefined>;
  /** This function tells that the engine is ready for the question. */
  up(key: string, hold: AiHold): void;
  /** This function gives the session free after the question. `warm` is false when its process ended. */
  release(key: string, hold: AiHold, state: { readonly up: boolean; readonly failed: boolean; readonly warm: boolean }): void;
  /** This function tells that the process of a free session ended. */
  slept(key: string, hold: AiHold): void;
  /** This function puts the earlier turns that the reader reads into an empty memory. It gives true when it left out a turn. */
  fill(key: string, memory: CopilotMemory, question: Q): Promise<boolean>;
  /** This function gives the name of the reader of a question. A session with a hidden turn starts again for another reader. */
  readerOf(question: Q): string;
}

/** This function claims a session for a question, or refuses the question while another host works for the session. */
async function claimed<Q>(keeper: SessionKeeper<Q>, key: string, question: Q): Promise<AiHold> {
  const hold = await keeper.hold(key, question);
  if (hold === undefined) throw new CopilotRefusal("this session works on another computer. Ask again in a minute");
  return hold;
}

/**
 * This function gives the error of an answer that ended because its session stopped, with the words for the cause.
 * The stop of the host is an expected reason (`CopilotStopped`). An answer over the time limit and a process that ended are faults.
 */
export function stopError(cause: CopilotStop | undefined, error: unknown): unknown {
  if (cause === "shutdown") return new CopilotStopped("The copilot restarts, so the answer stopped. Ask again in a minute.", { cause: error });
  if (cause === "stuck") return new Error("The copilot took too long, so its host stopped the answer. Ask a shorter question.", { cause: error });
  return error;
}

/** One session of the broker. `Q` is the reader of a question. */
export interface CopilotSession<Q> {
  /** The id of the session, for the telemetry. It names no person. */
  readonly id: string;
  readonly key: string;
  readonly memory: CopilotMemory;
  engine: EngineSession | undefined;
  /** The reader of the current question. Between two questions there is none, so a tool reads nothing. */
  question: Q | undefined;
  /** The end of the current question, or undefined for a free session. */
  busy: { readonly done: Promise<void>; readonly free: () => void } | undefined;
  /** The project state that the session got last. */
  digest: string | undefined;
  /** True until the first question of a resumed session gets the earlier turns. */
  resume: boolean;
  /** The claim of the last question, and true while the engine works for it. */
  hold: AiHold | undefined;
  up: boolean;
  /** The number of the history that the process knows (`epoch` of session-store.ts). Another number tells that another host added words. */
  epoch: number | undefined;
  /** The reader for whom the history left out a turn, or undefined when it left out none. */
  cutFor: string | undefined;
  usedAt: number;
  gone: boolean;
  /** Why the session is gone. A session that runs has none. */
  cause?: CopilotStop;
}

/** The ports and the limits of the broker. */
export interface CopilotSessionsOptions<Q> {
  readonly engine: CopilotEngine;
  /** The instructions of a session. A function gives them by the key of the session. */
  readonly system: string | ((key: string) => string);
  readonly keeper?: SessionKeeper<Q> | undefined;
  /** This function gives the tools of a session. A tool takes its reader from `session.question` at each call. */
  readonly tools: (session: CopilotSession<Q>) => readonly CopilotTool[];
  /** This function tells if the reader of a question still reads each record of a memory. */
  readonly permits: (memory: CopilotMemory, question: Q) => Promise<boolean>;
  readonly max?: number | undefined;
  readonly idleMs?: number | undefined;
  /** The idle time of a session that started before its first question and had no question yet. */
  readonly prestartIdleMs?: number | undefined;
  /** The wall time in milliseconds. */
  readonly now?: (() => number) | undefined;
}

/** The sessions of all the people and of the projects that have a process or start one. */
export class CopilotSessions<Q> {
  private readonly options: CopilotSessionsOptions<Q>;
  private readonly held = new Map<string, CopilotSession<Q>>();
  /** The sessions that `prestart` began, until their first question. */
  private readonly unasked = new WeakSet<CopilotSession<Q>>();
  private closed = false;

  constructor(options: CopilotSessionsOptions<Q>) {
    this.options = options;
  }

  /** The number of the sessions that run at this time. */
  get size(): number {
    return this.held.size;
  }

  /** This function gives the session of a person, with the question as its current work. It waits for the question before of the same person. */
  async take(key: string, question: Q): Promise<{ readonly session: CopilotSession<Q>; readonly start: CopilotStart }> {
    for (;;) {
      if (this.closed) throw new CopilotStopped("The copilot stops. Ask again in a minute.");
      const session = this.held.get(key);
      if (session === undefined) return this.create(key, question);
      if (session.busy !== undefined) {
        await session.busy.done;
        continue;
      }
      // The question takes the session before the check, because the check waits. So no other question comes between the two.
      this.occupy(session, question);
      let refusal: CopilotStop | undefined = "revoked";
      try {
        refusal = await this.unfit(session, question);
      } finally {
        if (refusal !== undefined) {
          await this.end(session, refusal);
          this.free(session, true);
        }
      }
      if (refusal !== undefined) continue;
      this.unasked.delete(session);
      if (!session.gone) return this.working(session, "warm");
      this.free(session, true);
    }
  }

  /** This function claims a free session for a question, and gives the cause of its end when the process cannot answer the question. */
  private async unfit(session: CopilotSession<Q>, question: Q): Promise<CopilotStop | undefined> {
    const { keeper } = this.options;
    if (keeper === undefined) return (await this.options.permits(session.memory, question)) ? undefined : "revoked";
    session.hold = await claimed(keeper, session.key, question);
    if (this.unasked.has(session)) {
      await this.fill(session, question);
      return undefined;
    }
    if (session.epoch !== session.hold.epoch || (session.cutFor !== undefined && session.cutFor !== keeper.readerOf(question))) return "moved";
    return (await this.options.permits(session.memory, question)) ? undefined : "revoked";
  }

  /** This function puts the history of the store into the memory of a new session. The tools of the session have the same memory, so it changes in its place. */
  private async fill(session: CopilotSession<Q>, question: Q): Promise<void> {
    const { keeper } = this.options;
    if (keeper === undefined) return;
    const cut = await keeper.fill(session.key, session.memory, question);
    session.cutFor = cut ? keeper.readerOf(question) : undefined;
    session.epoch = session.hold?.epoch;
    session.resume = session.memory.turns.length > 0;
  }

  /** This function tells the keeper that the engine works for the question. */
  private working(session: CopilotSession<Q>, start: CopilotStart): { readonly session: CopilotSession<Q>; readonly start: CopilotStart } {
    session.up = true;
    if (session.hold !== undefined) this.options.keeper?.up(session.key, session.hold);
    return { session, start };
  }

  /** This function ends the current question of a session. The next question of the owner can then start. `failed` tells that the question got no full answer. */
  free(session: CopilotSession<Q>, failed = false): void {
    const { busy, hold, up } = session;
    session.busy = undefined;
    session.question = undefined;
    session.up = false;
    session.usedAt = this.now();
    try {
      if (busy !== undefined && hold !== undefined) this.options.keeper?.release(session.key, hold, { up, failed, warm: !session.gone });
    } finally {
      busy?.free();
    }
  }

  /** This function takes a session out of the broker and stops it. Only the first cause counts. */
  async end(session: CopilotSession<Q>, cause: CopilotStop): Promise<void> {
    if (session.gone) return;
    session.gone = true;
    session.cause = cause;
    if (this.held.get(session.key) === session) this.held.delete(session.key);
    copilotInstruments().sessions.add(-1);
    copilotInstruments().stops.add(1, { [A.cause]: cause });
    copilotRecords.info(`copilot: a session stopped (${cause})`, { [A.cause]: cause, [A.session]: session.id });
    if (session.busy === undefined && session.hold !== undefined) this.options.keeper?.slept(session.key, session.hold);
    await session.engine?.stop();
  }

  /** This function ends the session of a person after a clear of the history, so the next question starts with no earlier turn. */
  async clear(key: string): Promise<void> {
    const session = this.held.get(key);
    if (session !== undefined) await this.end(session, "cleared");
  }

  /** This function ends each session with no question for the idle time. */
  async sweep(): Promise<void> {
    const now = this.now();
    const limit = (one: CopilotSession<Q>): number => (this.unasked.has(one) ? (this.options.prestartIdleMs ?? COPILOT_PRESTART_IDLE_MS) : (this.options.idleMs ?? COPILOT_IDLE_MS));
    const idle = [...this.held.values()].filter((one) => one.busy === undefined && now - one.usedAt >= limit(one));
    await Promise.all(idle.map((one) => this.end(one, "idle")));
  }

  /** This function ends each session, for the stop of the host. */
  async stop(): Promise<void> {
    this.closed = true;
    await Promise.all([...this.held.values()].map((one) => this.end(one, "shutdown")));
  }

  private now(): number {
    return (this.options.now ?? Date.now)();
  }

  /** This function starts the session of a person. Its first part has no await, so a question at the same time finds the new session. */
  private async create(key: string, question: Q): Promise<{ session: CopilotSession<Q>; start: CopilotStart }> {
    const full = this.held.size >= (this.options.max ?? COPILOT_MAX);
    const oldest = [...this.held.values()].filter((one) => one.busy === undefined).sort((a, b) => a.usedAt - b.usedAt)[0];
    if (full && oldest === undefined) throw new CopilotRefusal("the copilot helps other people at this time. Ask again in a minute");
    const leaves = full && oldest !== undefined ? this.end(oldest, "evicted") : undefined;
    const session = this.place(key);
    this.occupy(session, question);
    try {
      await leaves;
      session.hold = this.options.keeper === undefined ? undefined : await claimed(this.options.keeper, key, question);
      await this.fill(session, question);
      const engine = await this.startEngine(session);
      session.engine = engine;
      void engine.ended.then(() => this.end(session, "ended"));
      if (session.gone) {
        await engine.stop();
        throw stopError(session.cause, new Error("The copilot stopped. Ask again."));
      }
      return this.working(session, session.resume ? "resumed" : "cold");
    } catch (error) {
      await this.end(session, "ended");
      this.free(session, true);
      throw error;
    }
  }

  private startEngine(session: CopilotSession<Q>): Promise<EngineSession> {
    const { system } = this.options;
    return this.options.engine.start({ system: typeof system === "string" ? system : system(session.key), tools: this.options.tools(session) });
  }

  /**
   * This function starts the session of a person before the first question, so that question does not wait for the start of the process.
   * It starts nothing and gives false when the person has a session, when no place is free, or when the host stops. It ends no session of another person.
   * No question is open, so no tool reads, and the session knows nothing. The first question brings the history of the person (`take`).
   * A question that comes during the start waits for it, as for an answer.
   */
  async prestart(key: string): Promise<boolean> {
    if (this.closed || this.held.has(key) || this.held.size >= (this.options.max ?? COPILOT_MAX)) return false;
    const session = this.place(key);
    this.unasked.add(session);
    let free: () => void = () => undefined;
    session.busy = { done: new Promise<void>((resolve) => (free = resolve)), free };
    try {
      const engine = await this.startEngine(session);
      session.engine = engine;
      void engine.ended.then(() => this.end(session, "ended"));
      if (!session.gone) return true;
      await engine.stop();
      return false;
    } catch (error) {
      await this.end(session, "ended");
      throw error;
    } finally {
      this.free(session);
    }
  }

  /** This function makes the session of a person and holds it. Its part has no await, so a question at the same time finds the new session. */
  private place(key: string): CopilotSession<Q> {
    const session: CopilotSession<Q> = { id: randomUUID(), key, memory: emptyMemory(), engine: undefined, question: undefined, busy: undefined, digest: undefined, resume: false, hold: undefined, up: false, epoch: undefined, cutFor: undefined, usedAt: this.now(), gone: false };
    this.held.set(key, session);
    copilotInstruments().sessions.add(1);
    return session;
  }

  private occupy(session: CopilotSession<Q>, question: Q): void {
    let free: () => void = () => undefined;
    const done = new Promise<void>((resolve) => (free = resolve));
    session.busy = { done, free };
    session.question = question;
  }
}

/** This function gives the loop that ends the idle sessions, for `svc.worker()` of `@mark1russell7/service`. A sweep that throws goes to the log. */
export function copilotLoop(copilot: { sweep(): Promise<void> }, options: { readonly everyS?: number; readonly clock?: Clock } = {}): WorkerLoop {
  const every = options.everyS ?? COPILOT_SWEEP_S;
  return workerLoop(
    { worker_sleep: seconds(every), unit_processing_time: seconds(5), retry_base: seconds(1), retry_cap: seconds(every), close_bound: seconds(1), concurrency: { value: 1, unit: "count" } },
    {
      iteration: () => copilot.sweep(),
      onError: (error) => void copilotRecords.error("copilot: a sweep of the sessions failed", error),
      ...(options.clock === undefined ? {} : { clock: options.clock }),
    },
  );
}
