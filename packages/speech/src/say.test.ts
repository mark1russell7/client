/**
 * The procedure speech.say with the real shell and a made-up engine (`test/fake-piper.ts`): no real Piper and no voice is
 * necessary.
 */

import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createRegistry, invokePath } from "@procedures/client";
import { fakePiper, silence, type FakePiper } from "../test/fake-piper.js";
import { createSpeechModule, type SpeechSayItem, type VoiceHostOptions } from "./index.js";
import { piperArgs } from "./say.js";
import { sentencesOf } from "./spoken.js";
import { findVoiceEngine, requireVoiceEngine, voiceCandidates } from "./voices.js";
import { readWav } from "./wav.js";

const temp = mkdtempSync(join(tmpdir(), "speech-say-test-"));
afterAll(() => rmSync(temp, { recursive: true, force: true }));

/** A host with a made-up engine, in a folder of its own. */
function host(engine: FakePiper) {
  const folder = mkdtempSync(join(temp, "host-"));
  const runs = mkdtempSync(join(temp, "runs-"));
  const settings: VoiceHostOptions = { ...fakePiper(folder, engine), tempFolder: runs };
  return { settings, runs, seen: () => JSON.parse(readFileSync(join(folder, "seen.json"), "utf8")) as { args: string[]; input: string; pid: number; utf8: string } };
}

/** This function calls speech.say through a registry and gives its stream. */
async function say(settings: VoiceHostOptions, input: unknown): Promise<AsyncIterable<SpeechSayItem>> {
  const output = await invokePath(["speech", "say"], input, { registry: createRegistry(createSpeechModule({ say: settings })) });
  if (output.kind !== "stream") throw new Error("speech.say gave no stream");
  return output.items as AsyncIterable<SpeechSayItem>;
}

async function all(items: AsyncIterable<SpeechSayItem>): Promise<SpeechSayItem[]> {
  const list: SpeechSayItem[] = [];
  for await (const item of items) list.push(item);
  return list;
}

/** True when a process with this id is there. */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

describe.skipIf(process.platform === "win32")("speech.say", () => {
  it.each(["python", "cpp"] as const)("gives one whole WAV file for each sentence, from the %s version", async (version) => {
    const { settings, runs, seen } = host({ version });
    const items = await all(await say(settings, { text: "Hello, Ana.\nHow are you?\n\n- - -\n\nThe café is open", speakerId: 2, speed: 2 }));
    expect(items.map(({ index, text }) => [index, text])).toEqual([[0, "Hello, Ana."], [1, "How are you?"], [2, "The café is open"]]);
    for (const item of items) {
      expect(item).toMatchObject({ sampleRate: 22_050, seconds: 0.1 });
      expect(Buffer.from(item.audio, "base64")).toEqual(silence(0.1));
    }
    const { args, input, utf8 } = seen();
    expect(input).toBe("Hello, Ana.\nHow are you?\nThe café is open\n");
    expect(utf8).toBe("1");
    // The text is not in the arguments, so it is not in the list of processes
    expect(args).toEqual(["--model", expect.stringMatching(/en_US-test-low\.onnx$/), "--output_dir", expect.any(String), "--speaker", "2", "--length_scale", "0.5"]);
    expect(readdirSync(runs)).toEqual([]);
  });

  it("gives the first sound before the end of the engine, and a reader that stops ends the engine", async () => {
    const { settings, runs, seen } = host({ version: "python", waitMs: 60_000 });
    for await (const item of await say(settings, { text: "One. Two." })) {
      expect(item.text).toBe("One.");
      expect(alive(seen().pid)).toBe(true);
      break;
    }
    await expect.poll(() => alive(seen().pid), { timeout: 10_000 }).toBe(false);
    expect(readdirSync(runs)).toEqual([]);
  });

  it("stops the engine at the time limit", async () => {
    const { settings, runs } = host({ version: "python", waitMs: 60_000 });
    await expect(all(await say(settings, { text: "One. Two.", timeout: 1500 }))).rejects.toThrow(/time limit of 1500 ms/);
    expect(readdirSync(runs)).toEqual([]);
  });

  it("gives the error of an engine that fails after the first sentence", async () => {
    const { settings, runs } = host({ version: "python", failAt: 1 });
    const items: SpeechSayItem[] = [];
    const read = async (): Promise<void> => {
      for await (const item of await say(settings, { text: "One. Two." })) items.push(item);
    };
    await expect(read()).rejects.toThrow(/piper failed \(exit 1\): .*RuntimeError: no phonemes/s);
    expect(items).toHaveLength(1);
    expect(readdirSync(runs)).toEqual([]);
  });

  it("tells how many sounds came, when the engine ends before the last sentence with no error", async () => {
    const { settings, runs } = host({ version: "python", endAt: 1 });
    await expect(all(await say(settings, { text: "One. Two. Three." }))).rejects.toThrow(/piper failed \(it made 1 of 3 sounds\)/);
    expect(readdirSync(runs)).toEqual([]);
  });

  it("gives only the last 20 lines of the engine in its error", async () => {
    const { settings } = host({ version: "python", warnings: 30, failAt: 0 });
    const error = await all(await say(settings, { text: "One." })).catch((thrown: unknown) => thrown as Error);
    expect(String(error)).toMatch(/WARNING:piper:12\n.*WARNING:piper:30\nRuntimeError: no phonemes/s);
    expect(String(error)).not.toMatch(/WARNING:piper:11\n/);
  });

  it("gives an error for a WAV file that stays a part of a file", async () => {
    const { settings, runs } = host({ version: "cpp", partOnly: true });
    await expect(all(await say(settings, { text: "One." }))).rejects.toThrow("piper wrote a WAV file that is not whole.");
    expect(readdirSync(runs)).toEqual([]);
  });

  it("refuses a text with no word, two voices in one call, and a voice name with a path", async () => {
    const { settings } = host({ version: "python" });
    await expect(say(settings, { text: "..." })).rejects.toThrow(/a letter or a digit/);
    await expect(say(settings, { text: "a", voice: "b", voiceFile: "c" })).rejects.toThrow(/not the two/);
    await expect(say(settings, { text: "a", voice: "../b" })).rejects.toThrow(/voice name/);
  });

  it("tells that the host has no voice, no voice file or no engine, and starts nothing", async () => {
    const { settings, runs } = host({ version: "python" });
    const read = async (own: VoiceHostOptions, input: object): Promise<unknown> => all(await say({ ...settings, ...own }, { text: "a", ...input }));
    await expect(read({ voice: undefined }, {})).rejects.toThrow(/no voice of its own/);
    await expect(read({}, { voice: "de_DE-no" })).rejects.toThrow(/voice is not on this host/);
    await expect(read({ executable: join(temp, "no-piper") }, {})).rejects.toThrow(/piper is not on this host/);
    expect(readdirSync(runs)).toEqual([]);
  });
});

describe("the sentences", () => {
  it("cuts a sentence of more than 50 words, and keeps each word", () => {
    const words = Array.from({ length: 120 }, (_, at) => `w${at}`);
    const lines = sentencesOf(words.join(" "));
    expect(lines).toHaveLength(3);
    expect(lines.join(" ").split(" ")).toEqual(words);
  });

  it("cuts a long text with no spaces, and one word that is too long, and keeps each character", () => {
    for (const text of ["今日は天気がいいので、".repeat(200), "a".repeat(1000)]) {
      const lines = sentencesOf(text);
      expect(lines.length).toBeGreaterThan(2);
      expect(Math.max(...lines.map((line) => line.length))).toBeLessThanOrEqual(400);
      expect(lines.join("")).toBe(text);
    }
  });

  it("puts each sentence on one line, and gives the engine no phonemes of a text", () => {
    expect(sentencesOf("One\r\ntwo\u0000three. [[[Hi]]]")).toEqual(["One two three.", "[ [ [Hi]]]"]);
  });

  it("gives no flag that only one version of the engine has", () => {
    expect(piperArgs({ voice: "/v.onnx", output: "/out" })).toEqual(["--model", "/v.onnx", "--output_dir", "/out"]);
  });
});

describe("the search of the voice engine", () => {
  const files = (...paths: string[]) => ({ platform: "linux" as const, exists: (path: string) => paths.includes(path), env: { PATH: "/bin", PIPER_VOICE_DIR: "/a" }, voiceFolders: ["/b"] });

  it("takes the folder of the variable first, and only a voice with its configuration", () => {
    expect(findVoiceEngine("x", files("/bin/piper", "/a/x.onnx", "/b/x.onnx", "/b/x.onnx.json"))).toEqual({ program: "/bin/piper", voice: "/b/x.onnx" });
    expect(findVoiceEngine("x", files("/bin/piper", "/a/x.onnx", "/a/x.onnx.json", "/b/x.onnx", "/b/x.onnx.json"))?.voice).toBe("/a/x.onnx");
  });

  it("gives undefined with no engine, no voice, or an engine path with no file", () => {
    expect(findVoiceEngine("x", files("/a/x.onnx", "/a/x.onnx.json"))).toBeUndefined();
    expect(findVoiceEngine("x", files("/bin/piper"))).toBeUndefined();
    expect(findVoiceEngine("x", { ...files("/a/x.onnx", "/a/x.onnx.json"), executable: "/no/piper" })).toBeUndefined();
    expect(() => requireVoiceEngine({ file: "/v/y.onnx" }, files("/bin/piper", "/v/y.onnx"))).toThrow(expect.objectContaining({ voice: "/v/y.onnx", searched: ["/v/y.onnx"] }));
  });

  it("finds the engine in the folders of Homebrew on macOS", () => {
    const mac = { ...files("/opt/homebrew/bin/piper", "/a/x.onnx", "/a/x.onnx.json"), platform: "darwin" as const };
    expect(findVoiceEngine("x", mac)).toEqual({ program: "/opt/homebrew/bin/piper", voice: "/a/x.onnx" });
  });

  it("uses the path rules of Windows for the folders of Windows, and leaves out an empty variable", () => {
    expect(voiceCandidates({ name: "x" }, { platform: "win32", env: { PIPER_VOICE_DIR: "" }, voiceFolders: ["C:\\voices"] })).toEqual(["C:\\voices\\x.onnx"]);
  });

  it("passes on an error of the host that is not a missing file", () => {
    const broken = { ...files("/bin/piper"), exists: (path: string) => {
      if (path.endsWith(".onnx")) throw new Error("the disk does not answer");
      return path === "/bin/piper";
    } };
    expect(() => findVoiceEngine("x", broken)).toThrow("the disk does not answer");
  });
});

describe("readWav", () => {
  it("reads the facts after other chunks, and gives nothing for each part of a file", () => {
    const wav = silence(0.01, 16_000);
    const list = Buffer.from([...Buffer.from("LIST"), 3, 0, 0, 0, 1, 2, 3, 0]);
    const other = Buffer.concat([wav.subarray(0, 36), list, wav.subarray(36)]);
    expect(readWav(other)).toEqual({ sampleRate: 16_000, seconds: 0.01 });
    for (let length = 0; length < other.length; length += 1) expect(readWav(other.subarray(0, length))).toBeUndefined();
  });
});
