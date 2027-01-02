/** The spoken talk, with made-up ports. No test here starts an engine, plays a sound or waits for a real time. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createSpokenCutter, runTalk, sentencesOf, TALK_DELAY, TALK_DURATION, TALK_END, TALK_FAILED, TALK_TURN, type TalkEvent, type TalkOptions, type TalkTurn } from "./talk.js";

/** This function lets each waiting promise run. */
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** A source that a test feeds. */
function feed<T>() {
  const items: T[] = [];
  let wake = (): void => undefined;
  let over = false;
  let error: unknown;
  return {
    push: (...more: T[]) => (items.push(...more), wake()),
    end: () => ((over = true), wake()),
    fail: (reason: unknown) => ((error = reason), wake()),
    async *[Symbol.asyncIterator](): AsyncGenerator<T> {
      for (;;) {
        while (items.length > 0) yield items.shift()!;
        if (error !== undefined) throw error;
        if (over) return;
        await new Promise<void>((resolve) => (wake = resolve));
      }
    },
  };
}

/** A talk with made-up ports. The player ends a sound when the test calls `finish`. */
function talk(more: Partial<TalkOptions<string>> = {}) {
  const heard = feed<TalkEvent>();
  const answers: { readonly text: string; readonly signal: AbortSignal; readonly parts: ReturnType<typeof feed<string>> }[] = [];
  const log: string[] = [];
  const turns: TalkTurn[] = [];
  const clock = { ms: 0 };
  let finish = (): void => undefined;
  const ended = runTalk<string>({
    heard,
    answer(text, signal) {
      const parts = feed<string>();
      answers.push({ text, signal, parts });
      return parts;
    },
    async *say(sentence) {
      log.push(`say ${sentence}`);
      yield sentence;
    },
    player: {
      play: (sound, signal) =>
        new Promise((resolve) => {
          log.push(`play ${sound}`);
          finish = resolve;
          signal.addEventListener("abort", () => (log.push(`cut ${sound}`), resolve()), { once: true });
        }),
      pause: () => void log.push("pause"),
      resume: () => void log.push("resume"),
    },
    onTurn: (turn) => void turns.push(turn),
    startedAt: 1_000,
    now: () => clock.ms,
    ...more,
  });
  ended.catch(() => undefined);
  return { heard, answers, log, turns, clock, ended, finish: async () => (finish(), settle()) };
}

const asks = (text: string, end = 1): TalkEvent => ({ type: "text", text, end });

describe("runTalk", () => {
  it("says the first sentence while the answer still arrives, and measures the wait from the end of the sentence", async () => {
    const { heard, answers, log, turns, clock, ended, finish } = talk();
    heard.push({ type: "speech" }, asks("How is the build?", 2));
    await settle();
    answers[0]!.parts.push("It is gr", "een. Two ");
    clock.ms = 4_500;
    await settle();
    expect(log).toEqual(["pause", "resume", "say It is green.", "play It is green."]);
    answers[0]!.parts.push("checks are open.");
    answers[0]!.parts.end();
    await settle();
    // The next sound is ready before the end of the first one
    expect(log.at(-1)).toBe("say Two checks are open.");
    await finish();
    expect(log.at(-1)).toBe("play Two checks are open.");
    heard.push({ type: "end" });
    await finish();
    await ended;
    expect(turns).toEqual([{ asked: "How is the build?", answer: "It is green. Two checks are open.", said: ["It is green.", "Two checks are open."], end: "done", waitSeconds: 1.5 }]);
  });

  it("stops the voice and the answer at a new sentence, and keeps what the person heard", async () => {
    const { heard, answers, log, turns, ended, finish } = talk();
    heard.push(asks("Tell me all."));
    await settle();
    answers[0]!.parts.push("One. Two. Three. ");
    await settle();
    await finish();
    heard.push({ type: "speech" });
    await settle();
    expect(log.at(-1)).toBe("pause");
    expect(answers[0]!.signal.aborted).toBe(false);
    heard.push(asks("Stop, a new question."));
    await settle();
    expect(answers[0]!.signal.aborted).toBe(true);
    expect(log.slice(-2)).toEqual(["cut Two.", "resume"]);
    expect(turns).toMatchObject([{ asked: "Tell me all.", answer: "One. Two. Three. ", said: ["One."], end: "stopped" }]);
    answers[1]!.parts.push("Yes.");
    answers[1]!.parts.end();
    heard.end();
    await settle();
    await finish();
    await ended;
    expect(turns[1]).toMatchObject({ asked: "Stop, a new question.", said: ["Yes."], end: "done" });
    expect(log.filter((line) => line === "play Three.")).toEqual([]);
  });

  it.each<TalkEvent>([asks(" "), { type: "failed" }])("goes on after a sound with no words: %j", async (event) => {
    const { heard, answers, log, turns, ended, finish } = talk();
    heard.push(asks("Hello."));
    await settle();
    heard.push({ type: "speech" });
    await settle();
    answers[0]!.parts.push("Good day.");
    answers[0]!.parts.end();
    await settle();
    // The sound is ready, and it waits while the person speaks
    expect(log).not.toContain("play Good day.");
    heard.push(event);
    await settle();
    expect(log.at(-1)).toBe("play Good day.");
    heard.push({ type: "speech" }, { type: "end" });
    await settle();
    await finish();
    await ended;
    expect(answers).toHaveLength(1);
    expect(turns).toMatchObject([{ end: "done", said: ["Good day."] }]);
  });

  it("stays quiet when the person speaks again before the result of the last sound", async () => {
    const { heard, answers, log, ended, finish } = talk();
    heard.push(asks("Tell me all."));
    await settle();
    answers[0]!.parts.push("One. ");
    await settle();
    // A cough, then a sentence that starts before the cough has its empty text
    heard.push({ type: "speech" }, { type: "speech" }, asks(""));
    await settle();
    expect(log.at(-1)).toBe("pause");
    heard.push(asks("Stop."));
    await settle();
    expect(log.slice(-2)).toEqual(["cut One.", "resume"]);
    answers[1]!.parts.end();
    heard.end();
    await finish();
    await ended;
  });

  it("starts the next turn when the ports do not obey the signal", async () => {
    const { heard, answers, turns, ended } = talk({ player: { play: () => new Promise(() => undefined), pause: () => undefined, resume: () => undefined } });
    heard.push(asks("One?"));
    await settle();
    answers[0]!.parts.push("An answer. And more.");
    await settle();
    heard.push(asks("Two?"));
    await settle();
    expect(turns).toMatchObject([{ asked: "One?", said: [], end: "stopped" }]);
    answers[1]!.parts.end();
    heard.end();
    await ended;
    expect(turns[1]).toEqual({ asked: "Two?", answer: "", said: [], end: "done", waitSeconds: undefined });
  });

  it("ends a turn at the error of the voice, and goes on with the talk", async () => {
    let calls = 0;
    const { heard, answers, turns, ended, finish } = talk({
      async *say(sentence) {
        calls += 1;
        if (calls === 1) throw new Error("no voice");
        yield sentence;
      },
    });
    heard.push(asks("One?"));
    await settle();
    // The answer does not end, and the turn ends
    answers[0]!.parts.push("First. Second. ");
    await settle();
    expect(turns).toMatchObject([{ end: "failed", error: new Error("no voice") }]);
    expect(answers[0]!.signal.aborted).toBe(true);
    heard.push(asks("Two?"));
    await settle();
    answers[1]!.parts.push("Good.");
    answers[1]!.parts.end();
    heard.end();
    await settle();
    await finish();
    await ended;
    expect(turns[1]).toMatchObject({ end: "done", said: ["Good."] });
  });

  it("ends a turn at the error of the player, while the answer still arrives", async () => {
    const { heard, answers, turns, ended } = talk({
      player: { play: () => Promise.reject(new Error("no sound device")), pause: () => undefined, resume: () => undefined },
    });
    heard.push(asks("One?"));
    await settle();
    answers[0]!.parts.push("First. ");
    await settle();
    expect(turns).toMatchObject([{ said: [], end: "failed", error: new Error("no sound device") }]);
    heard.end();
    await ended;
  });

  it("drops the sounds of a voice that does not obey the signal", async () => {
    const sounds = feed<string>();
    const asked: string[] = [];
    const { heard, answers, turns, log, ended } = talk({ say: (sentence) => (asked.push(sentence), sounds) });
    heard.push(asks("One?"));
    await settle();
    answers[0]!.parts.push("First. Second. ");
    await settle();
    heard.push(asks("Two?"));
    await settle();
    sounds.push("a late sound");
    answers[0]!.parts.push("Third. ");
    await settle();
    expect(asked).toEqual(["First."]);
    expect(log.filter((line) => line.startsWith("play"))).toEqual([]);
    expect(turns).toMatchObject([{ answer: "First. Second. ", end: "stopped" }]);
    answers[1]!.parts.end();
    heard.end();
    await ended;
  });

  it("rejects with the error of onTurn", async () => {
    const { heard, answers, ended } = talk({
      onTurn: () => {
        throw new Error("no store");
      },
    });
    heard.push(asks("One?"));
    await settle();
    answers[0]!.parts.end();
    await settle();
    heard.end();
    await expect(ended).rejects.toThrow("no store");
  });

  it("measures on the clock of the computer when the host gives none", async () => {
    const { heard, answers, turns, ended, finish } = talk({ now: undefined, startedAt: performance.now() - 2_000 });
    heard.push(asks("One?", 1));
    await settle();
    answers[0]!.parts.push("Yes.");
    answers[0]!.parts.end();
    await settle();
    await finish();
    heard.end();
    await ended;
    // The sentence ended one second before the start of the talk
    expect(turns[0]!.waitSeconds).toBeGreaterThanOrEqual(1);
  });

  it("starts no turn when the host stopped the talk before its start", async () => {
    const { answers, turns, ended } = talk({ signal: AbortSignal.abort() });
    await ended;
    expect([answers, turns]).toEqual([[], []]);
  });

  it.each(["before", "after"])("stops all when the host stops the talk %s the last event", async (when) => {
    const stop = new AbortController();
    const { heard, answers, turns, log, ended } = talk({ signal: stop.signal });
    heard.push(asks("One?"));
    await settle();
    answers[0]!.parts.push("An answer. ");
    await settle();
    if (when === "after") heard.push({ type: "end" });
    await settle();
    stop.abort();
    await ended;
    expect(log).toContain("cut An answer.");
    expect(turns).toMatchObject([{ end: "stopped" }]);
  });

  it("stops the voice and rejects when the events fail", async () => {
    const { heard, answers, turns, ended } = talk();
    heard.push(asks("One?"));
    await settle();
    heard.fail(new Error("the connection is gone"));
    await expect(ended).rejects.toThrow("the connection is gone");
    expect(answers[0]!.signal.aborted).toBe(true);
    expect(turns).toMatchObject([{ end: "stopped" }]);
  });
});

describe("createSpokenCutter", () => {
  /** This function gives the sentences of a text that arrives in parts. */
  const cut = (parts: readonly string[]): string[] => {
    const cutter = createSpokenCutter();
    return [...parts.flatMap((part) => cutter.push(part)), ...cutter.end()];
  };

  it("gives the same words for each cut of the parts", () => {
    const word = fc.constantFrom("Pi", "is", "3.14", "now.", "Is", "it?", "Yes!", "\n\n", "- - -", "café");
    fc.assert(
      fc.property(fc.array(word, { maxLength: 30 }), fc.integer({ min: 1, max: 9 }), (words, size) => {
        const text = words.join(" ");
        const parts = text.match(new RegExp(`[^]{1,${size}}`, "gu")) ?? [];
        const flat = (sentences: readonly string[]): string => sentences.join("").replace(/[^\p{L}\p{N}]/gu, "");
        expect(flat(cut(parts))).toBe(flat(sentencesOf(text)));
      }),
    );
  });

  it("gives a sentence at its end, with no wait for the next one", () => {
    const cutter = createSpokenCutter();
    expect(cutter.push("Let me look.")).toEqual([]);
    expect(cutter.push(" ")).toEqual(["Let me look."]);
    expect(cutter.push("A title\n\n")).toEqual(["A title"]);
    // A number of a list and an initial are no sentence
    expect(createSpokenCutter().push("1. ")).toEqual([]);
    expect(createSpokenCutter().push("Ask J. ")).toEqual([]);
  });

  it("keeps the number of a list and an initial with the text after them, for each cut of the parts", () => {
    const text = "Do this. 1. Open the file. 2. Ask J. Smith. Good.";
    const sentences = ["Do this.", "1. Open the file.", "2. Ask J. Smith.", "Good."];
    expect(sentencesOf(text)).toEqual(sentences);
    for (let size = 1; size <= text.length; size++) expect(cut(text.match(new RegExp(`.{1,${size}}`, "gu"))!)).toEqual(sentences);
  });

  it("does not cut a sentence at a line break, and cuts a list at its items", () => {
    const text = "The build\nis green. Steps\n1. Open the\nfile.\n- Close it\n\nDone";
    const sentences = ["The build is green.", "Steps", "1. Open the file.", "- Close it", "Done"];
    expect(sentencesOf(text)).toEqual(sentences);
    for (let size = 1; size <= text.length; size++) expect(cut(text.match(new RegExp(`[^]{1,${size}}`, "gu"))!)).toEqual(sentences);
  });

  it("gives a sentence with a number at its end immediately, and each sentence at the end of a paragraph", () => {
    expect(createSpokenCutter().push("The number of failed checks is 12. ")).toEqual(["The number of failed checks is 12."]);
    expect(createSpokenCutter().push("Ask J.\n\n")).toEqual(["Ask J."]);
  });

  it("is fast for a part with many line breaks or spaces", () => {
    // A cut with a quadratic cost takes minutes here, and the time limit of the test stops it
    for (const space of ["\n", " ", "\n ", "\t"]) expect(cut(["One", `${space.repeat(200_000)}x`, "y"]).join(" ")).toBe("One xy");
  });

  it("keeps a number whole", () => {
    expect(cut(["It is 3.", "14 now. ", "Good."])).toEqual(["It is 3.14 now.", "Good."]);
  });

  it("does not keep a long text with no end of a sentence", () => {
    const cutter = createSpokenCutter();
    const given = cutter.push("word ".repeat(500) + "la");
    expect(given.join(" ").split(" ")).toHaveLength(500);
    expect(cutter.push("st")).toEqual([]);
    expect(cutter.end()).toEqual(["last"]);
    expect(createSpokenCutter().push("字".repeat(2_001)).join("")).toBe("字".repeat(2_001));
  });
});

describe("the telemetry of a turn", () => {
  const capture = captureTelemetry();
  let unregister = (): void => undefined;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  afterAll(async () => {
    unregister();
    context.disable();
    await capture.shutdown();
  });

  it("gives a span, the wait and the record of a failure, with no text of the talk", async () => {
    const { heard, answers, clock, ended, finish } = talk();
    heard.push(asks("zq-private question", 0));
    await settle();
    clock.ms = 1_750;
    answers[0]!.parts.push("zq-private answer.");
    answers[0]!.parts.end();
    await settle();
    await finish();
    heard.push(asks("zq-private again"));
    await settle();
    answers[1]!.parts.fail(new TypeError("refused: zq-private again"));
    heard.end();
    await ended;

    const spans = (await capture.spans()).filter((span) => span.name === TALK_TURN);
    expect(spans.map((span) => span.attributes)).toEqual([
      { [TALK_END]: "done", "procedures.speech.talk.sentences": 1 },
      { [TALK_END]: "failed", "procedures.speech.talk.sentences": 0, "error.type": "TypeError" },
    ]);
    const records = (await capture.logRecords()).filter((record) => record.eventName === TALK_FAILED);
    expect(records).toHaveLength(1);
    expect(records[0]!.attributes).toEqual({ "exception.type": "TypeError" });
    expect(records[0]!.spanContext?.spanId).toBe(spans[1]!.spanContext().spanId);
    const points = await capture.metricPoints();
    const delay = points.filter((point) => point.name === TALK_DELAY);
    expect(delay).toMatchObject([{ attributes: { [TALK_END]: "done" }, value: { count: 1, sum: 0.75 } }]);
    // The turn that failed before its first sound is in the duration
    const turns = points.filter((point) => point.name === TALK_DURATION);
    expect(turns).toMatchObject([{ attributes: { [TALK_END]: "done" }, value: { count: 1 } }, { attributes: { [TALK_END]: "failed" }, value: { count: 1 } }]);
    expect(JSON.stringify([spans.map((span) => [span.attributes, span.events]), records[0]!.body, records[0]!.attributes])).not.toContain("zq-private");
  });
});
