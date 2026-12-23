// The copilot over HTTP on the sample host: the answer comes as a stream, as a page gets it. The model is scripted, so no process runs.
import { afterEach, describe, expect, it } from "vitest";
import { personOn, serveHost, type HttpHost } from "../test/http-host.js";
import { Workshop } from "../test/sample-app.js";
import { all, answerOf, eventOf, sampleHost, toolAnswer, type SampleEvent } from "../test/sample-host.js";
import { COPILOT_TEXT_MAX } from "./copilot.js";
import type { TalkAnswer } from "./talk.js";
import { gate, type FakeAnswer } from "./testing.js";

const stops: HttpHost["stop"][] = [];
afterEach(async () => {
  for (const stop of stops.splice(0)) await stop();
});

/** One host on HTTP with one plan that Pat reads. */
async function rack(answer: FakeAnswer) {
  const shop = new Workshop();
  const plan = shop.addPlan({ name: "The shed", readers: ["pat"] });
  const host = sampleHost({ shop, answer });
  const web = await serveHost(host);
  stops.push(web.stop);
  return { ...host, web, plan, pat: personOn(web.port, "pat"), kim: personOn(web.port, "kim") };
}

/** A model that writes two parts, and waits for the test between them. */
function twoParts(): { readonly more: ReturnType<typeof gate>; readonly answer: FakeAnswer } {
  const more = gate();
  return {
    more,
    answer: async function* (text) {
      if (text.endsWith("FAIL")) throw new Error("the model has no answer");
      yield { type: "text", text: "The first words." };
      await more.opened;
      yield { type: "text", text: " The last words." };
    },
  };
}

describe("the copilot over HTTP", () => {
  it("gives the page the first text while the model still writes, and then the rest and the end", async () => {
    const { more, answer } = twoParts();
    const { pat, plan } = await rack(answer);
    const events: SampleEvent[] = [];
    let over = false;
    const reading = (async () => {
      for await (const event of pat.say({ project: plan, text: "What is open?" })) events.push(event);
    })().finally(() => (over = true));
    await expect.poll(() => answerOf(events), { timeout: 5000 }).toBe("The first words.");
    expect(over).toBe(false);
    more.open();
    await reading;
    expect(answerOf(events)).toBe("The first words. The last words.");
    expect([events[0]!.type, events.at(-1)!.type]).toEqual(["start", "end"]);
  });

  it("gives an error of a hidden project, of a model with no answer, of a text that is too long and of a caller with no name", async () => {
    const { pat, kim, plan, web, sessions } = await rack(twoParts().answer);
    const error = (stream: AsyncIterable<SampleEvent>): Promise<unknown> => all(stream).then(() => Promise.reject(new Error("the call gave an answer")), (caught: unknown) => caught);
    expect(await error(kim.say({ project: plan, text: "Hello" }))).toMatchObject({ code: "UNPROCESSABLE_ENTITY", message: expect.stringContaining(`there is no plan ${plan}`) });
    expect(await error(pat.say({ project: plan, text: "x".repeat(COPILOT_TEXT_MAX + 1) }))).toMatchObject({ code: "VALIDATION_ERROR" });
    expect(sessions).toHaveLength(0);
    expect(await error(pat.say({ project: plan, text: "FAIL" }))).toMatchObject({ message: expect.stringContaining("the model has no answer") });
    const guest = await fetch(`http://127.0.0.1:${String(web.port)}/api/copilot/talk`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(guest.status).toBe(401);
  });

  it("keeps the answer of a turn when the page goes, and stops an answer with no turn", async () => {
    const { more, answer } = twoParts();
    const { pat, sessions } = await rack(answer);
    const leave = async (input: Record<string, unknown>): Promise<void> => {
      const left = new AbortController();
      for await (const event of pat.say(input, left.signal)) if (event.type === "text") break;
      left.abort();
    };
    const stateOf = async (question: string): Promise<unknown> => (await pat.call<TalkAnswer>("copilot.talk", {})).turns?.find((turn) => turn.question === question)?.state;
    await leave({ text: "With no turn" });
    await expect.poll(() => stateOf("With no turn"), { timeout: 5000 }).toBe("stopped");
    await leave({ text: "With a turn", turn: "turn-http-1" });
    more.open();
    await expect.poll(() => stateOf("With a turn"), { timeout: 5000 }).toBe("done");
    expect((await pat.call<TalkAnswer>("copilot.talk", {})).turns!.at(-1)).toMatchObject({ id: "turn-http-1", answer: "The first words. The last words." });
    expect(sessions.length).toBeGreaterThan(0);
  });

  it("changes a record only at the Keep of the person who got the card", async () => {
    const { pat, kim, plan, shop } = await rack(toolAnswer);
    const card = eventOf(await all(pat.say({ text: `rename_plan ${JSON.stringify({ plan, name: "The barn" })}` })), "action");
    expect(shop.plans.get(plan)!.name).toBe("The shed");
    await expect(kim.call("copilot.act", { id: card.id, keep: true })).rejects.toMatchObject({ code: "UNPROCESSABLE_ENTITY" });
    expect(shop.plans.get(plan)!.name).toBe("The shed");
    expect(await pat.call("copilot.act", { id: card.id, keep: true })).toMatchObject({ kept: true, result: "The plan has the name The barn." });
    expect(shop.plans.get(plan)!.name).toBe("The barn");
  });

  it("stops each session when the host stops, also in the middle of an answer", async () => {
    const { pat, plan, sessions, web } = await rack(twoParts().answer);
    const events: SampleEvent[] = [];
    const reading = (async () => {
      for await (const event of pat.say({ project: plan, text: "One more" })) events.push(event);
    })().then(() => "ended", () => "failed");
    await expect.poll(() => answerOf(events), { timeout: 5000 }).toBe("The first words.");
    await web.stop();
    stops.length = 0;
    expect(await reading).toBe("failed");
    expect(sessions).toHaveLength(1);
    expect(sessions.every((one) => one.stopped)).toBe(true);
  });
});
