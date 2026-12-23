// The pre-start of the copilot: the broker starts the session of a person before the first question, and the procedure `copilot.prestart`
// has its span and its count. The gate of the first words is in first-words.test.ts.
import type { Principal } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { KIM, PAT, SampleRefusal } from "../test/sample-app.js";
import { sampleHost, type SampleOptions } from "../test/sample-host.js";
import { useTelemetry } from "../test/telemetry.js";
import { CopilotSessions, type CopilotEngine } from "./broker.js";
import { COPILOT_PRESTART } from "./prestart.js";
import { COPILOT_ATTRIBUTES as A, COPILOT_METRICS as M } from "./telemetry.js";
import { fakeEngine, gate, words } from "./testing.js";

const capture = useTelemetry();

/** A broker over an engine, with a reader that always permits, and a wall clock that the test moves. */
function broker(engine: CopilotEngine, max = 2) {
  let now = 0;
  const sessions = new CopilotSessions<string>({ engine, system: "S", tools: () => [], permits: async () => true, max, idleMs: 30_000, prestartIdleMs: 5_000, now: () => now });
  return { sessions, move: (ms: number) => void (now += ms) };
}

describe("the pre-start of the broker", () => {
  it("starts one session for a person, and the first question takes it as warm, with no second process", async () => {
    const engine = fakeEngine(() => words("ok"));
    const { sessions } = broker(engine);
    expect(await sessions.prestart("pat")).toBe(true);
    expect(await sessions.prestart("pat")).toBe(false);
    const { session, start } = await sessions.take("pat", "question");
    expect(start).toBe("warm");
    sessions.free(session);
    expect(engine.sessions).toHaveLength(1);
  });

  it("makes a question that comes during the start wait for it, and then use it", async () => {
    const open = gate();
    const inner = fakeEngine(() => words("ok"));
    const { sessions } = broker({
      start: async (options) => {
        await open.opened;
        return inner.start(options);
      },
    });
    const started = sessions.prestart("pat");
    const taken = sessions.take("pat", "question");
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(inner.sessions).toHaveLength(0);
    open.open();
    expect(await started).toBe(true);
    expect((await taken).start).toBe("warm");
    expect(inner.sessions).toHaveLength(1);
  });

  it("takes no place of another person, and a question of another person still takes the place of a pre-started session", async () => {
    const engine = fakeEngine(() => words("ok"));
    const { sessions } = broker(engine, 1);
    expect(await sessions.prestart("pat")).toBe(true);
    expect(await sessions.prestart("kim")).toBe(false);
    expect(engine.sessions.map((one) => one.stopped)).toEqual([false]);
    const { session, start } = await sessions.take("kim", "question");
    expect(start).toBe("cold");
    sessions.free(session);
    expect(engine.sessions.map((one) => one.stopped)).toEqual([true, false]);
  });

  it("ends a pre-started session with no question after the short idle time, and a session with a question after the long one", async () => {
    const engine = fakeEngine(() => words("ok"));
    const { sessions, move } = broker(engine);
    await sessions.prestart("pat");
    await sessions.prestart("kim");
    sessions.free((await sessions.take("kim", "question")).session);
    move(5_000);
    await sessions.sweep();
    expect(engine.sessions.map((one) => one.stopped)).toEqual([true, false]);
    move(25_000);
    await sessions.sweep();
    expect(engine.sessions.map((one) => one.stopped)).toEqual([true, true]);
  });

  it("gives the error of a failed start, frees the place, and the next question starts a new session", async () => {
    let fail = true;
    const inner = fakeEngine(() => words("ok"));
    const { sessions } = broker({
      start: async (options) => {
        if (fail) throw new Error("no lease");
        return inner.start(options);
      },
    });
    await expect(sessions.prestart("pat")).rejects.toThrow("no lease");
    expect(sessions.size).toBe(0);
    fail = false;
    expect((await sessions.take("pat", "question")).start).toBe("cold");
  });
});

/** A host with one plan that Pat reads, and one plan that Pat does not read. */
function fixture(options: SampleOptions = {}) {
  const host = sampleHost({ scopeMs: 0, answer: () => words("ok"), ...options });
  const plan = host.shop.addPlan({ name: "The shed", readers: ["pat"] });
  const hidden = host.shop.addPlan({ name: "The other plan" });
  const prestart = (who: Principal | undefined, input: unknown): Promise<unknown> => host.call("copilot.prestart", input, who);
  const wordsOf = (run: Promise<unknown>): Promise<string> => run.then(() => "passed", (error: unknown) => (error as Error).message);
  return { ...host, plan, hidden, prestart, wordsOf };
}

describe("the procedure copilot.prestart", () => {
  it("gives a span and a count for each call, and a failed start is an error of the span, with started false", async () => {
    const { copilot, plan, hidden, prestart } = fixture();
    expect(await prestart(PAT, { project: plan })).toEqual({ started: true });
    expect(await prestart(PAT, { project: plan })).toEqual({ started: false });
    await expect(prestart(PAT, { project: hidden })).rejects.toThrow(hidden);
    await copilot.stop();
    const failing = fixture({ engine: { start: async () => Promise.reject(new Error("no lease")) } });
    expect(await failing.prestart(PAT, { project: failing.plan })).toEqual({ started: false });
    const spans = (await capture.spans()).filter((span) => span.name === COPILOT_PRESTART.call);
    expect(spans.map((span) => [span.attributes[A.outcome], span.attributes[COPILOT_PRESTART.started], span.status.code])).toEqual([["ok", true, 0], ["ok", false, 0], ["refused", false, 0], ["error", false, 2]]);
    expect(spans[3]!.events.map((event) => event.name)).toContain("exception");
    const points = (await capture.points()).filter((point) => point.name === M.calls && point.attributes[A.call] === COPILOT_PRESTART.call);
    expect(points.map((point) => [point.attributes[A.outcome], point.value]).sort()).toEqual([["error", 1], ["ok", 2], ["refused", 1]]);
    // The failed start is an error record in the trace of its call. A refusal is no fault, so it has none.
    const records = (await capture.logRecords()).filter((record) => record.body === "copilot: a prestart failed");
    expect(records.map((record) => record.spanContext?.traceId)).toEqual([spans[3]!.spanContext().traceId]);
  });

  it("refuses a project that the person does not read with the words of copilot.say, and starts no session", async () => {
    const { copilot, sessions, hidden, prestart, say, wordsOf } = fixture();
    // A call with no project names no project to check, so the schema refuses it.
    expect(await wordsOf(prestart(PAT, {}))).not.toBe("passed");
    const said = await wordsOf(say({ project: hidden, text: "Hello" }, PAT));
    expect(said).toContain(hidden);
    expect(await wordsOf(prestart(PAT, { project: hidden }))).toBe(said);
    expect(await wordsOf(prestart(PAT, { project: "plan-none" }))).toBe(said.replace(hidden, "plan-none"));
    expect([sessions, copilot.size]).toEqual([[], 0]);
  });

  it("refuses a caller with no name with the words of copilot.say, and starts no session", async () => {
    const { copilot, sessions, plan, prestart, say, wordsOf } = fixture();
    const said = await wordsOf(say({ text: "Hello" }, undefined));
    expect(said).toContain("only for a caller with a name");
    expect(await wordsOf(prestart(undefined, { project: plan }))).toBe(said);
    expect([sessions, copilot.size]).toEqual([[], 0]);
  });

  it("checks another place of a host with the function of the host, in place of the project", async () => {
    const asked: unknown[] = [];
    const { copilot, sessions } = fixture({
      prestartCheck: (who, place) => {
        asked.push([who?.id, place]);
        if (who?.id !== "pat") throw new SampleRefusal("there is no board");
      },
    });
    await expect(copilot.prestart(KIM, { board: "b1" })).rejects.toThrow("there is no board");
    expect(sessions).toEqual([]);
    expect(await copilot.prestart(PAT, { board: "b1" })).toBe(true);
    expect(asked).toEqual([["kim", { board: "b1" }], ["pat", { board: "b1" }]]);
  });
});
