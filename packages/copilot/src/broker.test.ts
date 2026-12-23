// The broker of the copilot sessions on a scripted engine: one session for each person, shared by all the tabs.
// The calls go through the interceptor of the sample host. The people and the records are made up.
import type { Principal } from "@procedures/client";
import { detachedLifecycle, fakeClock } from "@mark1russell7/service/testing";
import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { inArea, KIM, OWNER, PAT } from "../test/sample-app.js";
import { all, answerOf, eventOf, results, sampleHost, toolAnswer, type SampleEvent, type SampleOptions } from "../test/sample-host.js";
import { useTelemetry } from "../test/telemetry.js";
import { COPILOT_IDLE_MS, COPILOT_MAX, COPILOT_SESSION_MB, copilotLoop, sessionsFor } from "./broker.js";
import { COPILOT_ATTRIBUTES as A, COPILOT_METRICS as M, COPILOT_SESSION_EVENT } from "./telemetry.js";
import { words, type FakeAnswer } from "./testing.js";

const capture = useTelemetry();
const SEEDS = seedsFrom(process.env["SEED"], [seedOf("copilot-broker") | 0]);

/** Two plans that Pat reads, and one plan that Kim reads. */
function fixture(answer: FakeAnswer, limits: SampleOptions = {}) {
  const host = sampleHost({ answer, scopeMs: 0, ...limits });
  const { shop } = host;
  const shed = shop.addPlan({ name: "The shed", readers: ["pat"] });
  const barn = shop.addPlan({ name: "The barn", readers: ["pat"] });
  const tech = shop.addPlan({ name: "The TECHWORD plan", readers: ["kim"], area: "metal" });
  const ask = async (who: Principal, text: string, project: string | undefined = shed): Promise<SampleEvent[]> => all(await host.say({ project, text }, who));
  return { ...host, shed, barn, tech, ask };
}

const startOf = (events: readonly SampleEvent[]): string => eventOf(events, "start").start;

describe("one session for each person", () => {
  it("gives two tabs of one person on two projects the same session, also when they ask at the same time", async () => {
    const { ask, sessions, shed, barn } = fixture(() => words("ok"));
    const both = await Promise.all([ask(PAT, "ONE", shed), ask(PAT, "TWO", barn)]);
    expect(sessions).toHaveLength(1);
    expect(both.map(startOf)).toEqual(["cold", "warm"]);
    expect(sessions[0]!.asked.map((text) => text.slice(-3))).toEqual(["ONE", "TWO"]);
  });

  it("gives a tab with another choice of the page the same session", async () => {
    const { ask, sessions, shed, tech } = fixture(() => words("ok"));
    await ask(OWNER, "ONE", shed);
    // The choice of the area hides the records of the other area. The session still has them, and the person still reads them.
    expect(startOf(await ask(inArea(OWNER, "metal"), "TWO", tech))).toBe("warm");
    expect(startOf(await ask(OWNER, "THREE", shed))).toBe("warm");
    expect(sessions).toHaveLength(1);
  });

  it("gives a second person another session", async () => {
    const { ask, sessions, tech } = fixture(() => words("ok"));
    await ask(PAT, "PATWORD");
    expect(startOf(await ask(KIM, "KIMWORD", tech))).toBe("cold");
    expect(sessions.map((one) => one.asked.join().match(/PATWORD|KIMWORD/g))).toEqual([["PATWORD"], ["KIMWORD"]]);
  });

  it("holds one session for each person for each order of the questions, and never mixes the words of two people", async () => {
    const people = { pat: PAT, kim: KIM, owner: OWNER };
    const turn = fc.record({ who: fc.constantFrom("pat" as const, "kim" as const, "owner" as const), second: fc.boolean(), together: fc.boolean() });
    for (const seed of SEEDS) {
      await fc.assert(
        fc.asyncProperty(fc.array(turn, { minLength: 1, maxLength: 12 }), async (turns) => {
          const { ask, sessions, shed, barn, tech } = fixture(() => words("ok"), { max: 3 });
          const open: Promise<unknown>[] = [];
          for (const { who, second, together } of turns) {
            open.push(ask(people[who], `WORD-${who}`, who === "kim" ? tech : second ? barn : shed));
            if (!together) await Promise.all(open);
          }
          await Promise.all(open);
          const names = sessions.map((one) => new Set(one.asked.map((text) => /WORD-(\w+)/.exec(text)![1])));
          expect(names.every((set) => set.size === 1)).toBe(true);
          expect(sessions).toHaveLength(new Set(turns.map((one) => one.who)).size);
        }),
        { seed, numRuns: 12 },
      );
    }
  }, 30_000);

  it("answers a page with no project", async () => {
    const { ask, say, sessions } = fixture(toolAnswer);
    await ask(PAT, "ONE");
    const answer = await all(await say({ text: 'call {"path":"notes.list"}' }, PAT));
    expect(startOf(answer)).toBe("warm");
    expect(results(answer)).toEqual([{ notes: [] }]);
    expect(sessions[0]!.asked.at(-1)).toContain("No project is open on this page.");
    expect(sessions).toHaveLength(1);
  });
});

describe("the end and the warm restart", () => {
  it("ends a session after 30 minutes with no question, and the next session gets the earlier turns of the person", async () => {
    let now = 1_000_000;
    const { ask, sessions, copilot, barn } = fixture(() => words("The roof is WETWORD"), { now: () => now });
    expect(COPILOT_IDLE_MS).toBe(30 * 60_000);
    await ask(PAT, "How is the roof?");
    now += COPILOT_IDLE_MS - 1;
    await copilot.sweep();
    expect(sessions[0]!.stopped).toBe(false);
    now += 1;
    await copilot.sweep();
    expect(sessions[0]!.stopped).toBe(true);
    expect(startOf(await ask(PAT, "And now?", barn))).toBe("resumed");
    expect(sessions[1]!.asked[0]).toContain("How is the roof?");
    expect(sessions[1]!.asked[0]).toContain("WETWORD");
    await ask(PAT, "Again", barn);
    expect(sessions[1]!.asked[1]).not.toContain("WETWORD");
  });

  it("runs the sweep in a worker of the service, and a sweep that fails is a record in the log and no end of the worker", async () => {
    const clock = fakeClock();
    let sweeps = 0;
    const loop = copilotLoop({
      sweep: async () => {
        sweeps += 1;
        if (sweeps === 1) throw new Error("the store is not there");
      },
    }, { everyS: 30, clock });
    await loop.start(new AbortController().signal, detachedLifecycle());
    for (let second = 0; second < 95; second++) await clock.advance(1_000);
    expect(sweeps).toBeGreaterThanOrEqual(3);
    expect((await capture.logRecords()).map((record) => record.body)).toEqual(["copilot: a sweep of the sessions failed"]);
    await loop.stopIntake();
    const before = sweeps;
    await clock.advance(60_000);
    expect(sweeps).toBe(before);
    await loop.close();
  });

  it("gives no earlier turn after the person lost a record of it, also when another project is open", async () => {
    let now = 1_000_000;
    const { ask, sessions, copilot, shop, shed, barn } = fixture(() => words("WETWORD"), { now: () => now });
    const roof = shop.addNote({ title: "The roof", readers: ["pat"], plan: shed });
    await ask(PAT, "How is the roof?", shed);
    expect(startOf(await ask(PAT, "The barn?", barn))).toBe("warm");
    shop.notes.get(roof)!.readers = [];
    expect(startOf(await ask(PAT, "The barn again?", barn))).toBe("cold");
    expect(sessions[0]!.stopped).toBe(true);
    expect(sessions[1]!.asked.join()).not.toContain("WETWORD");
    now += COPILOT_IDLE_MS;
    await copilot.sweep();
    await ask(PAT, "Last", barn);
    expect(sessions[2]!.asked.join()).not.toContain("How is the roof?");
  });
});

describe("an event of the host", () => {
  it("goes into the stream of the answer and into the turn of the talk", async () => {
    const { ask, call, shop } = fixture(toolAnswer);
    const id = shop.addNote({ title: "The roof", readers: ["pat"] });
    const events = await ask(PAT, "show_notes {}");
    expect(events.filter((event) => event.type === "show")).toEqual([{ type: "show", notes: [{ id, title: "The roof" }] }]);
    expect(answerOf(events)).toContain('{"shown":1}');
    expect(await call("copilot.talk", {}, PAT)).toMatchObject({ turns: [{ shows: [{ notes: [{ id, title: "The roof" }] }] }] });
  });
});

describe("the capacity and the telemetry of the sessions", () => {
  it("gives the sessions of an amount of memory, which never need more than the memory", () => {
    expect([sessionsFor(1), sessionsFor(4), sessionsFor(16)]).toEqual([1, 4, 17]);
    expect(COPILOT_MAX).toBe(sessionsFor(4));
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(fc.double({ min: 1, max: 512, noNaN: true }), (gb) => {
          const most = sessionsFor(gb);
          expect(most * COPILOT_SESSION_MB).toBeLessThanOrEqual(gb * 1000);
          expect((most + 1) * COPILOT_SESSION_MB).toBeGreaterThan(gb * 1000);
        }),
        { seed },
      );
    }
  });

  it("shows a refused call in the trace of its turn, and has the session id on no attribute of a span or a metric", async () => {
    const { ask, copilot } = fixture(toolAnswer);
    await ask(PAT, ['call {"path":"costs.read"}', 'call {"path":"SECRETWORD"}', 'call {"path":"notes.list"}', 'call {"path":"clock.break"}'].join("\n"));
    await ask(PAT, "Again");
    const spans = await capture.spans();
    const turns = spans.filter((span) => span.name === "copilot.say");
    const calls = spans.filter((span) => span.name === "copilot.procedure_call");
    const pairs = [["costs.read", "refused"], ["other", "refused"], ["notes.list", "ok"], ["clock.break", "error"]];
    expect(calls.map((span) => [span.attributes[A.procedure], span.attributes[A.outcome], span.spanContext().traceId === turns[0]!.spanContext().traceId])).toEqual(pairs.map((pair) => [...pair, true]));
    expect(JSON.stringify(spans.map((span) => [span.attributes, span.events]))).not.toMatch(/SECRETWORD|FAULTWORD/);
    const ids = turns.map((span) => span.events.find((event) => event.name === COPILOT_SESSION_EVENT)?.attributes?.[A.session]);
    expect(ids[0]).toMatch(/^[\w-]{8,}$/);
    expect(ids[1]).toBe(ids[0]);
    const points = await capture.points();
    expect(JSON.stringify([points.map((point) => point.attributes), spans.map((span) => span.attributes)])).not.toContain(String(ids[0]));
    expect(points.filter((point) => point.name === M.procedureCalls).map((point) => [point.attributes[A.procedure], point.attributes[A.outcome]])).toEqual(pairs);
    expect(points.filter((point) => point.name === M.sessions).map((point) => point.value)).toEqual([1]);
    await copilot.stop();
    // The reader has the delta temporality, so the end of the session is a change of -1.
    expect((await capture.points()).filter((point) => point.name === M.sessions).map((point) => point.value)).toEqual([-1]);
  });
});
