/** The comparison of voices: the list, the blind order, and a run with three made-up engines. */

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { silence } from "../test/fake-piper.js";
import { blindOrders, readVoices, SENTENCES, voicePage, type VoiceEntry, type VoiceResult } from "./voice-page.js";

const folder = mkdtempSync(join(tmpdir(), "voice-page-test-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const voice = (name: string, more: Partial<VoiceEntry> = {}): VoiceEntry => ({ name, command: ["say", "{out}"], engineLicense: "MIT", voiceLicense: "CC0-1.0", source: "https://example.org/voice", ...more });

describe("readVoices", () => {
  it("reads the sample list: three engines, each with its licenses", () => {
    const voices = readVoices(readFileSync(new URL("./voices.sample.json", import.meta.url), "utf8"));
    expect(voices.map(({ name }) => name.split(",")[0])).toEqual(["Piper", "Kokoro", "Pocket TTS"]);
  });

  it.each<[string, unknown, string]>([
    ["two voices", [voice("a"), voice("b")], "needs 3 voices"],
    ["a voice with no license", [voice("a"), voice("b"), voice("c", { voiceLicense: "" })], "voice 3: it has no voiceLicense"],
    ["a command with no output", [voice("a"), voice("b"), voice("c", { command: ["say"] })], "voice 3: its command has no {out}"],
    ["a command that is a text", [voice("a"), voice("b"), { ...voice("c"), command: "say {out}" }], "voice 3: its command is no list"],
    ["a source with no address", [voice("a"), voice("b"), voice("c", { source: "javascript:x" })], "voice 3: its source is no https address"],
    ["the same name", [voice("a"), voice("b"), voice("a")], "two voices have the same name"],
    ["no voice", [voice("a"), voice("b"), null], "voice 3: it has no name"],
  ])("refuses %s", (_name, list, message) => {
    expect(() => readVoices(JSON.stringify(list))).toThrow(message);
  });
});

describe("the page", () => {
  it("has each voice one time for each sentence, in an order that the seed gives and that changes", () => {
    const orders = blindOrders(3, 20, "1");
    for (const order of orders) expect([...order].sort()).toEqual([0, 1, 2]);
    expect(new Set(orders.map(String)).size).toBeGreaterThan(1);
    expect(blindOrders(3, 20, "1")).toEqual(orders);
  });

  it("shows no name before the picks, and keeps a name out of the markup", () => {
    const results = ["Alpha", "Beta", "</script><b>Gamma"].map((name): VoiceResult => ({ name, engineLicense: "MIT", voiceLicense: "CC0-1.0", source: "https://example.org", waitSeconds: 1, timeForOneSecond: 0.5, sounds: SENTENCES.map(() => "AAAA") }));
    const page = voicePage(results, "1");
    const [visible, rest] = page.split('<script type="application/json" id="facts">');
    for (const { name } of results) expect(visible).not.toContain(name);
    expect(rest).not.toContain("</script><b>");
    expect(page.match(/<audio /g)).toHaveLength(SENTENCES.length * 3);
  });
});

describe("the run", () => {
  const program = join(folder, "voice.cjs");
  writeFileSync(
    program,
    `const fs = require("node:fs"); const [out, text] = process.argv.slice(2);
if (out === "fail") { console.error("no model"); process.exit(3); }
fs.appendFileSync(${JSON.stringify(join(folder, "seen.txt"))}, (text ?? "stdin " + fs.readFileSync(0, "utf8").trim()) + "\\n");
fs.writeFileSync(out, Buffer.from(${JSON.stringify(silence(0.5).toString("base64"))}, "base64"));`,
  );
  const list = (third: string): string => {
    const file = join(folder, "voices.json");
    const command = [process.execPath, program, "{out}"];
    writeFileSync(file, JSON.stringify([voice("a", { command }), voice("b", { command: [...command, "{text}"] }), voice("c", { command: [process.execPath, program, third, "{out}"] })]));
    return file;
  };
  const script = fileURLToPath(new URL("./voices.ts", import.meta.url));

  it("writes the page and the record, and gives each voice each sentence", () => {
    const out = join(folder, "out");
    execFileSync(process.execPath, [script, "--voices", list("{out}"), "--out", out, "--rounds", "1"], { encoding: "utf8" });
    const record = JSON.parse(readFileSync(join(out, "voices.json"), "utf8")) as { voices: Record<string, unknown>[] };
    expect(record.voices.map(({ name, voiceLicense }) => [name, voiceLicense])).toEqual([["a", "CC0-1.0"], ["b", "CC0-1.0"], ["c", "CC0-1.0"]]);
    for (const { waitSeconds, timeForOneSecond } of record.voices) expect(timeForOneSecond).toBeCloseTo((waitSeconds as number) / 0.5);
    const seen = readFileSync(join(folder, "seen.txt"), "utf8").split("\n");
    for (const sentence of SENTENCES) expect(seen.filter((line) => line === sentence || line === `stdin ${sentence}`)).toHaveLength(2);
    expect(readFileSync(join(out, "voices.html"), "utf8")).toContain("data:audio/wav;base64,UklGR");
  }, 60_000);

  it("names the voice that fails, with the words of its program", () => {
    const run = spawnSync(process.execPath, [script, "--voices", list("fail"), "--out", join(folder, "no"), "--rounds", "1"], { encoding: "utf8" });
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("c failed (exit 3): no model");
  }, 60_000);
});
