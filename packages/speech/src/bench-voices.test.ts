/** The comparison of the voices runs with the made-up engines, so a change of `speech.say` cannot break it in silence. */

import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { fakePiper } from "../test/fake-piper.js";
import { fakeSherpa } from "../test/fake-sherpa.js";

it.skipIf(process.platform === "win32")("writes one row for each engine, and keeps the sounds of the first round", { timeout: 60_000 }, () => {
  const temp = mkdtempSync(join(tmpdir(), "speech-voices-"));
  try {
    for (const name of ["piper", "kokoro", "kitten"]) mkdirSync(join(temp, name));
    const piper = fakePiper(join(temp, "piper"), { version: "python" });
    const kokoro = fakeSherpa(join(temp, "kokoro"), { model: "kokoro" });
    const kitten = fakeSherpa(join(temp, "kitten"), { model: "kitten" });
    const out = join(temp, "out");
    const voiceOf = (folder: string): string => join(folder, "test-voice", "model.int8.onnx");
    const report = execFileSync(process.execPath, [
      fileURLToPath(new URL("../bench/voices.ts", import.meta.url)),
      "--out", out, "--rounds", "1",
      "--engine", `piper=${piper.executable}=${join(piper.voiceFolders[0]!, "en_US-test-low.onnx")}`,
      "--engine", `kokoro=${kokoro.executable}=${voiceOf(kokoro.voiceFolders[0]!)}`,
      "--engine", `kitten=${kitten.executable}=${voiceOf(kitten.voiceFolders[0]!)}`,
    ], { encoding: "utf8" });
    expect(report.split("\n").filter((line) => /^\| (piper|kokoro|kitten) \| \d+ MB \| \d+\.\d\d s \| \d+\.\d\d \|$/.test(line))).toHaveLength(3);
    const record = JSON.parse(readFileSync(join(out, "voices.json"), "utf8")) as { format: string; runs: { sound: number }[] };
    expect(record.format).toBe("speech-voices-run/1");
    expect(record.runs).toHaveLength(6);
    expect(record.runs.every((run) => run.sound > 0)).toBe(true);
    expect(readdirSync(out).filter((name) => name.endsWith(".wav"))).toHaveLength(3 * (2 + 6));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
