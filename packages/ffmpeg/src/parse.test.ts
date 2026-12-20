/** The parsers of `ffprobe` and of the version line, with fixtures in the format of FFmpeg 6. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FfmpegOutputError, parseProbe, parseVersionLine, rateOf } from "./parse.js";

const fixture = (name: string): string => readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url), "utf8");

describe("parseProbe", () => {
  it("reads the numbers that ffprobe writes as text, and leaves out N/A", () => {
    expect(parseProbe(fixture("probe-gif.json"))).toEqual({
      format: { formatName: "gif", durationSeconds: 4.8, sizeBytes: 183_245, bitRate: 305_408 },
      streams: [{ index: 0, type: "video", codec: "gif", width: 640, height: 360, frameRate: 25, readFrames: 120, durationSeconds: 4.8 }],
    });
  });

  it("reads a video and an audio stream", () => {
    const { streams } = parseProbe(fixture("probe-mp4.json"));
    expect(streams[0]).toMatchObject({ type: "video", frames: 300, frameRate: 30_000 / 1_001 });
    expect(streams[1]).toEqual({ index: 1, type: "audio", codec: "aac", sampleRate: 48_000, channels: 2 });
  });

  it("refuses another output", () => {
    for (const text of ["", "text", "{}", '{"format":{"format_name":"gif"},"streams":[{}]}']) expect(() => parseProbe(text)).toThrow(FfmpegOutputError);
  });

  it("reads a rate and a version line", () => {
    expect([rateOf("25/1"), rateOf("0/0"), rateOf("1/0"), rateOf(undefined)]).toEqual([25, undefined, undefined, undefined]);
    expect(parseVersionLine("ffmpeg version 6.1.1-3ubuntu5 Copyright (c) 2000-2023 the FFmpeg developers\n")).toBe("6.1.1-3ubuntu5");
    expect(parseVersionLine("no")).toBeUndefined();
  });
});
