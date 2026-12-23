// The one session of a person and of a project over the copilot and the store of the sessions. Each host is a copilot of its own on one
// store file and on the same records, so a second host is a restart of the first one, or another computer. The model is scripted.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Principal } from "@procedures/client";
import { afterAll, describe, expect, it, vi } from "vitest";
import { KIM, OWNER, PAT, Workshop } from "../test/sample-app.js";
import { answerOf, sampleHost, type SampleEvent, type SampleOptions } from "../test/sample-host.js";
import { useTelemetry } from "../test/telemetry.js";
import { PROJECT_WATCH, type CopilotConnectResult, type CopilotWakeResult } from "./copilot.js";
import { aiSessionKey } from "./session.js";
import { AiSessionStore } from "./session-store.js";
import { AI_SESSION_ATTRIBUTES as S, AI_SESSION_METRICS as M } from "./session-telemetry.js";
import type { TalkAnswer } from "./talk.js";
import { gate, words, type FakeAnswer } from "./testing.js";

const capture = useTelemetry();
const base = mkdtempSync(join(tmpdir(), "copilot-project-session-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));
const DAY = 86_400_000;

let files = 0;
/** One store file with a wall clock that the test moves, and one plan: Pat reads the note `open`, and only the owner reads the note `hidden`. */
function rack(answer: FakeAnswer, more: Pick<SampleOptions, "eachNote"> = {}) {
  const path = join(base, `s${++files}`, "sessions.db");
  const time = { now: Date.parse("2026-12-14T10:00:00Z") };
  const now = (): number => time.now;
  const shop = new Workshop();
  const project = shop.addPlan({ name: "The shed", goal: "A dry shed", readers: ["pat"] });
  const open = shop.addNote({ title: "The roof", text: "The roof leaks", readers: ["pat"], plan: project });
  shop.addNote({ title: "The HIDDENWORD note", text: "HIDDENWORD", plan: project });
  /** This function starts one host on the store file. */
  const start = (own: FakeAnswer = answer) => {
    const store = new AiSessionStore({ path, now });
    const host = sampleHost({ ...more, answer: own, shop, store, now, scopeMs: 0 });
    let made = 0;
    const run = store.host.slice(0, 6);
    const say = async (who: Principal, text: string, input: Record<string, unknown> = {}): Promise<AsyncIterator<SampleEvent>> =>
      (await host.say({ text, turn: `turn-${run}-${++made}`, ...input }, who))[Symbol.asyncIterator]();
    const ask = async (who: Principal, text: string, input?: Record<string, unknown>): Promise<string> => answerOf(await rest(await say(who, text, input)));
    const talk = async (who: Principal, input: Record<string, unknown> = {}): Promise<TalkAnswer> => (await host.call("copilot.talk", input, who)) as TalkAnswer;
    const connect = async (who: Principal | undefined, input: Record<string, unknown> = {}): Promise<CopilotConnectResult> => (await host.call("copilot.connect", input, who)) as CopilotConnectResult;
    const wake = async (who: Principal): Promise<CopilotWakeResult> => (await host.call("copilot.wake", { project }, who)) as CopilotWakeResult;
    const asked = (): string[] => host.sessions.flatMap((session) => [...session.asked]);
    return { ...host, store, say, ask, talk, connect, wake, asked, stop: () => host.copilot.stop() };
  };
  const change = (title: string): string => shop.addNote({ title, readers: ["pat"], plan: project });
  return { time, shop, project, open, start, change, shared: { project, session: "project" } };
}

async function rest(events: AsyncIterator<SampleEvent>): Promise<SampleEvent[]> {
  const out: SampleEvent[] = [];
  for (let step = await events.next(); step.done !== true; step = await events.next()) out.push(step.value);
  return out;
}

/** A model that knows a fact only from its message or from the tool `history`. */
const recall: FakeAnswer = async function* (text, { tools }) {
  const key = /key of the shed/.test(text) ? await tools.get("history")!.run({ q: "key" }) : "";
  yield { type: "text", text: /KEYFACT/.test(`${text}${key}`) && key !== "" ? "The key has KEYFACT." : "Noted." };
};

describe("the session of a project", () => {
  it("answers with the facts of last week after a restart of its host", async () => {
    const { start, time, project, shared } = rack(recall);
    const first = start();
    await first.ask(PAT, "Remember: the key is under the KEYFACT stone", shared);
    // More turns than a new process gets in its first message, so only the history has the fact.
    for (let turn = 0; turn < 12; turn++) await first.ask(PAT, `Other matter ${turn}`, shared);
    await first.stop();
    time.now += 7 * DAY;
    const second = start();
    expect(await second.ask(PAT, "Where is the key of the shed?", shared)).toBe("The key has KEYFACT.");
    expect(second.asked()).toHaveLength(1);
    expect(second.asked()[0]).toContain("<earlier>");
    expect(second.asked()[0]).not.toContain("KEYFACT");
    expect((await second.talk(PAT, { project })).turns).not.toEqual([]);
  });

  it("gives two messages at one time to one session, from two people and in one talk", async () => {
    const { start, project, shared } = rack(() => words("ok"));
    const one = start();
    await Promise.all([one.ask(PAT, "PATWORD", shared), one.ask(OWNER, "OWNERWORD", shared)]);
    expect((await one.talk(PAT, { project })).turns!.map((turn) => turn.question)).toContain("PATWORD");
    const { session, made } = await one.connect(OWNER, { project });
    expect([made, session.id, session.owner]).toEqual([false, aiSessionKey({ kind: "project", id: project }), "project"]);
    expect((await one.talk(OWNER, { project })).turns).toHaveLength(2);
    // The model hears who asks.
    expect(one.asked().join()).toMatch(/<person>[^]*pat/);
  });

  it("keeps one live process for two messages of one person at one time", async () => {
    const { start, shared } = rack(() => words("ok"));
    const one = start();
    await Promise.all([one.ask(PAT, "One", shared), one.ask(PAT, "Two", shared)]);
    expect(one.sessions).toHaveLength(1);
    expect(one.asked()).toHaveLength(2);
  });

  it("works on one host at a time, and the second host then knows the words of the first one", async () => {
    const more = gate();
    const { start, project, shared } = rack(() => words("ok"));
    const a = start(async function* () {
      await more.opened;
      yield* words("The FIRSTHOST answer");
    });
    const b = start();
    const first = a.ask(PAT, "One", shared);
    await vi.waitFor(() => expect(a.asked()).toHaveLength(1));
    const second = b.ask(PAT, "Two", shared);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(b.asked()).toEqual([]);
    more.open();
    await Promise.all([first, second]);
    expect(b.asked()[0]).toContain("FIRSTHOST");
    expect((await b.talk(PAT, { project })).turns!.map((turn) => turn.question)).toEqual(["One", "Two"]);
    await Promise.all([a.stop(), b.stop()]);
  });

  it("uses no tokens for a project with no change, and one run for a change, also with two readers", async () => {
    const { start, project, change } = rack(() => words("The plan has news."));
    const one = start();
    expect(await one.wake(PAT)).toEqual({ outcome: "first" });
    expect(await one.wake(PAT)).toEqual({ outcome: "same" });
    expect(one.sessions).toEqual([]);
    change("The wood came");
    const ran = await one.wake(PAT);
    expect(ran).toMatchObject({ outcome: "ran", turn: expect.any(String) });
    expect(await one.wake(PAT)).toEqual({ outcome: "same" });
    await vi.waitFor(async () => expect((await one.talk(PAT, { project })).turns).toMatchObject([{ id: ran.turn, cause: "change", state: "done", answer: "The plan has news." }]));
    expect(one.asked()).toHaveLength(1);
    expect(one.asked()[0]).toContain("<change>");
    const points = (await capture.points()).filter((point) => point.name === M.wakes);
    expect(points.map((point) => [point.attributes[S.outcome], point.value]).sort()).toEqual([["first", 1], ["ran", 1], ["same", 2]]);
  });

  it("wakes on a change with no call only after a question of a person, and not two times in ten minutes", async () => {
    const { start, time, project, shared, change } = rack(() => words("ok"));
    const one = start();
    const sweep = async (): Promise<number> => {
      one.copilot.changed();
      await one.copilot.sweep();
      await vi.waitFor(async () => expect((await one.talk(PAT, { project })).turns!.every((turn) => turn.state === "done")).toBe(true));
      return one.asked().length;
    };
    change("Before a question");
    expect(await sweep()).toBe(0);
    await one.ask(PAT, "Hello", shared);
    expect(await sweep()).toBe(1);
    change("News one");
    expect(await sweep()).toBe(2);
    change("News two");
    expect(await sweep()).toBe(2);
    time.now += PROJECT_WATCH.everyMs;
    expect(await sweep()).toBe(3);
    change("News three");
    time.now += PROJECT_WATCH.ms;
    expect(await sweep()).toBe(3);
  });

  it("wakes nothing for a person who no longer reads the project", async () => {
    const { start, shop, project, shared, change } = rack(() => words("ok"));
    const one = start();
    await one.ask(PAT, "Hello", shared);
    change("News");
    shop.plans.get(project)!.readers = [];
    one.copilot.changed();
    await one.copilot.sweep();
    shop.plans.get(project)!.readers = ["pat"];
    one.copilot.changed();
    await one.copilot.sweep();
    expect(one.asked()).toHaveLength(1);
  });

  it("gives a reader no answer that has a record which the reader does not read, and no such words to the model", async () => {
    const answer: FakeAnswer = async function* (_text, { tools }) {
      yield { type: "text", text: await tools.get("history")!.run({ q: "notes" }) };
      yield { type: "text", text: await tools.get("search")!.run({ q: "" }) };
    };
    const { start, project, shared } = rack(answer, { eachNote: true });
    const one = start();
    expect(await one.ask(OWNER, "Which notes?", shared)).toContain("HIDDENWORD");
    expect((await one.talk(OWNER, { project })).turns).toHaveLength(1);
    expect(JSON.stringify(await one.talk(PAT, { project }))).not.toContain("HIDDENWORD");
    const ofPat = await one.ask(PAT, "Which notes?", shared);
    expect(ofPat).toContain("The roof");
    expect(`${ofPat}${one.sessions.at(-1)!.asked.join()}`).not.toContain("HIDDENWORD");
    // The owner reads the talk of both.
    expect((await one.talk(OWNER, { project })).turns).toHaveLength(2);
    // With a scope for all the readers, the session never has the hidden note, also for the owner.
    const all = rack(answer);
    expect(await all.start().ask(OWNER, "Which notes?", all.shared)).not.toContain("HIDDENWORD");
  });

  it("refuses a project that the caller does not read, and has no tool that writes, proposes or reads outside of the project", async () => {
    const { start, project, shared } = rack(() => words("ok"));
    const one = start();
    for (const [name, input] of [["copilot.connect", {}], ["copilot.talk", {}], ["copilot.stop", {}], ["copilot.wake", {}], ["copilot.say", { session: "project", text: "x" }]] as const) {
      await expect(one.call(name, { project, ...input }, KIM), name).rejects.toThrow(/there is no plan/);
    }
    await expect(one.call("copilot.say", { session: "project", text: "x" }, PAT)).rejects.toThrow(/needs the id/);
    expect(one.sessions).toEqual([]);
    await one.ask(PAT, "One", shared);
    expect([...one.sessions[0]!.tools.keys()].sort()).toEqual(["history", "note", "search"]);
    // The fields of the page stay out of the session of a project.
    await one.ask(PAT, "Two", { ...shared, board: "BOARDWORD" });
    expect(one.asked().join()).not.toContain("BOARDWORD");
  });
});

describe("the session of a person", () => {
  it("opens the same talk on a new device, and uses no tokens for a person who types nothing", async () => {
    const one = rack(() => words("An answer.")).start();
    expect(await one.connect(PAT)).toMatchObject({ made: true, session: { state: "asleep", owner: "person" }, usage: { runs: 0 }, talk: { turns: [] } });
    expect(await one.connect(PAT)).toMatchObject({ made: false });
    expect(one.sessions).toEqual([]);
    await one.ask(PAT, "PATWORD");
    const { session, talk } = await one.connect(PAT);
    expect(talk.turns).toMatchObject([{ question: "PATWORD", answer: "An answer.", state: "done" }]);
    expect(session.state).toBe("awake");
    // Another person has another session, and a caller with no name has none.
    const other = await one.connect(KIM);
    expect([other.made, other.talk.turns, other.session.id === session.id]).toEqual([true, [], false]);
    await expect(one.connect(undefined)).rejects.toThrow("only for a caller with a name");
    expect(one.sessions).toHaveLength(1);
  });

  it("loses no message at a restart of the host: the next host answers it one time", async () => {
    const { start } = rack(() => words("The late answer."));
    const first = start(async function* () {
      yield { type: "text", text: "The first w" };
      await new Promise(() => undefined);
    });
    const left = await first.say(PAT, "LOSTWORD");
    await left.next();
    const end = rest(left).catch(() => []);
    await first.stop();
    await end;
    const second = start();
    expect((await second.connect(PAT)).talk.turns).toMatchObject([{ question: "LOSTWORD" }]);
    await vi.waitFor(async () => expect((await second.talk(PAT)).turns).toMatchObject([{ question: "LOSTWORD", state: "done", answer: "The late answer." }]));
    await second.connect(PAT);
    expect(second.asked()).toHaveLength(1);
    expect((await capture.points()).filter((point) => point.name === M.recovered).map((point) => point.value)).toEqual([1]);
  });

  it("keeps the talk over a restart, and a clear drops it from the store too", async () => {
    const { start } = rack(() => words("ok"));
    const first = start();
    await first.ask(PAT, "KEPTWORD");
    await first.stop();
    const second = start();
    expect((await second.connect(PAT)).talk.turns).toMatchObject([{ question: "KEPTWORD", state: "done" }]);
    await second.call("copilot.clear", {}, PAT);
    await second.stop();
    const third = start();
    expect((await third.connect(PAT)).talk.turns).toEqual([]);
    await third.ask(PAT, "Next");
    expect(third.asked().join()).not.toContain("KEPTWORD");
  });
});

describe("the spans, the cost and the errors of each run", () => {
  it("has the cause, the owner, the tokens and the cost in the store, the span and the metrics, and an error as a record", async () => {
    const { start, project, shared } = rack(async function* (text) {
      if (text.includes("broken")) throw new Error("the model is away");
      yield { type: "text", text: "ok" };
      yield { type: "usage", inputTokens: 3, outputTokens: 5, cacheReadTokens: 700, cacheWriteTokens: 20, costUsd: 0.25 };
    });
    const one = start();
    await one.ask(PAT, "SECRETWORD", shared);
    await expect(one.ask(PAT, "broken SECRETWORD", shared)).rejects.toThrow();
    const { usage } = await one.connect(PAT, { project });
    expect(usage).toMatchObject({ runs: 2, inputTokens: 3, outputTokens: 5, cacheReadTokens: 700, cacheWriteTokens: 20, costUsd: 0.25 });
    const says = (await capture.spans()).filter((span) => span.name === "copilot.say");
    expect(says.map((span) => [span.attributes[S.owner], span.attributes[S.cause], span.attributes[S.inputTokens], span.attributes[S.costUsd]])).toEqual([["project", "message", 723, 0.25], ["project", "message", 0, 0]]);
    const [failed, good] = one.store.runsOf(aiSessionKey({ kind: "project", id: project })).toSorted((a, b) => a.outcome.localeCompare(b.outcome));
    expect([failed, good]).toMatchObject([{ outcome: "error", error: "the model is away", trace: says[1]!.spanContext().traceId }, { outcome: "ok", costUsd: 0.25, trace: says[0]!.spanContext().traceId }]);
    const all = await capture.points();
    const values = (name: string): unknown[] => all.filter((point) => point.name === name).map((point) => [point.attributes[S.outcome] ?? point.attributes[S.tokenKind], point.value]).sort();
    expect(values(M.runs)).toEqual([["error", 1], ["ok", 1]]);
    expect(values(M.runDuration)).toEqual([["error", 1], ["ok", 1]]);
    expect(values(M.tokens)).toEqual([["cache_read", 700], ["cache_write", 20], ["input", 3], ["output", 5]]);
    expect(values(M.cost)).toEqual([[undefined, 0.25]]);
    const records = await capture.logRecords();
    expect(records.filter((record) => record.severityText === "ERROR").map((record) => [record.body, record.spanContext?.traceId])).toEqual([["copilot: an answer failed", says[1]!.spanContext().traceId]]);
    expect(JSON.stringify([(await capture.spans()).map((span) => [span.attributes, span.events]), records.map((record) => [record.body, record.attributes])])).not.toContain("SECRET");
  });
});
