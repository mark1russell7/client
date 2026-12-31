/** The procedures with the fake shell of `@procedures/shell/testing`: no program starts. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { createFfmpegModule } from "./module.js";

const module = createFfmpegModule({ ffmpeg: "/usr/bin/ffmpeg", ffprobe: "/usr/bin/ffprobe" });

async function call(shell: FakeShell, name: string, input: unknown, chosen = module): Promise<unknown> {
  const path: ProcedurePath = ["ffmpeg", name];
  return outputValue(await invokePath(path, input, { registry: createRegistry(shell.module, chosen) }));
}

describe("ffmpeg.convert", () => {
  it("builds the argv of an image sequence with a filter graph", async () => {
    const shell = fakeShell({});
    const output = await call(shell, "convert", {
      inputs: [{ file: "frames/f%04d.png", framerate: 25 }, { file: "palette.png" }],
      filterComplex: "scale=640:-1[x];[x][1:v]paletteuse",
      loop: 0,
      output: "out/hero.gif",
      overwrite: true,
    });
    expect(shell.calls[0]?.command).toBe("/usr/bin/ffmpeg");
    expect(shell.args()).toEqual([
      "-hide_banner", "-nostdin", "-loglevel", "error", "-y",
      "-framerate", "25", "-i", "frames/f%04d.png", "-i", "palette.png",
      "-filter_complex", "scale=640:-1[x];[x][1:v]paletteuse", "-loop", "0", "out/hero.gif",
    ]);
    expect(output).toEqual({ output: "out/hero.gif", messages: "" });
  });

  it("builds the argv of the other options, and keeps an output file by default", async () => {
    const shell = fakeShell({});
    await call(shell, "convert", {
      inputs: [{ file: "C:\\media\\in.mov", format: "mov", startSeconds: 1.5, durationSeconds: 2 }],
      videoFilter: "scale=320:-1",
      maps: ["0:v:0", "0:a?"],
      videoCodec: "libx264",
      audioCodec: "copy",
      frames: 10,
      output: "out.mp4",
    });
    expect(shell.args().join(" ")).toBe("-hide_banner -nostdin -loglevel error -n -f mov -ss 1.5 -t 2 -i C:\\media\\in.mov -vf scale=320:-1 -map 0:v:0 -map 0:a? -c:v libx264 -c:a copy -frames:v 10 out.mp4");
  });

  it("refuses a file that is an option or a URL, and a program of the input", async () => {
    const shell = fakeShell();
    for (const file of ["-f", "http://example.test/a.mp4", "pipe:1", "concat:a|b", ""]) {
      await expect(call(shell, "convert", { inputs: [{ file }], output: "out.gif" })).rejects.toThrow();
      await expect(call(shell, "convert", { inputs: [{ file: "a.png" }], output: file })).rejects.toThrow();
      await expect(call(shell, "probe", { file })).rejects.toThrow();
    }
    await expect(call(shell, "probe", { file: "a.png", executable: "/tmp/x" })).rejects.toThrow("from the host");
    expect(shell.calls).toEqual([]);
  });

  it("gives an error with the standard error of ffmpeg", async () => {
    await expect(call(fakeShell({ exitCode: 1, stderr: "a.png: No such file or directory" }), "convert", { inputs: [{ file: "a.png" }], output: "b.gif" })).rejects.toThrow("No such file");
    // ffmpeg ends cleanly after SIGTERM, and its output file is then a part of the film
    await expect(call(fakeShell({ exitCode: 0, aborted: true, signal: "SIGTERM" }), "convert", { inputs: [{ file: "a.png" }], output: "b.gif" })).rejects.toThrow("ffmpeg failed (an abort stopped it)");
  });
});

describe("ffmpeg.probe and ffmpeg.version", () => {
  it("gives the streams as data", async () => {
    const shell = fakeShell({ stdout: readFileSync(new URL("../test/fixtures/probe-gif.json", import.meta.url), "utf8") });
    expect(await call(shell, "probe", { file: "hero.gif", countFrames: true })).toMatchObject({ streams: [{ readFrames: 120 }] });
    expect(shell.calls[0]?.command).toBe("/usr/bin/ffprobe");
    expect(shell.args().join(" ")).toBe("-v error -count_frames -print_format json -show_format -show_streams -i hero.gif");
  });

  it("gives the version, and found false with no run for a host with no ffmpeg", async () => {
    expect(await call(fakeShell({ stdout: "ffmpeg version 6.1.1 Copyright\n" }), "version", {})).toEqual({ found: true, version: "6.1.1" });
    const shell = fakeShell();
    const none = createFfmpegModule({ env: {}, platform: "linux", exists: () => false });
    expect(await call(shell, "version", {}, none)).toEqual({ found: false });
    expect(shell.calls).toEqual([]);
  });
});
