/**
 * The procedure speech.transcribe with the fake shell of `@procedures/shell/testing`: no program
 * starts, and no real whisper.cpp or model is necessary.
 */

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createRegistry, invokePath, outputValue, PROCEDURE_REGISTRY, ProcedureRegistry } from "@procedures/client";
import { fakeShell, type FakeShellInput, type FakeShellResult } from "@procedures/shell/testing";
import * as root from "./index.js";
import { createSpeechModule, type SpeechHostOptions, type SpeechTranscribeOutput } from "./index.js";

const FULL = readFileSync(new URL("../test/fixtures/whisper-full.json", import.meta.url), "utf8");

const temp = mkdtempSync(join(tmpdir(), "speech-test-"));
const tempFolder = join(temp, "runs");
const models = join(temp, "models");
afterAll(() => rmSync(temp, { recursive: true, force: true }));
mkdirSync(tempFolder);
mkdirSync(models);
writeFileSync(join(models, "ggml-base.bin"), "a made-up model");

const HOST: SpeechHostOptions = { executable: "/opt/whisper-cli", modelFolders: [models], tempFolder, env: {} };

/** A fake engine: it writes the JSON to the -of path of its argv. */
function engine(json: string | undefined, result: FakeShellResult = {}): (input: FakeShellInput) => FakeShellResult {
  return (input) => {
    const output = input.args[input.args.indexOf("-of") + 1]!;
    if (json !== undefined) writeFileSync(`${output}.json`, json);
    return result;
  };
}

async function transcribe(shell: ReturnType<typeof fakeShell>, input: unknown, host: SpeechHostOptions = HOST): Promise<SpeechTranscribeOutput> {
  const registry = createRegistry(shell.module, createSpeechModule(host));
  return (await outputValue(await invokePath(["speech", "transcribe"], input, { registry }), ["speech", "transcribe"])) as SpeechTranscribeOutput;
}

describe("speech.transcribe", () => {
  it("runs whisper-cli with the model of the search, and gives the transcript with the label of the speaker", async () => {
    const shell = fakeShell(engine(FULL));
    const output = await transcribe(shell, { file: "call.wav", speaker: "Ana", language: "en", timeout: 9000 });
    expect(output).toMatchObject({ engine: "whisper.cpp", model: "ggml-base.bin", language: "en", text: "Ana: Hello, can you hear me? Caf� is open." });
    expect(output.segments).toHaveLength(2);
    expect(output.segments[0]).toMatchObject({ speaker: "Ana", start: 0, end: 2.64 });
    expect(shell.calls).toHaveLength(1);
    const call = shell.calls[0]!;
    expect(call.command).toBe("/opt/whisper-cli");
    expect(call.timeout).toBe(9000);
    expect(call.args.slice(0, 6)).toEqual(["-m", join(models, "ggml-base.bin"), "-f", resolve("call.wav"), "-l", "en"]);
    // The run folder is removed after the run
    expect(readdirSync(tempFolder)).toEqual([]);
  });

  it("takes a model file in place of the search", async () => {
    const shell = fakeShell(engine(FULL));
    const output = await transcribe(shell, { file: "a.wav", modelFile: "m/ggml-large-v3.bin" });
    expect(output.model).toBe("ggml-large-v3.bin");
    expect(shell.calls[0]!.args.slice(0, 2)).toEqual(["-m", resolve("m/ggml-large-v3.bin")]);
  });

  it("refuses a model and a model file in one call, and a model name with a path", async () => {
    const shell = fakeShell(engine(FULL));
    await expect(transcribe(shell, { file: "a.wav", model: "base", modelFile: "m.bin" })).rejects.toThrow(/not the two/);
    await expect(transcribe(shell, { file: "a.wav", model: "../base" })).rejects.toThrow(/model name/);
    expect(shell.calls).toHaveLength(0);
  });

  it("tells that the model is not on the host, and starts no engine", async () => {
    const shell = fakeShell(engine(FULL));
    await expect(transcribe(shell, { file: "a.wav", model: "tiny" })).rejects.toThrow(/model tiny is not on this host/);
    expect(shell.calls).toHaveLength(0);
  });

  it("tells that the engine is not on the host when its start fails", async () => {
    const shell = fakeShell(engine(undefined, { error: "spawn /opt/whisper-cli ENOENT", errorCode: "ENOENT" }));
    await expect(transcribe(shell, { file: "a.wav" })).rejects.toThrow(/whisper-cli is not on this host/);
    expect(readdirSync(tempFolder)).toEqual([]);
  });

  it("gives the error of the engine for a failed run, and removes the run folder", async () => {
    const shell = fakeShell(engine(undefined, { exitCode: 2, stderr: "error: failed to read audio file" }));
    await expect(transcribe(shell, { file: "a.wav" })).rejects.toThrow("whisper-cli failed (exit code 2): error: failed to read audio file");
    expect(readdirSync(tempFolder)).toEqual([]);
  });

  it("gives no transcript of an engine that something stopped", async () => {
    const shell = fakeShell(engine(FULL, { exitCode: 0, aborted: true, signal: "SIGTERM" }));
    await expect(transcribe(shell, { file: "a.wav" })).rejects.toThrow("whisper-cli failed (an abort stopped it)");
  });

  it("tells that the JSON has no tokens for an engine output with no -ojf data", async () => {
    const shell = fakeShell(engine(JSON.stringify({ transcription: [{ offsets: { from: 0, to: 1 }, text: "hi" }] })));
    await expect(transcribe(shell, { file: "a.wav" })).rejects.toThrow(/-ojf/);
  });
});

describe("registration", () => {
  it("registers nothing on an import of the root, and registers the procedure on an import of ./register", async () => {
    expect(PROCEDURE_REGISTRY.get(["speech", "transcribe"])).toBeUndefined();
    const registry = new ProcedureRegistry();
    root.registerSpeechProcedures(registry);
    expect(registry.get(["speech", "transcribe"])).toBeDefined();
    await import("./register.js");
    expect(PROCEDURE_REGISTRY.get(["speech", "transcribe"])).toBeDefined();
  });
});
