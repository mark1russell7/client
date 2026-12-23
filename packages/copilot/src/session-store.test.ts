// The record of an AI session and its store: the machine, one session for an owner, two hosts, and a restart.
// The people, the projects and the words are made up.
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { machineProblems } from "@mark1russell7/algebra";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { afterAll, describe, expect, it } from "vitest";
import { AI_SESSION_MACHINE, aiSessionKey, aiSessionOwner, aiSessionStep, type AiSessionEvent, type AiSessionState } from "./session.js";
import { AI_HISTORY, AI_TURN_TRIES, AiSessionStore, HOST_LEASE_MS, type Evidence, type NewAiTurn } from "./session-store.js";

const base = mkdtempSync(join(tmpdir(), "copilot-session-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));

const KEY = aiSessionKey({ kind: "project", id: "p-1" });
const ANN = JSON.stringify(["login", "ann"]);
const evidence = (...seen: readonly string[]): Evidence => ({ seen: new Set(seen), places: new Map([["a", { project: "p-1", choice: undefined }]]), proofs: new Map([["b", { path: "x.y", input: { a: 1 }, choice: "tech", keys: new Set(["k"]) }], ["c", { path: "x.z", input: {}, choice: undefined, keys: undefined }]]), full: false });
const turn = (id: string, more: Partial<NewAiTurn> = {}): NewAiTurn => ({ id, author: ANN, cause: "message", kept: true, input: { text: id }, turn: { id, question: id, state: "asked" }, ...more });

let n = 0;
/** Two or more hosts on one file, with one wall clock. `dead` has the process ids that ended. */
function hosts(count: number) {
  const time = { now: Date.parse("2026-12-23T10:00:00Z") };
  const path = join(base, `f${++n}`, "sessions.db");
  const alive = { process: true };
  const host = (): AiSessionStore => new AiSessionStore({ path, now: () => time.now, runs: () => alive.process });
  return { time, path, alive, host, stores: Array.from({ length: count }, host) };
}

describe("the machine of a session", () => {
  it("has no problem, and each state goes back to sleep when its host is lost", () => {
    expect(machineProblems(AI_SESSION_MACHINE)).toEqual([]);
    for (const state of ["waking", "working", "awake"] as const) expect(aiSessionStep(state, "lost")).toBe("asleep");
  });

  it("gives no work to a session that works", () => {
    for (const state of ["waking", "working"] as const) for (const event of ["message", "change"] as const) expect(aiSessionStep(state, event)).toBeUndefined();
  });

  it("gives the owner of each key back", () => {
    fc.assert(fc.property(fc.constantFrom("person" as const, "project" as const), fc.string({ minLength: 1 }), (kind, id) => {
      const owner = { kind, id: kind === "person" ? JSON.stringify(["login", id]) : id };
      expect(aiSessionOwner(aiSessionKey(owner))).toEqual(owner);
    }), { seed: seedOf("ai-session-owner"), numRuns: 100 });
  });
});

describe("the store of the sessions", () => {
  it("makes one session for an owner, also with two hosts", () => {
    const [a, b] = hosts(2).stores as [AiSessionStore, AiSessionStore];
    expect(a.open({ kind: "project", id: "p-1" }).made).toBe(true);
    const again = b.open({ kind: "project", id: "p-1" });
    expect(again).toMatchObject({ made: false, session: { state: "asleep", owner: { kind: "project", id: "p-1" } } });
    expect(b.open({ kind: "person", id: ANN }).made).toBe(true);
  });

  it("restricts its folder to the user of the computer", () => {
    const { path } = hosts(1);
    if (process.platform !== "win32") expect(statSync(join(path, "..")).mode & 0o777).toBe(0o700);
  });

  it("keeps the turns, the words and the evidence after a restart", () => {
    const { stores, host } = hosts(1);
    const [a] = stores as [AiSessionStore];
    a.begin(KEY, turn("turn-1"));
    a.end(KEY, "turn-1", { turn: { id: "turn-1", state: "done" }, evidence: evidence("item:x/1"), words: { question: "q", answer: "a", files: [] } });
    a.close();
    const b = host();
    const [kept] = b.turns(KEY, 20);
    expect(kept).toMatchObject({ id: "turn-1", open: false, turn: { state: "done" } });
    expect(b.evidence(kept!.evidence!)).toEqual(evidence("item:x/1"));
    expect(b.words(KEY)).toMatchObject([{ question: "q", answer: "a", author: ANN }]);
  });

  it("refuses a second turn with the same id", () => {
    const [a] = hosts(1).stores as [AiSessionStore];
    a.begin(KEY, turn("turn-1"));
    expect(a.begin(KEY, turn("turn-1"))).toBeUndefined();
  });

  it("gives a message with no answer to the next host, for its writer only", () => {
    const { stores, host } = hosts(2);
    const [a, b] = stores as [AiSessionStore, AiSessionStore];
    a.begin(KEY, turn("turn-1"));
    a.begin(KEY, turn("turn-2", { kept: false }));
    expect(b.claim(KEY, ANN)).toEqual([]);
    a.close();
    expect(b.claim(KEY, "someone else")).toEqual([]);
    expect(b.claim(KEY, ANN)).toMatchObject([{ id: "turn-1", input: { text: "turn-1" } }]);
    expect(b.turns(KEY, 20).map((one) => [one.id, one.open])).toEqual([["turn-1", true], ["turn-2", false]]);
    expect(host().claim(KEY, ANN)).toEqual([]);
  });

  it("does not run a message again after its last try, and a stop of the host is no try", () => {
    const { stores, host, alive } = hosts(1);
    stores[0]!.begin(KEY, turn("turn-1"));
    for (let i = 0; i < 5; i++) {
      const next = host();
      alive.process = false;
      expect(next.claim(KEY, ANN)).toHaveLength(i + 1 < AI_TURN_TRIES ? 1 : 0);
    }
    expect(host().turns(KEY, 1)[0]).toMatchObject({ open: false, turn: { state: "failed" } });
    const calm = hosts(1);
    calm.stores[0]!.begin(KEY, turn("turn-1"));
    calm.stores[0]!.close();
    for (let i = 0; i < 5; i++) {
      const next = calm.host();
      expect(next.claim(KEY, ANN)).toHaveLength(1);
      next.close();
    }
  });

  it("refuses the end of a turn that a clear dropped, and the end of a turn of another host", () => {
    const { stores, alive } = hosts(2);
    const [a, b] = stores as [AiSessionStore, AiSessionStore];
    a.begin(KEY, turn("turn-1"));
    a.clear(KEY);
    expect(a.end(KEY, "turn-1", { turn: {} })).toBeUndefined();
    a.begin(KEY, turn("turn-2"));
    alive.process = false;
    expect(b.claim(KEY, ANN)).toHaveLength(1);
    expect(a.end(KEY, "turn-2", { turn: {} })).toBeUndefined();
    expect(b.end(KEY, "turn-2", { turn: {} })).toBeDefined();
  });

  it("gives the session of a lost host to another host, and refuses the old fence", () => {
    const { stores, time } = hosts(2);
    const [a, b] = stores as [AiSessionStore, AiSessionStore];
    const old = a.hold(KEY, "message")!;
    a.step(KEY, old.fence, "up");
    expect(b.hold(KEY, "message")).toBeUndefined();
    expect(b.find(KEY)!.state).toBe("working");
    time.now += HOST_LEASE_MS;
    expect(b.find(KEY)!.state).toBe("asleep");
    const next = b.hold(KEY, "message")!;
    expect(next.fence).toBe(old.fence + 1);
    expect(a.step(KEY, old.fence, "answered")).toBe(false);
    expect(b.step(KEY, next.fence, "up", "answered", "idle")).toBe(true);
    expect(b.find(KEY)!.state).toBe("asleep");
  });

  it("does not wait for the lease of a process that ended on this computer", () => {
    const { stores, alive } = hosts(2);
    const [a, b] = stores as [AiSessionStore, AiSessionStore];
    a.hold(KEY, "message");
    alive.process = false;
    expect(b.hold(KEY, "message")).toBeDefined();
  });

  it("gives one session to one host at a time, for each order of the calls of three hosts", () => {
    const step = fc.record({ host: fc.nat(2), act: fc.constantFrom("hold", "up", "release", "idle", "wait") });
    fc.assert(fc.property(fc.array(step, { maxLength: 40 }), (steps) => {
      const { stores, time } = hosts(3);
      const fences = new Map<number, number>();
      let owner: number | undefined;
      let state: AiSessionState = "asleep";
      const seen = stores.map(() => time.now);
      try {
        for (const { host, act } of steps) {
          const store = stores[host]!;
          if (act === "wait") {
            time.now += HOST_LEASE_MS / 2;
            continue;
          }
          const lost = owner !== undefined && owner !== host && time.now - seen[owner]! >= HOST_LEASE_MS;
          if (act === "hold") {
            const held = store.hold(KEY, "message");
            seen[host] = time.now;
            const free: boolean = lost || state === "asleep" || state === "awake";
            expect(held !== undefined).toBe(free);
            if (held === undefined) continue;
            for (const fence of fences.values()) expect(held.fence).toBeGreaterThan(fence);
            fences.set(host, held.fence);
            [owner, state] = [host, "waking"];
          } else {
            const event: AiSessionEvent = act === "up" ? "up" : act === "release" ? "answered" : "idle";
            const mine = store.step(KEY, fences.get(host) ?? -1, event);
            expect(mine).toBe(owner === host);
            if (mine) state = aiSessionStep(state, event) ?? state;
            if (state === "asleep") owner = undefined;
          }
        }
      } finally {
        for (const store of stores) store.close();
      }
    }), { seed: seedOf("ai-session-hosts"), numRuns: 40 });
  });

  it("adds the tokens and the cost of the runs of a time window", () => {
    const { stores, time } = hosts(1);
    const [a] = stores as [AiSessionStore];
    const run = { key: KEY, turn: "turn-1", cause: "message" as const, trace: "t", ms: 5, inputTokens: 10, outputTokens: 2, cacheReadTokens: 3, cacheWriteTokens: 4, costUsd: 0.5 };
    a.record({ ...run, at: "2026-12-01T00:00:00.000Z", outcome: "ok" });
    a.record({ ...run, at: "2026-12-23T09:00:00.000Z", outcome: "ok" });
    a.record({ ...run, at: "2026-12-23T09:30:00.000Z", outcome: "error", error: "x" });
    expect(a.usage(KEY, time.now - 86_400_000)).toEqual({ runs: 2, failed: 1, inputTokens: 20, outputTokens: 4, cacheReadTokens: 6, cacheWriteTokens: 8, costUsd: 1 });
  });

  it("drops the history after its time, and its evidence with it", () => {
    const { stores, time } = hosts(1);
    const [a] = stores as [AiSessionStore];
    a.begin(KEY, turn("turn-1"));
    a.end(KEY, "turn-1", { turn: {}, evidence: evidence("item:x/1"), words: { question: "q", answer: "a", files: [] } });
    const hash = a.turns(KEY, 1)[0]!.evidence!;
    a.sweep();
    expect(a.turns(KEY, 9)).toHaveLength(1);
    time.now += (AI_HISTORY.days + 1) * 86_400_000;
    a.sweep();
    expect(a.turns(KEY, 9)).toHaveLength(0);
    expect(a.evidence(hash)).toBeUndefined();
    expect(a.find(KEY)).toBeDefined();
  });
});
