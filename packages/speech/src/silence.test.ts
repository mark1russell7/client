/**
 * The rule for a recording with no sound, on real WAV files. No engine runs: the fake engine writes
 * a made-up JSON with words that nobody said, as the engine did for one second of silence. The
 * probabilities in that JSON are made up too, and no check reads them.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createRegistry, LocalTransport } from "@procedures/client";
import { fakeShell } from "@procedures/shell/testing";
import { NOISE, SILENT, wavOf } from "../test/recordings.js";
import { createSpeechModule, type SpeechTranscribeOutput } from "./index.js";
import { isSilentRecording, SILENT_PEAK, wavSamples } from "./silence.js";
import { REMOVAL_REASON, SEGMENTS_REMOVED, SILENCE_CHECK } from "./telemetry.js";

const folder = mkdtempSync(join(tmpdir(), "speech-silence-"));
const model = join(folder, "ggml-base.bin");
writeFileSync(model, "a made-up model");
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const capture = captureTelemetry();
let unregister = (): void => {};
beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
afterAll(async () => {
  unregister();
  context.disable();
  await capture.shutdown();
});

const segment = (from: number, to: number, text: string): unknown => ({ offsets: { from, to }, text, tokens: [{ text, p: 0.5 }] });
const INVENTED = JSON.stringify({ result: { language: "en" }, transcription: [segment(0, 600, " Thank you."), segment(600, 1000, " Bye.")] });
const SPOKEN = readFileSync(new URL("../test/fixtures/whisper-full.json", import.meta.url), "utf8");

let files = 0;
function fileOf(bytes: Uint8Array): string {
  const file = join(folder, `recording-${++files}.wav`);
  writeFileSync(file, bytes);
  return file;
}

/** This function transcribes a file with a fake engine that writes `json`. */
async function transcribe(file: string, json: string): Promise<SpeechTranscribeOutput> {
  const shell = fakeShell((input) => {
    writeFileSync(`${input.args[input.args.indexOf("-of") + 1]!}.json`, json);
    return {};
  });
  const registry = createRegistry(shell.module, createSpeechModule({ executable: "/opt/whisper-cli", tempFolder: folder, env: {} }));
  // The client makes the span of the call, as in a host
  const client = new Client({ transport: new LocalTransport({ registry }) });
  return (await client.call({ service: "speech", operation: "transcribe" }, { file, modelFile: model, speaker: "Ana" })) as SpeechTranscribeOutput;
}

describe("a recording with no sound", () => {
  it.each(SILENT)("gives no text and tells it: $name", async ({ samples }) => {
    expect(await transcribe(fileOf(wavOf(samples)), INVENTED)).toEqual({ engine: "whisper.cpp", model: "ggml-base.bin", language: "en", text: "", segments: [], noSpeech: true });
  });

  it("tells that no speech was found when the engine itself writes no segment", async () => {
    const file = fileOf(wavOf(NOISE[0]!.samples));
    expect(await transcribe(file, JSON.stringify({ transcription: [] }))).toMatchObject({ text: "", segments: [], noSpeech: true });
  });
});

describe("the telemetry of a removal", () => {
  const removal = { [REMOVAL_REASON]: "silence" };

  it("counts the segments, and puts the count on the span of the call and on one log record of its trace", async () => {
    const file = fileOf(wavOf(SILENT[0]!.samples));
    await capture.reset();
    await transcribe(file, INVENTED);
    expect((await capture.metricPoints()).filter((point) => point.name === SEGMENTS_REMOVED)).toMatchObject([{ type: "sum", value: 2, attributes: removal }]);
    const marked = (await capture.spans()).filter((span) => span.attributes[SEGMENTS_REMOVED] !== undefined);
    expect(marked.map((span) => span.attributes)).toMatchObject([{ [SEGMENTS_REMOVED]: 2, ...removal }]);
    const records = (await capture.logRecords()).filter((record) => record.eventName === SEGMENTS_REMOVED);
    expect(records).toHaveLength(1);
    expect(records[0]!.attributes).toEqual({ [SEGMENTS_REMOVED]: 2, ...removal });
    expect(records[0]!.spanContext).toMatchObject({ traceId: marked[0]!.spanContext().traceId, spanId: marked[0]!.spanContext().spanId });
    // No text of the engine, no speaker and no path
    expect(JSON.stringify([records[0]!.body, records[0]!.attributes, marked[0]!.attributes])).not.toMatch(/Thank|Ana|recording-/);
  });

  it.each([
    ["silent", wavOf(SILENT[0]!.samples)],
    ["sound", wavOf(NOISE[0]!.samples)],
    ["unread", Buffer.from("ID3 made-up audio")],
  ])("puts the answer of the rule on the span of the call: %s", async (answer, bytes) => {
    const file = fileOf(bytes);
    await capture.reset();
    await transcribe(file, INVENTED);
    expect((await capture.spans()).map((span) => span.attributes[SILENCE_CHECK]).filter((value) => value !== undefined)).toEqual([answer]);
  });

  it("counts nothing for a recording with sound", async () => {
    const file = fileOf(wavOf(NOISE[0]!.samples));
    await capture.reset();
    await transcribe(file, INVENTED);
    expect((await capture.metricPoints()).filter((point) => point.name === SEGMENTS_REMOVED)).toEqual([]);
  });
});

describe("a recording with sound", () => {
  // The rule reads the level only. A rule for noise needs the output of the engine for noise and for speech.
  it.each(NOISE)("keeps the text of the engine, also for noise: $name", async ({ samples }) => {
    const output = await transcribe(fileOf(wavOf(samples)), INVENTED);
    expect(output.text).toBe("Ana: Thank you. Bye.");
    expect(output).not.toHaveProperty("noSpeech");
  });

  it("keeps each word and each value of a transcript", async () => {
    const quiet = new Int16Array(16_000);
    quiet[15_999] = SILENT_PEAK + 1;
    const unread = await transcribe(join(folder, "no-such-file.wav"), SPOKEN);
    expect(unread.segments).toHaveLength(2);
    expect(await transcribe(fileOf(wavOf(quiet)), SPOKEN)).toEqual(unread);
  });

  it("is never silent when one sample is above the limit, at each place and with each sign", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 80_000 }), fc.nat(), fc.integer({ min: SILENT_PEAK + 1, max: 32_767 }), fc.boolean(), async (length, place, size, negative) => {
        const samples = new Int16Array(length);
        const file = fileOf(wavOf(samples));
        expect(await isSilentRecording(file)).toBe(true);
        samples[place % length] = negative ? -size : size;
        writeFileSync(file, wavOf(samples));
        expect(await isSilentRecording(file)).toBe(false);
        rmSync(file);
      }),
      { seed: seedOf("speech: one loud sample"), numRuns: 60 },
    );
  });
});

describe("a file that the rule cannot read", () => {
  const good = wavOf(new Int16Array(100));
  const changed = (at: number, bytes: readonly number[]): Buffer => {
    const copy = Buffer.from(good);
    copy.set(bytes, at);
    return copy;
  };

  it.each([
    ["no WAV file", Buffer.from("ID3 made-up audio")],
    ["an empty file", Buffer.alloc(0)],
    ["a header with the length 0, as a stopped recorder leaves it", changed(40, [0, 0, 0, 0])],
    ["float samples", changed(20, [3, 0])],
    ["8-bit samples", changed(34, [8, 0])],
    ["a header that is cut", good.subarray(0, 30)],
    ["a file that ends before its samples", good.subarray(0, 36)],
    ["a format chunk that is too short", changed(16, [4, 0, 0, 0])],
  ])("gives no answer, so the text stays: %s", async (_name, bytes) => {
    const file = fileOf(bytes);
    expect(await isSilentRecording(file)).toBeUndefined();
    expect((await transcribe(file, INVENTED)).segments).toHaveLength(2);
  });

  it("reads the samples that a cut file has", async () => {
    expect(await isSilentRecording(fileOf(good.subarray(0, 101)))).toBe(true);
  });

  it("gives no answer for a folder", async () => {
    expect(await isSilentRecording(folder)).toBeUndefined();
  });

  it("reads past other chunks, and to the end of a stream with no length", () => {
    const list = Buffer.from([0x4c, 0x49, 0x53, 0x54, 3, 0, 0, 0, 1, 2, 3, 0]);
    const chunked = Buffer.concat([good.subarray(0, 36), list, good.subarray(36)]);
    expect(wavSamples(chunked)).toEqual({ start: 56, end: 256 });
    expect(wavSamples(changed(40, [255, 255, 255, 255]))).toEqual({ start: 44, end: Infinity });
  });

  it("reads the real format of an extensible header", () => {
    const format = Buffer.alloc(48);
    good.copy(format, 0, 12, 36);
    format.writeUInt32LE(40, 4);
    format.writeUInt16LE(0xfffe, 8);
    format.writeUInt16LE(1, 32);
    expect(wavSamples(Buffer.concat([good.subarray(0, 12), format, good.subarray(36)]))).toEqual({ start: 68, end: 268 });
    format.writeUInt16LE(3, 32);
    expect(wavSamples(Buffer.concat([good.subarray(0, 12), format, good.subarray(36)]))).toBeUndefined();
  });
});
