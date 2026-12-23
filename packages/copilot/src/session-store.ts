/**
 * The store of the copilot sessions: one SQLite file for the sessions of the projects
 * and of the people. The record and its states are in session.ts.
 *
 * - A session has one row for its owner (`aiSessionKey`), so two calls at one time find one session. The row stays when the process ends.
 * - A turn goes into the file before its answer starts, and again at its end. So a restart loses no message.
 * - Evidence is what the model knew at the end of an answer: the records, the projects and the calls (`CopilotMemory`). A reader gets a turn
 *   only when the reader still reads its evidence. The store does not check it: the copilot does (copilot.ts).
 * - Two hosts can use one file. A host is alive while its row `ai_host` is new (`HOST_LEASE_MS`), and the sweep of the copilot renews it (`beat`).
 *   A host whose process ended on this computer is not alive, so a restart after a crash does not wait for the lease.
 * - A session that works belongs to one host. Each `hold` raises the fence, and a write with an old fence changes nothing.
 * - `rev` rises at each change of the talk. `epoch` rises when the words of the history change, so a warm process of another host is then old.
 * - The file has the words of people. The store makes a new folder for it, which only the user of the computer reads.
 */
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { hostname } from "node:os";
import { dirname } from "node:path";
import { canonicalJson, sha256Hex } from "@mark1russell7/rigor-generators";
import { migrate, openDatabase, transaction } from "@mark1russell7/sqlite";
import { textOf } from "@mark1russell7/optional/read";
import { addUsage, aiSessionKey, aiSessionOwner, aiSessionStep, NO_USAGE, type AiSessionCause, type AiSessionEvent, type AiSessionOwner, type AiSessionState, type AiUsage } from "./session.js";
import type { CallProof, CopilotKept, CopilotMemory, CopilotPlace } from "./memory.js";

/** The time after which a host with no sign of life is gone. The sweep of the copilot renews it each 30 seconds. */
export const HOST_LEASE_MS = 120_000;

/** The most tries of one message. A message that ends its host each time does not run again. */
export const AI_TURN_TRIES = 3;

/** The retention of the history: the days of a turn and of a run, and the turns of one session. */
export const AI_HISTORY: Readonly<Record<"days" | "turns", number>> = { days: 90, turns: 2_000 };

const DAY_MS = 86_400_000;

/** The part of a memory that decides who reads an answer. */
export type Evidence = Pick<CopilotMemory, "seen" | "places" | "proofs" | "full">;

/** The record of a session, as a caller sees it. */
export interface AiSession {
  readonly key: string;
  readonly owner: AiSessionOwner;
  readonly state: AiSessionState;
  readonly createdAt: string;
  readonly activeAt: string;
  readonly rev: number;
  readonly epoch: number;
}

/** A new turn of a session. `input` lets a host ask the question again. `turn` is what a page shows. */
export interface NewAiTurn {
  readonly id: string;
  /** The key of the person who asked (`personKey`). */
  readonly author: string;
  readonly cause: AiSessionCause;
  /** True when the answer goes on after the page leaves. Only such a turn runs again after a restart. */
  readonly kept: boolean;
  readonly input: unknown;
  readonly turn: unknown;
}

/** One turn of the store. */
export interface StoredAiTurn {
  readonly id: string;
  readonly author: string;
  readonly cause: AiSessionCause;
  readonly turn: unknown;
  readonly open: boolean;
  /** The hash of the evidence, or undefined for a turn with no answer of the model. */
  readonly evidence: string | undefined;
}

/** The words of one answer, for the memory of the model and for the search of the history. */
export interface AiWords {
  readonly id: string;
  readonly at: string;
  readonly author: string;
  readonly question: string;
  readonly answer: string;
  readonly files: readonly CopilotKept[];
  readonly evidence: string | undefined;
}

/** The end of a turn. `words` is absent for an answer with no text. */
export interface AiTurnEnd {
  readonly turn: unknown;
  readonly evidence?: Evidence | undefined;
  readonly words?: { readonly question: string; readonly answer: string; readonly files: readonly CopilotKept[] } | undefined;
}

/** A message that has no answer yet, because its host is gone. */
export interface OpenAiTurn {
  readonly id: string;
  readonly cause: AiSessionCause;
  readonly input: unknown;
  readonly turn: unknown;
}

/** The claim of a session for one piece of work. */
export interface AiHold {
  readonly fence: number;
  readonly epoch: number;
}

/** One run of the engine for a session: its cause, its trace, its outcome, its tokens and its cost. */
export interface AiRun extends AiUsage {
  readonly key: string;
  readonly turn: string | undefined;
  readonly cause: AiSessionCause;
  readonly trace: string;
  readonly at: string;
  readonly ms: number;
  readonly outcome: string;
  readonly error?: string | undefined;
}

/** The use of a session in a time window. */
export interface AiSessionUsage extends AiUsage {
  readonly runs: number;
  readonly failed: number;
}

/** The options of the store. */
export interface AiSessionStoreOptions {
  /** The path of the file. The default is `:memory:`, for a test and for a host with no folder. */
  readonly path?: string | undefined;
  readonly now?: (() => number) | undefined;
  /** This function tells if a process of this computer runs. */
  readonly runs?: ((pid: number) => boolean) | undefined;
  /**
   * This function restricts a new folder of the file to the user of the computer, for a system that ignores the POSIX mode 0700.
   * The store makes the folder with that mode.
   */
  readonly restrict?: ((folder: string) => void) | undefined;
}

const SCHEMA = `
CREATE TABLE ai_session (
  key TEXT PRIMARY KEY, kind TEXT NOT NULL, owner TEXT NOT NULL, state TEXT NOT NULL, created_at INTEGER NOT NULL, active_at INTEGER NOT NULL,
  rev INTEGER NOT NULL, epoch INTEGER NOT NULL, fence INTEGER NOT NULL, holder TEXT
) STRICT;
CREATE TABLE ai_turn (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, session TEXT NOT NULL, id TEXT NOT NULL, author TEXT NOT NULL, cause TEXT NOT NULL, at INTEGER NOT NULL,
  kept INTEGER NOT NULL, input TEXT NOT NULL, turn TEXT NOT NULL, open INTEGER NOT NULL, holder TEXT, attempts INTEGER NOT NULL,
  question TEXT, answer TEXT, files TEXT, evidence TEXT, UNIQUE (session, id)
) STRICT;
CREATE INDEX ai_turn_session ON ai_turn (session, seq);
CREATE INDEX ai_turn_open ON ai_turn (session) WHERE open = 1;
CREATE INDEX ai_turn_evidence ON ai_turn (evidence);
CREATE TABLE ai_evidence (hash TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT;
CREATE TABLE ai_run (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, session TEXT NOT NULL, turn TEXT, cause TEXT NOT NULL, trace TEXT NOT NULL, at INTEGER NOT NULL, ms REAL NOT NULL,
  outcome TEXT NOT NULL, input_tokens INTEGER NOT NULL, output_tokens INTEGER NOT NULL, cache_read INTEGER NOT NULL, cache_write INTEGER NOT NULL,
  cost_usd REAL NOT NULL, error TEXT
) STRICT;
CREATE INDEX ai_run_session ON ai_run (session, at);
CREATE TABLE ai_mark (session TEXT NOT NULL, reader TEXT NOT NULL, digest TEXT NOT NULL, PRIMARY KEY (session, reader)) STRICT;
CREATE TABLE ai_host (id TEXT PRIMARY KEY, computer TEXT NOT NULL, pid INTEGER NOT NULL, seen_at INTEGER NOT NULL) STRICT;
`;

type Value = string | number | null;
type Row = Record<string, Value>;

const iso = (ms: Value | undefined): string => new Date(Number(ms)).toISOString();

/** This function tells if a process of this computer runs. A process of another user counts as one that runs. */
function processRuns(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** This function writes evidence as JSON. The same evidence gives the same text. */
function evidenceText({ seen, places, proofs, full }: Evidence): string {
  return canonicalJson(JSON.parse(JSON.stringify({ seen: [...seen].sort(), places: [...places], proofs: [...proofs].map(([key, proof]) => [key, { ...proof, keys: proof.keys === undefined ? null : [...proof.keys].sort() }]), full })));
}

/** This function reads the text of `evidenceText`. */
function evidenceOf(text: string): Evidence {
  const { seen, places, proofs, full } = JSON.parse(text) as { seen: string[]; places: [string, CopilotPlace][]; proofs: [string, Omit<CallProof, "keys"> & { keys: string[] | null }][]; full: boolean };
  return { seen: new Set(seen), places: new Map(places), proofs: new Map(proofs.map(([key, proof]) => [key, { ...proof, keys: proof.keys === null ? undefined : new Set(proof.keys) }])), full };
}

/** The sessions, their turns, their runs and the hosts, in one SQLite file. */
export class AiSessionStore {
  /** The name of this host. Each process has a new one. */
  readonly host: string = randomUUID();
  private readonly db: ReturnType<typeof openDatabase>;
  private readonly now: () => number;
  private readonly runs: (pid: number) => boolean;
  private prunedAt = -Infinity;
  private closed = false;

  constructor(options: AiSessionStoreOptions = {}) {
    const { path = ":memory:" } = options;
    this.now = options.now ?? Date.now;
    this.runs = options.runs ?? processRuns;
    if (path !== ":memory:") {
      const folder = dirname(path);
      if (!existsSync(folder)) {
        mkdirSync(folder, { recursive: true, mode: 0o700 });
        options.restrict?.(folder);
      }
    }
    this.db = openDatabase(path, { busyTimeoutMs: 5_000 });
    migrate(this.db, [SCHEMA], { part: "ai-sessions" });
  }

  /** This function gives the session of an owner, and makes its record when there is none. `made` is true for a new record. */
  open(owner: AiSessionOwner): { readonly session: AiSession; readonly made: boolean } {
    const key = aiSessionKey(owner);
    return this.write(() => ({ made: this.ensure(key), session: this.find(key)! }));
  }

  /** This function gives the session of a key, or undefined. A session of a host that is gone is asleep. */
  find(key: string): AiSession | undefined {
    const row = this.one("SELECT * FROM ai_session WHERE key = ?", key);
    if (row === undefined) return undefined;
    return { key, owner: aiSessionOwner(key), state: this.stateOf(row), createdAt: iso(row["created_at"]), activeAt: iso(row["active_at"]), rev: Number(row["rev"]), epoch: Number(row["epoch"]) };
  }

  /** This function gives the number of the changes of a talk, or 0 for no session. */
  rev(key: string): number {
    return Number(this.one("SELECT rev FROM ai_session WHERE key = ?", key)?.["rev"] ?? 0);
  }

  /**
   * This function puts a new message into a session, before its answer starts, and gives the number of the change. It gives undefined, and
   * changes nothing, for an id that the session has.
   */
  begin(key: string, turn: NewAiTurn): number | undefined {
    return this.write(() => {
      this.ensure(key);
      if (this.one("SELECT 1 AS had FROM ai_turn WHERE session = ? AND id = ?", key, turn.id) !== undefined) return undefined;
      this.beat();
      this.run(
        "INSERT INTO ai_turn (session, id, author, cause, at, kept, input, turn, open, holder, attempts) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1)",
        key, turn.id, turn.author, turn.cause, this.now(), turn.kept ? 1 : 0, JSON.stringify(turn.input), JSON.stringify(turn.turn), this.host,
      );
      return this.changed(key, false).rev;
    });
  }

  /**
   * This function puts the end of an answer into its turn, and gives the new numbers of the session. It gives undefined when this host no
   * longer has the turn: a clear dropped it, or another host has it.
   */
  end(key: string, id: string, { turn, evidence, words }: AiTurnEnd): { readonly rev: number; readonly epoch: number } | undefined {
    // After the close, the message waits for the next host.
    if (this.closed) return undefined;
    return this.write(() => {
      let hash: string | null = null;
      if (evidence !== undefined) {
        const body = evidenceText(evidence);
        hash = sha256Hex(body);
        this.run("INSERT OR IGNORE INTO ai_evidence (hash, body) VALUES (?, ?)", hash, body);
      }
      const changes = this.run(
        "UPDATE ai_turn SET turn = ?, open = 0, holder = NULL, question = ?, answer = ?, files = ?, evidence = ? WHERE session = ? AND id = ? AND open = 1 AND holder = ?",
        JSON.stringify(turn), words?.question ?? null, words?.answer ?? null, words === undefined ? null : JSON.stringify(words.files), hash, key, id, this.host,
      );
      return changes === 0 ? undefined : this.changed(key, words !== undefined);
    });
  }

  /** This function leaves a message with no answer for the next host, at the stop of this one. The stop is no failed try. */
  leave(key: string, id: string): void {
    if (this.closed) return;
    this.write(() => void this.run("UPDATE ai_turn SET holder = NULL, attempts = attempts - 1 WHERE session = ? AND id = ? AND open = 1 AND holder = ?", key, id, this.host));
  }

  /**
   * This function claims the messages of a person that have no answer, because their host is gone. This host then answers them.
   * A message that does not go on after its page leaves ends as stopped. A message with `AI_TURN_TRIES` tries ends as failed.
   */
  claim(key: string, author: string): readonly OpenAiTurn[] {
    const waiting = (): Row[] => this.all("SELECT * FROM ai_turn WHERE session = ? AND author = ? AND open = 1 ORDER BY seq", key, author).filter((row) => !this.alive(textOf(row, "holder")));
    // Most calls find nothing, so they take no lock of the file.
    if (waiting().length === 0) return [];
    return this.write(() => {
      this.beat();
      const claimed: OpenAiTurn[] = [];
      for (const row of waiting()) {
        const turn = JSON.parse(String(row["turn"])) as Record<string, unknown>;
        if (row["kept"] === 1 && Number(row["attempts"]) < AI_TURN_TRIES) {
          this.run("UPDATE ai_turn SET holder = ?, attempts = attempts + 1 WHERE seq = ?", this.host, row["seq"]!);
          claimed.push({ id: String(row["id"]), cause: row["cause"] as AiSessionCause, input: JSON.parse(String(row["input"])), turn });
        } else {
          this.run("UPDATE ai_turn SET open = 0, holder = NULL, turn = ? WHERE seq = ?", JSON.stringify({ ...turn, state: row["kept"] === 1 ? "failed" : "stopped" }), row["seq"]!);
        }
      }
      this.changed(key, false);
      return claimed;
    });
  }

  /** This function gives the newest turns of a session and each turn with no answer yet, the oldest first. */
  turns(key: string, most: number): readonly StoredAiTurn[] {
    return this.all("SELECT id, author, cause, turn, open, evidence FROM ai_turn WHERE session = ? AND (open = 1 OR seq IN (SELECT seq FROM ai_turn WHERE session = ? ORDER BY seq DESC LIMIT ?)) ORDER BY seq", key, key, most)
      .map((row) => ({ id: String(row["id"]), author: String(row["author"]), cause: row["cause"] as AiSessionCause, turn: JSON.parse(String(row["turn"])), open: row["open"] === 1, evidence: textOf(row, "evidence") }));
  }

  /** This function gives the words of the newest answers of a session, the oldest of them first. */
  words(key: string, most: number = AI_HISTORY.turns): readonly AiWords[] {
    return this.all("SELECT id, at, author, question, answer, files, evidence FROM ai_turn WHERE session = ? AND answer IS NOT NULL ORDER BY seq DESC LIMIT ?", key, most)
      .reverse()
      .map((row) => ({ id: String(row["id"]), at: iso(row["at"]), author: String(row["author"]), question: String(row["question"]), answer: String(row["answer"]), files: JSON.parse(String(row["files"])) as CopilotKept[], evidence: textOf(row, "evidence") }));
  }

  /** This function gives the evidence of a hash. */
  evidence(hash: string): Evidence | undefined {
    const row = this.one("SELECT body FROM ai_evidence WHERE hash = ?", hash);
    return row === undefined ? undefined : evidenceOf(String(row["body"]));
  }

  /** This function drops the history of a session. The record of the session and the cost of its runs stay. */
  clear(key: string): void {
    this.write(() => {
      this.run("DELETE FROM ai_turn WHERE session = ?", key);
      this.run("DELETE FROM ai_mark WHERE session = ?", key);
      this.dropEvidence();
      if (this.one("SELECT 1 AS had FROM ai_session WHERE key = ?", key) !== undefined) this.changed(key, true);
    });
  }

  /** This function claims a session for one piece of work, and wakes it. It gives undefined while another piece of work has the session. */
  hold(key: string, cause: AiSessionCause): AiHold | undefined {
    return this.write(() => {
      this.ensure(key);
      this.beat();
      const row = this.one("SELECT * FROM ai_session WHERE key = ?", key)!;
      const next = aiSessionStep(this.stateOf(row), cause);
      if (next === undefined) return undefined;
      const fence = Number(row["fence"]) + 1;
      this.run("UPDATE ai_session SET state = ?, holder = ?, fence = ?, active_at = ? WHERE key = ?", next, this.host, fence, this.now(), key);
      return { fence, epoch: Number(row["epoch"]) };
    });
  }

  /** This function puts events into the state of a held session. It gives false for an old fence: another host has the session. */
  step(key: string, fence: number, ...events: readonly AiSessionEvent[]): boolean {
    if (this.closed) return false;
    return this.write(() => {
      const row = this.one("SELECT * FROM ai_session WHERE key = ? AND holder = ? AND fence = ?", key, this.host, fence);
      if (row === undefined) return false;
      let state = row["state"] as AiSessionState;
      for (const event of events) state = aiSessionStep(state, event) ?? state;
      this.run("UPDATE ai_session SET state = ?, holder = ?, active_at = ? WHERE key = ?", state, state === "asleep" ? null : this.host, this.now(), key);
      return true;
    });
  }

  /** This function writes one run of the engine. */
  record(run: AiRun): void {
    if (this.closed) return;
    this.write(() => void this.run(
      "INSERT INTO ai_run (session, turn, cause, trace, at, ms, outcome, input_tokens, output_tokens, cache_read, cache_write, cost_usd, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      run.key, run.turn ?? null, run.cause, run.trace, Date.parse(run.at), run.ms, run.outcome, run.inputTokens, run.outputTokens, run.cacheReadTokens, run.cacheWriteTokens, run.costUsd, run.error ?? null,
    ));
  }

  /** This function gives the runs of a session after a time, the oldest first. */
  runsOf(key: string, sinceMs = 0): readonly AiRun[] {
    return this.all("SELECT * FROM ai_run WHERE session = ? AND at >= ? ORDER BY seq", key, sinceMs).map((row) => ({
      key, turn: textOf(row, "turn"), cause: row["cause"] as AiSessionCause, trace: String(row["trace"]), at: iso(row["at"]), ms: Number(row["ms"]), outcome: String(row["outcome"]), error: textOf(row, "error"),
      inputTokens: Number(row["input_tokens"]), outputTokens: Number(row["output_tokens"]), cacheReadTokens: Number(row["cache_read"]), cacheWriteTokens: Number(row["cache_write"]), costUsd: Number(row["cost_usd"]),
    }));
  }

  /** This function gives the use of a session after a time. */
  usage(key: string, sinceMs: number): AiSessionUsage {
    const runs = this.runsOf(key, sinceMs);
    return { runs: runs.length, failed: runs.filter((run) => run.outcome === "error").length, ...runs.reduce<AiUsage>(addUsage, NO_USAGE) };
  }

  /** This function gives the state of the project that a reader had at the last wake, as a hash. */
  mark(key: string, reader: string): string | undefined {
    return textOf(this.one("SELECT digest FROM ai_mark WHERE session = ? AND reader = ?", key, reader), "digest");
  }

  /** This function tells if a reader of the session has a state of the project already. */
  marked(key: string, digest: string): boolean {
    return this.one("SELECT 1 AS had FROM ai_mark WHERE session = ? AND digest = ?", key, digest) !== undefined;
  }

  /** This function keeps the state of the project of a reader. */
  setMark(key: string, reader: string, digest: string): void {
    this.write(() => void this.run("INSERT INTO ai_mark (session, reader, digest) VALUES (?, ?, ?) ON CONFLICT (session, reader) DO UPDATE SET digest = excluded.digest", key, reader, digest));
  }

  /** This function tells the other hosts that this host is alive. */
  beat(): void {
    this.run("INSERT INTO ai_host (id, computer, pid, seen_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET seen_at = excluded.seen_at", this.host, hostname(), process.pid, this.now());
  }

  /** This function renews the sign of life of this host, and drops the old history one time each hour. */
  sweep(): void {
    if (this.closed) return;
    this.beat();
    const now = this.now();
    if (now - this.prunedAt < 3_600_000) return;
    this.prunedAt = now;
    this.write(() => {
      const oldest = now - AI_HISTORY.days * DAY_MS;
      this.run("DELETE FROM ai_turn WHERE open = 0 AND at < ?", oldest);
      this.run("DELETE FROM ai_run WHERE at < ?", oldest);
      this.run("DELETE FROM ai_host WHERE seen_at < ?", now - DAY_MS);
      for (const row of this.all("SELECT session FROM ai_turn GROUP BY session HAVING count(*) > ?", AI_HISTORY.turns)) {
        this.run("DELETE FROM ai_turn WHERE open = 0 AND session = ? AND seq <= (SELECT seq FROM ai_turn WHERE session = ? ORDER BY seq DESC LIMIT 1 OFFSET ?)", row["session"]!, row["session"]!, AI_HISTORY.turns);
      }
      this.dropEvidence();
    });
  }

  /** This function ends the work of this host: its sessions sleep, and its messages with no answer wait for the next host. */
  close(): void {
    if (this.closed) return;
    this.write(() => {
      this.run("UPDATE ai_session SET state = 'asleep', holder = NULL WHERE holder = ?", this.host);
      this.run("UPDATE ai_turn SET holder = NULL, attempts = attempts - 1 WHERE open = 1 AND holder = ?", this.host);
      this.run("DELETE FROM ai_host WHERE id = ?", this.host);
    });
    this.closed = true;
    this.db.close();
  }

  private ensure(key: string): boolean {
    const { kind, id } = aiSessionOwner(key);
    const now = this.now();
    return this.run("INSERT OR IGNORE INTO ai_session (key, kind, owner, state, created_at, active_at, rev, epoch, fence) VALUES (?, ?, ?, 'asleep', ?, ?, 1, 0, 0)", key, kind, id, now, now) > 0;
  }

  /** This function raises the numbers of a session after a change of its talk, and of its words when `words` is true. */
  private changed(key: string, words: boolean): { readonly rev: number; readonly epoch: number } {
    this.run("UPDATE ai_session SET rev = rev + 1, epoch = epoch + ? WHERE key = ?", words ? 1 : 0, key);
    const row = this.one("SELECT rev, epoch FROM ai_session WHERE key = ?", key)!;
    return { rev: Number(row["rev"]), epoch: Number(row["epoch"]) };
  }

  private stateOf(row: Row): AiSessionState {
    const state = row["state"] as AiSessionState;
    return this.alive(textOf(row, "holder")) ? state : (aiSessionStep(state, "lost") ?? state);
  }

  /** This function tells if a host is alive. This host is alive while its store is open. */
  private alive(host: string | undefined): boolean {
    if (host === undefined) return false;
    if (host === this.host) return true;
    const row = this.one("SELECT * FROM ai_host WHERE id = ?", host);
    if (row === undefined || this.now() - Number(row["seen_at"]) >= HOST_LEASE_MS) return false;
    return row["computer"] !== hostname() || this.runs(Number(row["pid"]));
  }

  private dropEvidence(): void {
    this.run("DELETE FROM ai_evidence WHERE NOT EXISTS (SELECT 1 FROM ai_turn WHERE ai_turn.evidence = ai_evidence.hash)");
  }

  private write<T>(run: () => T): T {
    return transaction(this.db, run);
  }

  private one(sql: string, ...values: readonly Value[]): Row | undefined {
    return this.db.prepare(sql).get(...values) as Row | undefined;
  }

  private all(sql: string, ...values: readonly Value[]): Row[] {
    return this.db.prepare(sql).all(...values) as Row[];
  }

  private run(sql: string, ...values: readonly Value[]): number {
    return Number(this.db.prepare(sql).run(...values).changes);
  }
}
