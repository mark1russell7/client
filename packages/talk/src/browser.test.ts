/** A talk by voice with a made-up page: no browser, no microphone and no network. The calls can fail, as on a phone. */

import { fakeClock } from "@mark1russell7/algebra/clock";
import { encodeBase64 } from "@mark1russell7/text/base64";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { describe, expect, it } from "vitest";
import { MICROPHONE_PROCESSOR, RETRY_WAITS, SOUND_RATE, startVoiceTalk, type AudioContextLike, type ClientLike, type PlayerLike, type VoiceTalkOptions, type VoiceTurn } from "./browser.js";
import { TALK_ENDS, TALK_INTERRUPTIONS, TALK_OPERATION, TALK_OUTCOME, TALK_RETRIES, TALK_WAIT } from "./telemetry.js";

const settle = async (): Promise<void> => {
  for (let at = 0; at < 4; at += 1) await new Promise((resolve) => setImmediate(resolve));
};

/** The page, its audio and its host. */
function pageOf(options: { readonly answer?: (text: string) => { say: string[]; done: boolean }; readonly missed?: string[] | undefined; readonly cuts?: boolean; readonly failPushes?: number; readonly failSay?: boolean } = {}) {
  const clock = fakeClock();
  const events: { readonly seq: number; readonly type: string; readonly text?: string }[] = [];
  const calls: { readonly name: string; readonly input: Record<string, unknown> }[] = [];
  const played: string[] = [];
  const turns: VoiceTurn[] = [];
  const states: string[] = [];
  const wired: string[] = [];
  let failPushes = options.failPushes ?? 0;
  let playing: PlayerLike | undefined;
  const client: ClientLike = {
    async call({ service, operation }, input) {
      const name = `${service}.${operation}`;
      calls.push({ name, input: input as Record<string, unknown> });
      if (name === "talk.start") return { state: 0, say: ["Hello"], done: false, view: "empty", ...(options.missed !== undefined && { missed: options.missed }) };
      if (name === "talk.turn") {
        const { state, text } = input as { state: number; text: string };
        return { state: state + 1, ...(options.answer?.(text) ?? { say: [`You said ${text}`], done: false }) };
      }
      if (name === "speech.live.start") return { id: "live-1" };
      if (name === "speech.live.push") {
        if (failPushes > 0) {
          failPushes -= 1;
          throw new Error("the network is down");
        }
        return { next: (input as { chunk: number }).chunk + 1 };
      }
      throw new Error("the host has no such sound");
    },
    async *stream({ operation }, input, { signal } = {}) {
      calls.push({ name: operation, input: input as Record<string, unknown> });
      if (operation === "say") {
        if (options.failSay === true) throw new Error("the host has no voice");
        yield { audio: encodeBase64(new TextEncoder().encode((input as { text: string }).text)) };
        return;
      }
      let { after } = input as { after: number };
      while (signal?.aborted !== true) {
        const event = events.find((each) => each.seq > after);
        if (event === undefined) await new Promise((resolve) => setImmediate(resolve));
        else {
          after = event.seq;
          yield event;
          // A cut connection: the stream ends with no error after each event
          if (options.cuts === true) return;
        }
      }
    },
  };
  const audio: AudioContextLike = {
    sampleRate: SOUND_RATE,
    destination: "speakers",
    audioWorklet: { addModule: async (url) => void wired.push(url) },
    decodeAudioData: async (data) => new TextDecoder().decode(data),
    createBufferSource: () => {
      const player: PlayerLike = {
        buffer: undefined,
        onended: null,
        connect: (target) => wired.push(`player to ${String(target)}`),
        disconnect: () => undefined,
        start: () => {
          played.push(String(player.buffer));
          playing = player;
        },
        stop: () => (player.onended as () => void)(),
      } as PlayerLike;
      return player;
    },
  };
  const microphone = { port: { onmessage: null as ((event: { readonly data: Float32Array }) => void) | null }, connect: (target: unknown) => wired.push(`microphone to ${String(target)}`), disconnect: () => wired.push("microphone off") };
  const source = { connect: () => wired.push("source on"), disconnect: () => wired.push("source off") };
  const settings: VoiceTalkOptions = { client, talk: "pizza", audio, source, microphone: (name) => (wired.push(name), microphone), workletUrl: "/worklet.js", listen: { language: "en" }, voice: { voice: "test" }, clock, onTurn: (turn) => turns.push(turn), onState: (state) => states.push(state) };
  return {
    calls, played, turns, states, wired, clock, settings, microphone,
    named: (name: string) => calls.filter((call) => call.name === name).map((call) => call.input),
    async hear(type: string, text?: string) {
      events.push({ seq: events.length + 1, type, ...(text !== undefined && { text }) });
      await settle();
    },
    async sound(samples: number) {
      microphone.port.onmessage?.({ data: new Float32Array(samples).fill(1) });
      await settle();
    },
    async played1() {
      (playing?.onended as (() => void) | undefined)?.();
      await settle();
    },
  };
}

describe("startVoiceTalk", () => {
  it("plays the greeting, sends the sound in sequence, and answers a text", async () => {
    const page = pageOf();
    const talk = await startVoiceTalk(page.settings);
    await settle();
    expect(page.wired.slice(0, 4)).toEqual(["/worklet.js", MICROPHONE_PROCESSOR, "source on", "microphone to speakers"]);
    expect(page.played).toEqual(["Hello"]);
    await page.played1();
    await page.sound(1600);
    await page.sound(1600);
    expect(page.named("speech.live.push").map((input) => [input["id"], input["chunk"], String(input["audio"]).length])).toEqual([["live-1", 0, 4268], ["live-1", 1, 4268]]);
    await page.hear("speech");
    await page.hear("text", "a cola");
    expect(page.played).toEqual(["Hello", "You said a cola"]);
    expect(page.named("say")[1]).toEqual({ voice: "test", text: "You said a cola" });
    expect(page.turns).toEqual([{ say: ["Hello"], done: false, view: "empty" }, { heard: "a cola", say: ["You said a cola"], done: false }]);
    await talk.stop();
    await expect(talk.ended).resolves.toBeUndefined();
    expect(page.named("speech.live.stop")).toEqual([{ id: "live-1" }]);
    expect(page.wired.slice(-2)).toEqual(["source off", "microphone off"]);
  });

  it("stops the sound when the person speaks", async () => {
    const page = pageOf();
    const talk = await startVoiceTalk(page.settings);
    await settle();
    await page.hear("speech");
    expect(page.states.at(-1)).toBe("hearing");
    await page.hear("text", "stop");
    expect(page.played).toEqual(["Hello", "You said stop"]);
    await talk.stop();
  });

  it("sends a failed chunk again with the same number, and the sound of the wait in one chunk", async () => {
    const page = pageOf({ failPushes: 2 });
    const talk = await startVoiceTalk(page.settings);
    await page.sound(1600);
    for (let at = 0; at < 3; at += 1) await page.sound(1600);
    await page.clock.advance(RETRY_WAITS[0]!);
    await settle();
    await page.clock.advance(RETRY_WAITS[1]!);
    await settle();
    const pushes = page.named("speech.live.push");
    expect(pushes.map((input) => input["chunk"])).toEqual([0, 0, 0, 1]);
    expect(new Set(pushes.slice(0, 3).map((input) => input["audio"])).size).toBe(1);
    expect(Buffer.from(String(pushes[3]!["audio"]), "base64")).toHaveLength(3 * 1600 * 2);
    await talk.stop();
  });

  it("ends with the error when a call fails again and again", async () => {
    const page = pageOf({ failPushes: 99 });
    const talk = await startVoiceTalk(page.settings);
    const ended = expect(talk.ended).rejects.toThrow("the network is down");
    await page.sound(1600);
    for (const wait of RETRY_WAITS) {
      await page.clock.advance(wait);
      await settle();
    }
    await ended;
    expect(page.named("speech.live.push")).toHaveLength(RETRY_WAITS.length + 1);
    expect(page.wired.at(-1)).toBe("microphone off");
  });

  it("gives no error when the page stops a talk in the middle of a call", async () => {
    const page = pageOf({ failPushes: 99 });
    const talk = await startVoiceTalk(page.settings);
    await page.sound(1600);
    await talk.stop();
    await expect(talk.ended).resolves.toBeUndefined();
  });

  it("follows the events again after a cut, with no text two times", async () => {
    const page = pageOf({ cuts: true });
    const talk = await startVoiceTalk(page.settings);
    await settle();
    await page.played1();
    for (const text of ["one", "two"]) {
      await page.hear("text", text);
      await page.played1();
      await page.clock.advance(RETRY_WAITS[0]!);
      await settle();
    }
    expect(page.turns.map((turn) => turn.heard)).toEqual([undefined, "one", "two"]);
    expect(page.named("live.follow").map((input) => input["after"])).toEqual([0, 1, 2]);
    await talk.stop();
  });

  it("closes the microphone after the last sentence of a complete talk", async () => {
    const page = pageOf({ answer: () => ({ say: ["Thank you"], done: true }) });
    const talk = await startVoiceTalk(page.settings);
    await settle();
    await page.played1();
    await page.hear("text", "yes");
    expect(page.wired).not.toContain("microphone off");
    await page.played1();
    await expect(talk.ended).resolves.toBeUndefined();
    expect(page.wired.at(-1)).toBe("microphone off");
  });

  it("ends with the error of the voice", async () => {
    const page = pageOf({ failSay: true });
    const talk = await startVoiceTalk(page.settings);
    const ended = expect(talk.ended).rejects.toThrow("no voice");
    await settle();
    await page.hear("end");
    await ended;
  });

  it("measures the wait for the voice, and counts each interruption, retry and end", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const page = pageOf({ failPushes: 1 });
      const talk = await startVoiceTalk(page.settings);
      await settle();
      await page.hear("speech");
      await page.hear("text", "zq-private");
      await page.sound(1600);
      await page.clock.advance(RETRY_WAITS[0]!);
      await settle();
      await talk.stop();
      const failed = pageOf({ failSay: true });
      const broken = await startVoiceTalk(failed.settings);
      const ended = expect(broken.ended).rejects.toThrow("no voice");
      await settle();
      await failed.hear("end");
      await ended;
      const points = await capture.metricPoints();
      const own = (name: string) => points.filter((point) => point.name === name).map(({ attributes }) => attributes);
      expect(own(TALK_WAIT)).toEqual([{}]);
      expect(own(TALK_INTERRUPTIONS)).toEqual([{}]);
      expect(own(TALK_RETRIES)).toEqual([{ [TALK_OPERATION]: "speech.live.push" }]);
      expect(own(TALK_ENDS)).toEqual(expect.arrayContaining([{ [TALK_OUTCOME]: "stopped" }, { [TALK_OUTCOME]: "failed", "error.type": "Error" }]));
      expect(JSON.stringify(points)).not.toContain("zq-private");
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("tells the talk how many sentences the person did not hear", async () => {
    const page = pageOf({ answer: () => ({ say: ["one", "two", "three"], done: false }) });
    const talk = await startVoiceTalk(page.settings);
    await settle();
    await page.played1();
    await page.hear("text", "a");
    await page.played1();
    await page.hear("speech");
    await page.hear("text", "b");
    expect(page.named("talk.turn").map((input) => input["unheard"])).toEqual([0, 2]);
    await talk.stop();
  });

  it("stays silent after a failed sound when the talk has no sentence for it, and measures no wait for silence", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      for (const missed of [undefined, ["Again, please"]]) {
        const page = pageOf({ missed, answer: () => ({ say: [], done: false }) });
        const talk = await startVoiceTalk(page.settings);
        await settle();
        await page.played1();
        await page.hear("text", "a");
        await page.clock.advance(180_000);
        await page.hear("speech");
        await page.hear("failed");
        expect(page.played).toEqual(["Hello", ...(missed ?? [])]);
        await talk.stop();
      }
      const names = (await capture.metricPoints()).map((point) => point.name);
      expect(names).toContain(TALK_ENDS);
      expect(names).not.toContain(TALK_WAIT);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("needs the rate of the speech procedures", async () => {
    const page = pageOf();
    await expect(startVoiceTalk({ ...page.settings, audio: { ...page.settings.audio, sampleRate: 48_000 } })).rejects.toThrow(RangeError);
  });
});
