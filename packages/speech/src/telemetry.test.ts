/** The telemetry of the procedures: the command span is in the trace of the call. No path, no name of a speaker and no text of a call goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { fakeShell } from "@procedures/shell/testing";
import { silence } from "../test/fake-piper.js";
import { createSpeechModule } from "./module.js";
import { SAY_DELAY, SAY_ENGINE } from "./say-telemetry.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "speech-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const transcript = readFileSync(new URL("../test/fixtures/whisper-full.json", import.meta.url), "utf8");
const modelFile = join(folder, "ggml-base.bin");
writeFileSync(modelFile, "a made-up model");

/** The voice: its name is a secret too, because a host can name a voice after a person */
const voiceFile = join(folder, `${SECRET}.onnx`);
writeFileSync(voiceFile, "a made-up voice");
writeFileSync(`${voiceFile}.json`, "{}");
writeFileSync(join(folder, "piper"), "a made-up engine");

/** The shell of the host: no program starts */
const shell = fakeShell((input) => {
  if (input.command.endsWith("piper")) {
    const file = join(input.args[input.args.indexOf("--output_dir") + 1]!, "1.wav");
    writeFileSync(file, silence(0.1));
    return { stdout: `${file}\n` };
  }
  // The engine writes its JSON to the path after -of
  writeFileSync(`${input.args[input.args.indexOf("-of") + 1]!}.json`, transcript);
  return {};
});

const capture = captureTelemetry();

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/speech",
    registry: createRegistry(shell.module, createSpeechModule({ executable: "/opt/whisper-cli", modelFolders: [folder], tempFolder: folder, env: {}, say: { executable: join(folder, "piper"), tempFolder: folder, env: {} } })),
    capture,
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: CLI_TOOL_SCOPE,
    cases: [
      { path: ["speech", "transcribe"], input: { file: `${SECRET}.wav`, speaker: SECRET, modelFile }, commands: ["whisper-cli"], secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["speech", "say"], input: { text: SECRET, voiceFile }, commands: ["piper"], secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["speech", "say"], input: { text: [SECRET] }, error: "VALIDATION_ERROR", secret: SECRET },
      { path: ["speech", "say"], input: { text: "One.", voiceFile: join(folder, `no-${SECRET}.onnx`) }, error: "SPEECH_VOICE_MISSING", secret: SECRET },
      { path: ["speech", "transcribe"], input: { file: [SECRET] }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);

describe("the wait for the first sound", () => {
  let unregister: () => void = () => undefined;
  const waits = captureTelemetry();
  beforeAll(() => void (unregister = waits.register()));
  afterAll(async () => {
    unregister();
    await waits.shutdown();
  });

  it("is one point of a histogram for each text that got a sound, with only the engine", async () => {
    const registry = createRegistry(shell.module, createSpeechModule({ say: { executable: join(folder, "piper"), tempFolder: folder, env: {} } }));
    const output = await invokePath(["speech", "say"], { text: SECRET, voiceFile }, { registry });
    if (output.kind !== "stream") throw new Error("speech.say gave no stream");
    for await (const item of output.items) expect(item).toMatchObject({ index: 0 });
    const points = (await waits.metricPoints()).filter((point) => point.name === SAY_DELAY);
    expect(points).toHaveLength(1);
    expect(points[0]!.attributes).toEqual({ [SAY_ENGINE]: "piper" });
  });
});
