/** The dialog with a made-up voice: the person always has the right of way. */

import { describe, expect, it } from "vitest";
import { runDialog, type DialogOptions, type HeardEvent } from "./dialog.js";

const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

/** This function starts a dialog. The test gives each event, and ends each sentence of the voice. */
function dialogOf(options: Partial<DialogOptions> = {}) {
  const queue: (HeardEvent | undefined)[] = [];
  let wake = (): void => undefined;
  const log: string[] = [];
  let finish: (() => void) | undefined;
  async function* heard(): AsyncGenerator<HeardEvent> {
    for (;;) {
      while (queue.length === 0) await new Promise<void>((resolve) => (wake = resolve));
      const event = queue.shift();
      if (event === undefined) return;
      yield event;
    }
  }
  const ended = runDialog({
    heard: heard(),
    answer: async (text) => [`1 ${text}`, `2 ${text}`],
    speak: (sentence, signal) =>
      new Promise((resolve, reject) => {
        log.push(`say ${sentence}`);
        finish = resolve;
        signal.addEventListener("abort", () => (log.push(`cut ${sentence}`), reject(new Error("the sound stopped"))));
      }),
    onState: (state) => log.push(state),
    ...options,
  });
  ended.catch(() => undefined);
  return {
    log,
    ended,
    async hear(event: HeardEvent | undefined) {
      queue.push(event);
      wake();
      await settle();
    },
    async said() {
      finish?.();
      finish = undefined;
      await settle();
    },
  };
}

describe("runDialog", () => {
  it("says the greeting and the answers in sequence", async () => {
    const dialog = dialogOf({ greeting: ["Hello"] });
    await settle();
    await dialog.said();
    await dialog.hear({ type: "speech" });
    await dialog.hear({ type: "text", text: "a" });
    await dialog.said();
    await dialog.said();
    await dialog.hear({ type: "end" });
    await dialog.ended;
    expect(dialog.log).toEqual(["speaking", "say Hello", "listening", "hearing", "thinking", "speaking", "say 1 a", "speaking", "say 2 a", "listening"]);
  });

  it("stops the voice at once when the person speaks, and answers the new text", async () => {
    const dialog = dialogOf();
    await dialog.hear({ type: "text", text: "a" });
    await dialog.hear({ type: "speech" });
    expect(dialog.log.slice(-2)).toEqual(["cut 1 a", "hearing"]);
    await dialog.hear({ type: "text", text: "b" });
    expect(dialog.log.at(-1)).toBe("say 1 b");
    expect(dialog.log).not.toContain("say 2 a");
  });

  it("does not speak over a second sentence when the text of the first one comes late", async () => {
    const dialog = dialogOf();
    await dialog.hear({ type: "speech" });
    await dialog.hear({ type: "speech" });
    await dialog.hear({ type: "text", text: "a" });
    expect(dialog.log.filter((line) => line.startsWith("say"))).toEqual([]);
    expect(dialog.log.at(-1)).toBe("hearing");
    await dialog.hear({ type: "text", text: "b" });
    expect(dialog.log.filter((line) => line.startsWith("say"))).toEqual(["say 1 b"]);
  });

  it("says the rest after a cough", async () => {
    const dialog = dialogOf();
    await dialog.hear({ type: "text", text: "a" });
    await dialog.said();
    await dialog.hear({ type: "speech" });
    await dialog.hear({ type: "text", text: " " });
    expect(dialog.log.filter((line) => line.startsWith("say"))).toEqual(["say 1 a", "say 2 a", "say 2 a"]);
  });

  it("does not start to speak while the person speaks, and says the answer after the cough", async () => {
    let give = (_: readonly string[]): void => undefined;
    const dialog = dialogOf({ answer: () => new Promise((resolve) => (give = resolve)) });
    await dialog.hear({ type: "text", text: "a" });
    await dialog.hear({ type: "speech" });
    give(["slow"]);
    await settle();
    expect(dialog.log).toEqual(["thinking", "hearing"]);
    await dialog.hear({ type: "text", text: "" });
    expect(dialog.log.at(-1)).toBe("say slow");
  });

  it("says the missed sentence after a sound that the engine could not read, or the rest without one", async () => {
    const dialog = dialogOf({ missed: ["Again, please"] });
    await dialog.hear({ type: "failed" });
    expect(dialog.log.at(-1)).toBe("say Again, please");
    // The rest of a cut answer comes after it, one time
    const cut = dialogOf({ missed: ["Again, please"] });
    await cut.hear({ type: "text", text: "a" });
    for (let at = 0; at < 2; at += 1) {
      await cut.hear({ type: "speech" });
      await cut.hear({ type: "failed" });
    }
    await cut.said();
    await cut.said();
    expect(cut.log.filter((each) => each.startsWith("say "))).toEqual(["say 1 a", "say Again, please", "say Again, please", "say 1 a", "say 2 a"]);
    const plain = dialogOf();
    await plain.hear({ type: "failed" });
    expect(plain.log).toEqual(["listening"]);
  });

  it("ends with the error of an answer", async () => {
    const dialog = dialogOf({ answer: () => Promise.reject(new Error("no host")) });
    await dialog.hear({ type: "text", text: "a" });
    await dialog.hear({ type: "text", text: "b" });
    await expect(dialog.ended).rejects.toThrow("no host");
  });

  it("goes on after an error when the page takes the errors", async () => {
    const errors: unknown[] = [];
    let calls = 0;
    const dialog = dialogOf({
      answer: async (text) => {
        calls += 1;
        if (calls === 1) throw new Error("one time");
        return [text];
      },
      onError: (error) => errors.push(error),
    });
    await dialog.hear({ type: "text", text: "a" });
    await dialog.hear({ type: "text", text: "b" });
    expect(dialog.log.at(-1)).toBe("say b");
    expect(errors).toEqual([new Error("one time")]);
    await dialog.said();
    await dialog.hear(undefined);
    await dialog.ended;
  });
});
