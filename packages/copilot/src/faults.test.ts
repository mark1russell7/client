// The fault suite: the plans of rigor-chaos, applied by rigor-proxy, between a page and the host of the copilot over HTTP. A page that
// loses its stream reads the talk, and it asks again only when the talk does not have the turn. No test here reads a time of a run.
import { faultPlan } from "@mark1russell7/rigor-chaos";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { afterEach, describe, expect, it } from "vitest";
import { personOn, serveHost } from "../test/http-host.js";
import { Workshop } from "../test/sample-app.js";
import { all, eventOf, sampleHost, toolAnswer } from "../test/sample-host.js";
import type { TalkAnswer, TalkTurn } from "./talk.js";
import { chatEnded } from "./turn.js";

const QUESTIONS = 12;
const stops: (() => unknown)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** This function does a step until it gives a value. A step that fails starts again. */
async function until<T>(step: () => Promise<T | undefined>, failed: () => void): Promise<T> {
  for (let tries = 0; tries < 500; tries += 1) {
    try {
      const value = await step();
      if (value !== undefined) return value;
    } catch {
      failed();
    }
  }
  throw new Error("the step did not end");
}

describe.each([1, 2, 3])("the fault suite with the seed %i", (seed) => {
  it("asks each question one time and keeps each change one time, and the talk has each whole answer", async () => {
    const shop = new Workshop();
    const host = sampleHost({ shop, answer: toolAnswer });
    const web = await serveHost(host);
    stops.push(web.stop);
    const plan = faultPlan({ connections: 60, perConnection: 2, kinds: { delay: 2, cut: 2, reset: 2, split: 2, duplicate: 1, reorder: 1, stall: 1 }, within: { frame: 6 } }, seed);
    const proxy = await startFaultProxy({ target: { port: web.port }, plan, protocol: "http" });
    stops.push(() => proxy.close());
    let failures = 0;
    const failed = (): void => void (failures += 1);
    const limit = (): AbortSignal => AbortSignal.timeout(500);

    for (let index = 0; index < QUESTIONS; index += 1) {
      const turn = `turn-${String(seed)}-${String(index).padStart(4, "0")}`;
      const find = async (): Promise<TalkTurn | undefined> => {
        const { turns } = await personOn(proxy.port, "pat").call<TalkAnswer>("copilot.talk", {}, limit());
        // An answer of the talk with no turns is a broken one here, so the page asks for the talk again.
        if (turns === undefined) throw new Error("the talk has no turns");
        return turns.find((one) => one.id === turn);
      };
      const ended = await until(async () => {
        const before = await find();
        if (before === undefined) await all(personOn(proxy.port, "pat").say({ text: `Question ${String(index)}`, turn }, limit()));
        const after = before ?? (await find());
        return after !== undefined && chatEnded(after) ? after : undefined;
      }, failed);
      expect(ended).toMatchObject({ state: "done", answer: "Hello.", question: `Question ${String(index)}` });

      // The card comes on a good connection. Its Keep goes through the faults, and it can go two times.
      const card = eventOf(await all(personOn(web.port, "pat").say({ text: `add_note ${JSON.stringify({ title: `Note ${String(index)}`, text: "x" })}` })), "action");
      const keep = async (): Promise<{ readonly kept: boolean }> => {
        const answer = await personOn(proxy.port, "pat").call<{ readonly kept?: unknown }>("copilot.act", { id: card.id, keep: true }, limit());
        // A frame that comes two times can put the head of a reply into its body. Such an answer tells nothing, so the page sends the Keep again.
        if (typeof answer.kept !== "boolean") throw new Error("the answer of the Keep is broken");
        return { kept: answer.kept };
      };
      expect(await until(keep, failed)).toEqual({ kept: true });
    }

    const asked = host.sessions.flatMap((session) => session.asked).flatMap((text) => /Question \d+$/.exec(text)?.[0] ?? []);
    expect(asked).toEqual(Array.from({ length: QUESTIONS }, (_, index) => `Question ${String(index)}`));
    expect([...shop.notes.values()].map((note) => note.title)).toEqual(Array.from({ length: QUESTIONS }, (_, index) => `Note ${String(index)}`));
    expect(proxy.records.length).toBeGreaterThan(0);
    expect(failures).toBeGreaterThan(0);
  }, 120_000);
});
