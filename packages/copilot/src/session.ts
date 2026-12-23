/**
 * The record of a copilot session: one session for each project and for each person.
 *
 * - The owner of a session is a person or a project. One record serves both, and one machine (`AI_SESSION_MACHINE`) has its states.
 * - A session sleeps when it has no work. A message or a change wakes it. A session that sleeps has no process and uses no tokens.
 * - The store of session-store.ts keeps the record, and the broker of broker.ts runs the engine.
 * - This module has no I/O.
 */
import { transitionOn, type Machine } from "@mark1russell7/algebra";

/** The owner of a session. The host gives the two ids. A project is a named scope of the host that more than one person can read. */
export interface AiSessionOwner {
  readonly kind: "person" | "project";
  readonly id: string;
}

/** The states of a session. */
export type AiSessionState = "asleep" | "waking" | "working" | "awake";

/** The events of a session. */
export type AiSessionEvent = "message" | "change" | "up" | "answered" | "failed" | "idle" | "lost";

/** What wakes a session: a message of a person, or a change of its project. */
export type AiSessionCause = "message" | "change";

/** The states of a session and its events, in the machine format of `@mark1russell7/algebra`. */
export const AI_SESSION_MACHINE: Machine = {
  format: "mark1russell7.machine/1",
  id: "copilot-session",
  title: "One AI session of a person or of a project",
  layer: "self",
  version: "1",
  sources: [{ ref: "client:packages/copilot/src/session.ts", rung: "implemented", note: "The store of session-store.ts makes each step in one transaction." }],
  states: {
    asleep: { initial: true, note: "No process runs, and the session uses no tokens. The history is in the store." },
    waking: { note: "One host has the session. The process starts, or it is warm." },
    working: { note: "The engine makes an answer. One host has the lease." },
    awake: { note: "No work. The process stays warm for the idle time." },
  },
  events: {
    message: { kind: "app", note: "A person wrote to the session." },
    change: { kind: "app", note: "The project of the session changed." },
    up: { kind: "local", note: "The engine is ready for the message." },
    answered: { kind: "local", note: "The answer ended." },
    failed: { kind: "local", note: "The start or the answer failed." },
    idle: { kind: "local", note: "The process ended: the idle time passed, or another session needed its place." },
    lost: { kind: "local", note: "The lease of the host ended with no renewal, for example after a crash of the host." },
  },
  knobs: {},
  timers: {},
  transitions: [
    { id: "message", from: ["asleep", "awake"], to: "waking", on: "message" },
    { id: "change", from: ["asleep", "awake"], to: "waking", on: "change" },
    { id: "up", from: "waking", to: "working", on: "up" },
    { id: "start-failed", from: "waking", to: "asleep", on: "failed" },
    { id: "start-lost", from: "waking", to: "asleep", on: "lost" },
    { id: "answered", from: "working", to: "awake", on: "answered" },
    { id: "answer-failed", from: "working", to: "awake", on: "failed" },
    { id: "answer-lost", from: "working", to: "asleep", on: "lost" },
    { id: "idle", from: "awake", to: "asleep", on: "idle" },
    { id: "awake-lost", from: "awake", to: "asleep", on: "lost" },
  ],
};

/** This function gives the state of a session after an event, or undefined when the event does not fit the state. */
export function aiSessionStep(state: AiSessionState, event: AiSessionEvent): AiSessionState | undefined {
  return transitionOn(AI_SESSION_MACHINE, state, event)?.to as AiSessionState | undefined;
}

/** This function gives the key of a session in the broker and in the store. The key of a person is the id itself, so the sessions of the people keep their keys. */
export function aiSessionKey(owner: AiSessionOwner): string {
  return owner.kind === "person" ? owner.id : JSON.stringify(["project", owner.id]);
}

/** This function gives the owner of a key of `aiSessionKey`. */
export function aiSessionOwner(key: string): AiSessionOwner {
  let parts: unknown;
  try {
    parts = JSON.parse(key);
  } catch {
    parts = undefined;
  }
  return Array.isArray(parts) && parts[0] === "project" && typeof parts[1] === "string" ? { kind: "project", id: parts[1] } : { kind: "person", id: key };
}

/** The tokens and the cost of one run, as the engine tells them. */
export interface AiUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
  /** The cost in US dollars. */
  readonly costUsd: number;
}

export const NO_USAGE: AiUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0 };

/** This function gives the sum of two amounts of use. */
export function addUsage(a: AiUsage, b: AiUsage): AiUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens, cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens, costUsd: a.costUsd + b.costUsd,
  };
}
