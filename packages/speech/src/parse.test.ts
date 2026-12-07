import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isSpecialToken, mergeTracks, parseWhisperJson, transcriptText, WhisperOutputError, type Transcript } from "./parse.js";

const FULL = readFileSync(new URL("../test/fixtures/whisper-full.json", import.meta.url), "utf8");

const segment = (text: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  offsets: { from: 1000, to: 2500 },
  text,
  tokens: [{ text: ` ${text}`, p: 0.5 }],
  ...extra,
});
const json = (...items: unknown[]): string => JSON.stringify({ result: { language: "de" }, transcription: items });

describe("parseWhisperJson", () => {
  it("reads the segments, the times in seconds, the language, and the confidence of the word tokens only", () => {
    const transcript = parseWhisperJson(FULL, { speaker: "Mark" });
    expect(transcript.language).toBe("en");
    expect(transcript.segments).toHaveLength(2);
    const [first, second] = transcript.segments;
    expect(first).toMatchObject({ speaker: "Mark", start: 0, end: 2.64, text: "Hello, can you hear me?" });
    // The mean of 0.9, 0.8, 0.7, 1, 0.6 and 0.5: [_BEG_] and [_TT_132] are not words
    expect(first!.confidence).toBeCloseTo(0.75, 10);
    // A byte that is not UTF-8 stays as U+FFFD, and <|endoftext|> is not a word
    expect(second).toMatchObject({ speaker: "Mark", start: 3, end: 5.12, text: "Caf� is open." });
    expect(second!.confidence).toBeCloseTo(2 / 3, 10);
  });

  it("gives the speaker of the JSON without a label, else ?", () => {
    const transcript = parseWhisperJson(json(segment("one", { speaker: "1" }), segment("two"), segment("three", { speaker: "" })));
    expect(transcript.segments.map((item) => item.speaker)).toEqual(["1", "?", "?"]);
  });

  it("keeps a probability in 0 to 1, and gives 0 to a segment with only special tokens", () => {
    const high = parseWhisperJson(json({ offsets: { from: 0, to: 10 }, text: "a", tokens: [{ text: "a", p: 1.2 }] }));
    expect(high.segments[0]!.confidence).toBe(1);
    const special = parseWhisperJson(json({ offsets: { from: 0, to: 10 }, text: "a", tokens: [{ text: "[_BEG_]", p: 0.9 }] }));
    expect(special.segments[0]!.confidence).toBe(0);
  });

  it("gives no language when the JSON has none", () => {
    expect(parseWhisperJson(JSON.stringify({ transcription: [] }))).toEqual({ segments: [] });
  });

  it.each([
    ["text that is not JSON", "{", /not JSON/],
    ["JSON with no transcription", JSON.stringify({ result: {} }), /no transcription/],
    ["a segment with no offsets", json({ text: "a", tokens: [] }), /Segment 0: it has no offsets/],
    ["a segment with text and no tokens (-oj, not -ojf)", json({ offsets: { from: 0, to: 1 }, text: "a" }), /-ojf/],
    ["a token with no text", json({ offsets: { from: 0, to: 1 }, text: "a", tokens: [{ p: 1 }] }), /a token has no text/],
    ["a word token with no probability", json({ offsets: { from: 0, to: 1 }, text: "a", tokens: [{ text: "a" }] }), /no probability p/],
  ])("refuses %s", (_name, text, message) => {
    expect(() => parseWhisperJson(text)).toThrow(WhisperOutputError);
    expect(() => parseWhisperJson(text)).toThrow(message);
  });
});

describe("isSpecialToken", () => {
  it.each(["[_BEG_]", "[_TT_550]", "[_SOT_]", "<|endoftext|>", "<|en|>"])("finds %s", (text) => expect(isSpecialToken(text)).toBe(true));
  it.each([" Hello", "[note]", "[_a]", "<b>", ""])("leaves %s", (text) => expect(isSpecialToken(text)).toBe(false));
});

describe("mergeTracks", () => {
  const seg = (speaker: string, start: number, end: number): Transcript["segments"][number] => ({ speaker, start, end, text: `${speaker}@${start}`, confidence: 1 });

  it("orders the segments of all tracks by start, then end, then the order of the tracks", () => {
    const a: Transcript = { language: "en", segments: [seg("A", 0, 2), seg("A", 5, 6)] };
    const b: Transcript = { language: "en", segments: [seg("B", 1, 3), seg("B", 5, 6), seg("B", 5, 5.5)] };
    const merged = mergeTracks([a, b]);
    expect(merged.language).toBe("en");
    expect(merged.segments.map((item) => `${item.speaker}${item.start}-${item.end}`)).toEqual(["A0-2", "B1-3", "B5-5.5", "A5-6", "B5-6"]);
  });

  it("gives no language for tracks in different languages, and an empty transcript for no tracks", () => {
    expect(mergeTracks([{ language: "en", segments: [] }, { language: "de", segments: [] }])).toEqual({ segments: [] });
    expect(mergeTracks([])).toEqual({ segments: [] });
  });
});

describe("transcriptText", () => {
  it("gives one line for each run of one speaker, and leaves out empty texts", () => {
    const transcript: Transcript = {
      segments: [
        { speaker: "A", start: 0, end: 1, text: "Hi.", confidence: 1 },
        { speaker: "A", start: 1, end: 2, text: "Ready?", confidence: 1 },
        { speaker: "B", start: 2, end: 3, text: "", confidence: 0 },
        { speaker: "B", start: 3, end: 4, text: "Yes.", confidence: 1 },
        { speaker: "A", start: 4, end: 5, text: "Good.", confidence: 1 },
      ],
    };
    expect(transcriptText(transcript)).toBe("A: Hi. Ready?\nB: Yes.\nA: Good.");
    expect(transcriptText({ segments: [] })).toBe("");
  });
});
