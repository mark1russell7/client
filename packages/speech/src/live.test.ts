/**
 * The live procedures with a fake shell and a fake clock: no program starts, and no model is necessary.
 * A connection of a phone loses, repeats and delays chunks, so the tests do that too.
 */

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fakeClock } from "@mark1russell7/algebra/clock";
import fc from "fast-check";
import { afterAll, describe, expect, it } from "vitest";
import { Client, createRegistry, defineModule, LocalTransport } from "@procedures/client";
import { fakeShell, type FakeShellInput, type FakeShellResult } from "@procedures/shell/testing";
import { base64Of, soundOf } from "../test/sounds.js";
import { createSpeechModule, type LiveSpeechOptions, type SpeechLiveEvent, type SpeechLiveFollowInput } from "./index.js";

const temp = mkdtempSync(join(tmpdir(), "speech-live-test-"));
const tempFolder = join(temp, "runs");
const models = join(temp, "models");
afterAll(() => rmSync(temp, { recursive: true, force: true }));
mkdirSync(tempFolder);
mkdirSync(models);
writeFileSync(join(models, "ggml-base.bin"), "a made-up model");

/** The sound of two sentences: 0.3 s to 1.3 s, and 2.1 s to 2.6 s. */
const TWO = soundOf([[300, 0], [1000, 3000], [800, 0], [500, 3000], [900, 0]]);

/** The value after a flag in the argv of the engine. */
const flag = (input: FakeShellInput, name: string): string => input.args[input.args.indexOf(name) + 1]!;

/** The JSON of whisper.cpp with one segment. An empty text gives no segment. */
const json = (text: string): string =>
  JSON.stringify({ result: { language: "en" }, transcription: text === "" ? [] : [{ offsets: { from: 100, to: 400 }, text: ` ${text}`, tokens: [{ text, p: 0.9 }] }] });

/** A fake engine: the text of a sentence is the length of its sound in milliseconds. */
const LENGTHS = (input: FakeShellInput): FakeShellResult => {
  const samples = (readFileSync(flag(input, "-f")).length - 44) / 2;
  writeFileSync(`${flag(input, "-of")}.json`, json(`${samples / 16} ms`));
  return {};
};

function host(engine: (input: FakeShellInput, index: number) => FakeShellResult = LENGTHS, live: LiveSpeechOptions = {}) {
  const shell = fakeShell(engine);
  const clock = fakeClock();
  return { shell, clock, ...clientOf(shell.module, { clock, ...live }) };
}

function clientOf(shellModule: ReturnType<typeof fakeShell>["module"], live: LiveSpeechOptions) {
  const registry = createRegistry(shellModule, createSpeechModule({ executable: "/opt/whisper-cli", modelFolders: [models], tempFolder, env: {}, live }));
  const client = new Client({ transport: new LocalTransport({ registry }) });
  const call = <T>(name: string, input: unknown): Promise<T> => client.call({ service: "speech", operation: `live.${name}` }, input) as Promise<T>;
  return {
    start: async (input: unknown = {}) => (await call<{ id: string }>("start", input)).id,
    push: async (id: string, chunk: number, samples: Int16Array) => (await call<{ next: number }>("push", { id, chunk, audio: base64Of(samples) })).next,
    stop: async (id: string) => (await call<{ stopped: boolean }>("stop", { id })).stopped,
    follow: (input: SpeechLiveFollowInput, signal?: AbortSignal): AsyncIterable<SpeechLiveEvent> =>
      client.stream({ service: "speech", operation: "live.follow" }, input, signal === undefined ? {} : { signal }) as AsyncIterable<SpeechLiveEvent>,
  };
}

/** The chunks of a sound, 100 ms each. */
const chunksOf = (sound: Int16Array): Int16Array[] => Array.from({ length: Math.ceil(sound.length / 1600) }, (_, index) => sound.subarray(index * 1600, (index + 1) * 1600));

async function all(events: AsyncIterable<SpeechLiveEvent>): Promise<SpeechLiveEvent[]> {
  const list: SpeechLiveEvent[] = [];
  for await (const event of events) list.push(event);
  return list;
}

/** This function waits until the test is true. Only real promises and files run in that time. */
async function until(test: () => boolean): Promise<void> {
  for (let turn = 0; turn < 2000 && !test(); turn++) await new Promise((resolve) => setImmediate(resolve));
  expect(test()).toBe(true);
}

const short = (events: readonly SpeechLiveEvent[]): unknown[] => events.map((event) => [event.seq, event.type, ...("text" in event ? [event.text] : [])]);

describe("speech.live", () => {
  it("streams the start of speech, the text of each sentence and the end", async () => {
    const { shell, start, push, stop, follow } = host();
    const id = await start({ speaker: "Ana", language: "en", prompt: "Zoe" });
    const events = all(follow({ id }));
    for (const [index, chunk] of chunksOf(TWO).entries()) expect(await push(id, index, chunk)).toBe(index + 1);
    expect(await stop(id)).toBe(true);
    const list = await events;
    expect(list.map(({ seq }) => seq)).toEqual(list.map((_, index) => index + 1));
    expect(list.filter(({ type }) => type === "speech")).toHaveLength(2);
    expect(list.at(-1)).toMatchObject({ type: "end", reason: "stopped" });
    // The times are seconds from the start of the sound: the sentence starts at 1.9, and its segment 0.1 later
    const second = list.filter((event) => event.type === "text")[1]!;
    expect(second).toMatchObject({ text: "900 ms", segments: [{ speaker: "Ana", text: "900 ms", confidence: 0.9 }] });
    expect([second.start, second.end, second.segments[0]!.start, second.segments[0]!.end].map((time) => Number(time.toFixed(2)))).toEqual([1.9, 2.8, 2, 2.3]);
    expect(shell.calls.map((call) => [flag(call, "-l"), flag(call, "--prompt"), flag(call, "-m")])).toEqual([1, 2].map(() => ["en", "Zoe", join(models, "ggml-base.bin")]));
    // No sound of a person stays on the disk
    expect(readdirSync(tempFolder)).toEqual([]);
  });

  it("gives the start of speech before the sentence ends", async () => {
    const { start, push, follow } = host();
    const id = await start();
    const events = follow({ id })[Symbol.asyncIterator]();
    for (const [index, chunk] of chunksOf(TWO).slice(0, 5).entries()) await push(id, index, chunk);
    expect((await events.next()).value).toMatchObject({ seq: 1, type: "speech" });
    await events.return?.();
  });

  it("gives the same text when the connection loses, repeats and delays chunks", async () => {
    const chunks = chunksOf(TWO);
    await fc.assert(
      fc.asyncProperty(fc.array(fc.constantFrom("send", "lose", "repeat", "early"), { maxLength: 80 }), async (faults) => {
        const { start, push, stop, follow } = host();
        const id = await start();
        const events = all(follow({ id }));
        // The client sends the chunk that the last answer names
        for (let next = 0, step = 0; next < chunks.length; step++) {
          const fault = faults[step] ?? "send";
          if (fault === "lose") continue;
          if (fault === "early" && next + 1 < chunks.length) expect(await push(id, next + 1, chunks[next + 1]!)).toBe(next);
          const answer = await push(id, next, chunks[next]!);
          expect(answer).toBe(next + 1);
          if (fault === "repeat") expect(await push(id, next, chunks[next]!)).toBe(answer);
          next = answer;
        }
        await stop(id);
        expect(short(await events).filter((event) => (event as unknown[])[1] === "text").map((event) => (event as unknown[])[2])).toEqual(["1400 ms", "900 ms"]);
      }),
      { seed: 502, numRuns: 25 },
    );
  });

  it("goes on after a cut connection: the next follow gives the text of the sentence that the engine did not end", async () => {
    // The first run of the engine hangs until its call stops
    const shell = fakeShell(LENGTHS);
    let runs = 0;
    const hangs = defineModule(
      "@procedures/shell",
      shell.procedures.map((procedure) => {
        if (procedure.path.join(".") !== "shell.run") return procedure;
        const handler = async (input: FakeShellInput, ctx: { signal?: AbortSignal }): Promise<unknown> => {
          runs += 1;
          if (runs === 1) await new Promise((_, reject) => ctx.signal!.addEventListener("abort", () => reject(new Error("The program was stopped."))));
          LENGTHS(input);
          return { exitCode: 0, success: true, stdout: "", stderr: "", duration: 1 };
        };
        return { ...procedure, handler } as typeof procedure;
      }),
    );
    const { start, push, stop, follow } = clientOf(hangs, { clock: fakeClock() });
    const id = await start();
    const first: SpeechLiveEvent[] = [];
    const cable = new AbortController();
    const cut = (async () => {
      for await (const event of follow({ id }, cable.signal)) first.push(event);
    })().catch(() => undefined);
    for (const [index, chunk] of chunksOf(TWO).entries()) await push(id, index, chunk);
    await until(() => runs === 1 && first.length === 2);
    cable.abort();
    await cut;
    await stop(id);
    const rest = await all(follow({ id, after: first.at(-1)!.seq }));
    expect(short([...first, ...rest])).toEqual([[1, "speech"], [2, "speech"], [3, "text", "1400 ms"], [4, "text", "900 ms"], [5, "end"]]);
    expect(runs).toBe(3);
    // The last event comes again for a caller that did not get it
    expect(short(await all(follow({ id, after: 4 })))).toEqual([[5, "end"]]);
  });

  it("ends the first follow when a second one starts", async () => {
    const { start, push, stop, follow } = host();
    const id = await start();
    const first = all(follow({ id }));
    await push(id, 0, TWO);
    const second = all(follow({ id, after: 0 }));
    await first;
    await stop(id);
    expect(short(await second).at(-1)).toEqual([5, "end"]);
  });

  it("tells of a sentence with no words, and of a failed engine, and goes on", async () => {
    const results = ["", undefined, "Yes."];
    const { start, push, stop, follow } = host((input, index) => {
      const text = results[index];
      if (text === undefined) return { exitCode: 3, stderr: "zq-private" };
      writeFileSync(`${flag(input, "-of")}.json`, json(text));
      return {};
    });
    const id = await start();
    const events = all(follow({ id }));
    const sound = soundOf([[300, 0], [500, 3000], [800, 0], [500, 3000], [800, 0], [500, 3000], [800, 0]]);
    await push(id, 0, sound);
    await stop(id);
    const list = (await events).filter(({ type }) => type !== "speech");
    expect(list).toMatchObject([{ type: "text", text: "", segments: [] }, { type: "failed", code: "CliToolError" }, { type: "text", text: "Yes." }, { type: "end" }]);
    expect(JSON.stringify(list)).not.toContain("zq-private");
  });

  it("tells at the start that the model is not on the host", async () => {
    const { start } = host();
    await expect(start({ model: "tiny" })).rejects.toThrow(/model tiny is not on this host/);
  });

  it("ends a sound with no new chunk, and drops it later", async () => {
    const { clock, start, push, follow } = host();
    const id = await start();
    await push(id, 0, soundOf([[300, 0], [500, 3000]]));
    const events = all(follow({ id }));
    await until(() => clock.pending === 1);
    await clock.advance(59_999);
    expect(clock.pending).toBe(1);
    await clock.advance(1);
    expect(short(await events)).toEqual([[1, "speech"], [2, "text", "700 ms"], [3, "end"]]);
    expect(clock.pending).toBe(0);
    await expect(push(id, 1, TWO)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await clock.advance(119_999);
    expect(short(await all(follow({ id, after: 2 })))).toEqual([[3, "end"]]);
    await clock.advance(120_000);
    await expect(all(follow({ id }))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("keeps the sentences that wait for two minutes after the last call, not after the last chunk", async () => {
    const { clock, start, push, stop, follow } = host();
    const id = await start();
    await push(id, 0, TWO);
    await clock.advance(50_000);
    await stop(id);
    await clock.advance(119_999);
    expect((await all(follow({ id }))).map(({ type }) => type)).toEqual(["speech", "speech", "text", "text", "end"]);
  });

  it("keeps a sound open while its caller sends a refused chunk again", async () => {
    const { clock, start, push, stop, follow } = host(LENGTHS, { maxWaitingSeconds: 1 });
    const id = await start();
    await push(id, 0, TWO);
    for (let turn = 0; turn < 4; turn++) {
      await clock.advance(30_000);
      await expect(push(id, 1, TWO)).rejects.toMatchObject({ code: "RATE_LIMITED" });
    }
    const events = all(follow({ id }));
    await until(() => readdirSync(tempFolder).length === 0 && clock.pending === 1);
    await stop(id);
    expect((await events).at(-1)).toMatchObject({ type: "end", reason: "stopped" });
  });

  it("ends a sound that nobody follows, so its place is free again", async () => {
    const { clock, start } = host(LENGTHS, { maxSounds: 1 });
    await start();
    await expect(start()).rejects.toMatchObject({ code: "RATE_LIMITED" });
    await clock.advance(60_000);
    expect(await start()).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("has a limit of the open sounds, of the waiting sentences and of one chunk", async () => {
    const { start, push, stop } = host(LENGTHS, { maxSounds: 2, maxWaitingSeconds: 2 });
    const [id] = [await start(), await start()];
    await expect(start()).rejects.toMatchObject({ code: "RATE_LIMITED" });
    // No follow reads this sound, so its sentences wait
    await push(id, 0, TWO);
    await expect(push(id, 1, TWO)).rejects.toMatchObject({ code: "RATE_LIMITED" });
    await expect(push(id, 1, new Int16Array(5 * 16_000 + 2))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await stop(id);
    expect(await stop(id)).toBe(false);
    await expect(push("00000000-0000-0000-0000-000000000000", 0, TWO)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("gives the place of a stopped sound to a new one, also when nobody follows its last sentence", async () => {
    const { start, push, stop } = host(LENGTHS, { maxSounds: 2 });
    for (let index = 0; index < 5; index++) {
      const id = await start();
      await push(id, 0, TWO);
      await stop(id);
    }
    await expect(start()).resolves.toMatch(/^[0-9a-f-]{36}$/);
  });

  it("keeps the place of a stopped sound while a follow reads its last sentence", async () => {
    const { clock, start, push, stop, follow } = host(LENGTHS, { maxSounds: 1 });
    const id = await start();
    const events = all(follow({ id }));
    await until(() => clock.pending === 1);
    await push(id, 0, TWO);
    await stop(id);
    await expect(start()).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect((await events).map(({ type }) => type)).toEqual(["speech", "speech", "text", "text", "end"]);
    await expect(start()).resolves.toMatch(/^[0-9a-f-]{36}$/);
  });

  it("keeps a limited number of ended sounds", async () => {
    const { start, stop, follow } = host(LENGTHS, { maxSounds: 2 });
    const ids: string[] = [];
    for (let index = 0; index < 4; index++) {
      const id = await start();
      ids.push(id);
      await stop(id);
    }
    await expect(all(follow({ id: ids[0]! }))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(short(await all(follow({ id: ids[3]! })))).toEqual([[1, "end"]]);
    expect(existsSync(tempFolder)).toBe(true);
  });
});
