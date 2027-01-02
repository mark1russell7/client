/** The voices Kokoro and Kitten with the real shell and a made-up engine (`test/fake-sherpa.ts`). */

import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createRegistry, invokePath } from "@procedures/client";
import { silence } from "../test/fake-piper.js";
import { fakeSherpa, type FakeSherpa } from "../test/fake-sherpa.js";
import { createSpeechModule, findVoiceEngine, type SpeechSayItem } from "./index.js";
import { sherpaArgs } from "./sherpa.js";
import { voiceCandidates } from "./voices.js";

const temp = mkdtempSync(join(tmpdir(), "speech-sherpa-test-"));
afterAll(() => rmSync(temp, { recursive: true, force: true }));

function host(engine: FakeSherpa) {
  const folder = mkdtempSync(join(temp, "host-"));
  const runs = mkdtempSync(join(temp, "runs-"));
  const settings = { ...fakeSherpa(folder, engine), tempFolder: runs };
  const seen = (): string[][] => readFileSync(join(folder, "seen.jsonl"), "utf8").split("\n").filter((line) => line !== "").map((line) => JSON.parse(line) as string[]);
  const say = async (input: object): Promise<SpeechSayItem[]> => {
    const output = await invokePath(["speech", "say"], input, { registry: createRegistry(createSpeechModule({ say: settings })) });
    if (output.kind !== "stream") throw new Error("speech.say gave no stream");
    const items: SpeechSayItem[] = [];
    for await (const item of output.items) items.push(item as SpeechSayItem);
    return items;
  };
  return { folder, runs, seen, say, settings };
}

describe.skipIf(process.platform === "win32")("speech.say with sherpa-onnx", () => {
  it.each(["kokoro", "kitten"] as const)("says each sentence with one run of %s, and removes its files", async (model) => {
    const { say, seen, runs, folder } = host({ model });
    const items = await say({ text: "Hello.\n\n--sid=9 is no flag.", speakerId: 3, speed: 2 });
    expect(items.map(({ index, text, sampleRate, seconds }) => [index, text, sampleRate, seconds])).toEqual([[0, "Hello.", 24_000, 0.1], [1, "--sid=9 is no flag.", 24_000, 0.1]]);
    expect(Buffer.from(items[0]!.audio, "base64")).toEqual(silence(0.1, 24_000));
    const voice = join(folder, "voices", "test-voice");
    const [first, second] = seen();
    expect(first).toEqual([
      `--${model}-model=${voice}/model.int8.onnx`,
      `--${model}-voices=${voice}/voices.bin`,
      `--${model}-tokens=${voice}/tokens.txt`,
      `--${model}-data-dir=${voice}/espeak-ng-data`,
      `--${model}-length-scale=0.5`,
      "--sid=3",
      expect.stringMatching(/^--num-threads=[1-4]$/),
      expect.stringMatching(/^--output-filename=.*0\.wav$/),
      "Hello.",
    ]);
    // A text that looks like a flag stays a text
    expect(second!.at(-1)).toBe(" --sid=9 is no flag.");
    expect(readdirSync(runs)).toEqual([]);
  });

  it("tells which sentence failed, and keeps the text out of the message", async () => {
    const { say, runs } = host({ model: "kokoro", failAt: 1 });
    const error = await say({ text: "One. My secret." }).catch((thrown: unknown) => thrown as Error);
    expect(error).toMatchObject({ message: "sherpa-onnx-offline-tts failed (exit 255) at sentence 2 of 2.", stderr: expect.stringContaining("My secret.") });
    expect(readdirSync(runs)).toEqual([]);
  });

  it("has one time limit for all the sentences", async () => {
    const { say } = host({ model: "kitten", waitMs: 60_000 });
    await expect(say({ text: "One. Two.", timeout: 1500 })).rejects.toThrow(/time limit of 1500 ms stopped it\) at sentence 2 of 2/);
  });
});

describe("the files of a voice of sherpa-onnx", () => {
  const voice = "/v/a/model.onnx";
  const files = (...names: string[]) => ({ engine: "kokoro" as const, platform: "linux" as const, exists: (path: string) => path === "/bin/sherpa-onnx-offline-tts" || names.includes(path), env: { PATH: "/bin", SHERPA_VOICE_DIR: "/v" } });

  it("is found only when the voice is whole", () => {
    expect(findVoiceEngine("a", files(voice, "/v/a/voices.bin", "/v/a/tokens.txt", "/v/a/lexicon-us-en.txt"))).toEqual({ program: "/bin/sherpa-onnx-offline-tts", voice });
    expect(findVoiceEngine("a", files(voice, "/v/a/voices.bin", "/v/a/tokens.txt"))).toBeUndefined();
    expect(findVoiceEngine("a", files(voice, "/v/a/tokens.txt", "/v/a/espeak-ng-data"))).toBeUndefined();
  });

  it("does not come from the folder of Piper, and a missing voice names its own files", () => {
    const options = { ...files(), env: { PATH: "/bin", PIPER_VOICE_DIR: "/p" }, voiceFolders: ["/w"] };
    expect(voiceCandidates({ name: "a" }, options)).toEqual(["/w/a/model.onnx", "/w/a/model.int8.onnx", "/w/a/model.fp16.onnx", "/w/a/model.fp32.onnx"]);
  });

  it("gives the lexicon for version 2 of the program, and no folder that is not there", () => {
    const run = { model: "kokoro" as const, voice, output: "/o.wav", text: "Hi.", threads: 2 };
    expect(sherpaArgs(run, (path) => path === "/v/a/lexicon.txt")).toEqual(["--kokoro-model=/v/a/model.onnx", "--kokoro-voices=/v/a/voices.bin", "--kokoro-tokens=/v/a/tokens.txt", "--kokoro-lexicon=/v/a/lexicon.txt", "--num-threads=2", "--output-filename=/o.wav", "Hi."]);
  });
});
