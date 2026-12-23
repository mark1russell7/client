// The gate of the first words: with a scripted process that needs BOOT_MS to start, the first question after a pre-start gets its first
// text under FIRST_WORDS_LIMIT_MS. The local run holds it on a fake clock. The run on the wall clock is only in CI (CI=true), or with
// TIMING_GATE=1, because the load of other work moves local times. The file has no telemetry capture: the
// reset of the capture did not end after a test with a fake clock.
import { afterEach, describe, expect, it, vi } from "vitest";
import { PAT } from "../test/sample-app.js";
import { all, eventOf, sampleHost, type SampleEvent } from "../test/sample-host.js";
import { bootingEngine } from "./testing.js";

/** The start of the scripted process, as a probe of a real program measured it on a new session. */
const BOOT_MS = 1_200;
/** The time of the scripted model to its first text. */
const MODEL_MS = 200;
/** The time that the person types before the press of Ask. */
const TYPING_MS = 1_500;
/** The limit of the gate: the time from the question to the first text of a new session that started while the person typed. */
const FIRST_WORDS_LIMIT_MS = 800;
/** The run of the gate on the wall clock: in CI, or on a computer with TIMING_GATE=1. */
const WALL_CLOCK = process.env["CI"] === "true" || process.env["TIMING_GATE"] === "1";

/** A host with one plan of Pat, over a process that needs a time to start. */
function fixture() {
  const host = sampleHost({ scopeMs: 0, engine: bootingEngine(BOOT_MS, MODEL_MS) });
  const plan = host.shop.addPlan({ name: "The shed", readers: ["pat"] });
  return { copilot: host.copilot, prestart: () => host.call("copilot.prestart", { project: plan }, PAT), ask: async () => all(await host.say({ project: plan, text: "What is open?" }, PAT)) };
}

describe("the gate of the first words", () => {
  afterEach(() => vi.useRealTimers());

  type End = Extract<SampleEvent, { readonly type: "end" }>;

  /** This function pre-starts the session or not, types for TYPING_MS and asks, all on a fake clock. It gives the event end. */
  async function onFakeClock(prestarted: boolean): Promise<End> {
    const { copilot, prestart, ask } = fixture();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    try {
      if (prestarted) await prestart();
      await vi.advanceTimersByTimeAsync(TYPING_MS);
      const asked = ask();
      await vi.advanceTimersByTimeAsync(BOOT_MS + MODEL_MS);
      return eventOf(await asked, "end");
    } finally {
      vi.useRealTimers();
      await copilot.stop();
    }
  }

  it("takes the pre-started session as warm, with no session stage and the time of the model only, on a fake clock", async () => {
    const end = await onFakeClock(true);
    expect(end.start).toBe("warm");
    expect(end.stages.session).toBe(0);
    expect(end.firstTextMs, `the first words took ${String(end.firstTextMs)} ms: ${JSON.stringify(end.stages)}`).toBe(MODEL_MS);
  });

  it("waits for the start of the process with no pre-start, on a fake clock", async () => {
    const end = await onFakeClock(false);
    expect(end.start).toBe("cold");
    expect(end.firstTextMs).toBe(BOOT_MS + MODEL_MS);
  });

  it.skipIf(!WALL_CLOCK)(`gives the first text of a new session under ${FIRST_WORDS_LIMIT_MS} ms on the wall clock when the session started while the person typed`, async () => {
    const { copilot, prestart, ask } = fixture();
    try {
      // A page sends copilot.prestart at the first key of the question.
      await prestart();
      await new Promise((resolve) => setTimeout(resolve, TYPING_MS));
      const end = eventOf(await ask(), "end");
      expect(end.firstTextMs).not.toBeNull();
      expect(end.firstTextMs!, `the first words took ${String(end.firstTextMs)} ms: ${JSON.stringify(end.stages)}`).toBeLessThan(FIRST_WORDS_LIMIT_MS);
    } finally {
      await copilot.stop();
    }
  });
});
