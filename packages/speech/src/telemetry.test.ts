/** The telemetry of `speech.transcribe`: the command span is in the trace of the call. No path, no name of a speaker and no text of a call goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { fakeShell } from "@procedures/shell/testing";
import { createSpeechModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "speech-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const transcript = readFileSync(new URL("../test/fixtures/whisper-full.json", import.meta.url), "utf8");
const modelFile = join(folder, "ggml-base.bin");
writeFileSync(modelFile, "a made-up model");

/** The shell of the host: no program starts */
const shell = fakeShell((input) => {
  // The engine writes its JSON to the path after -of
  writeFileSync(`${input.args[input.args.indexOf("-of") + 1]!}.json`, transcript);
  return {};
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/speech",
    registry: createRegistry(shell.module, createSpeechModule({ executable: "/opt/whisper-cli", modelFolders: [folder], tempFolder: folder, env: {} })),
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: CLI_TOOL_SCOPE,
    cases: [
      { path: ["speech", "transcribe"], input: { file: `${SECRET}.wav`, speaker: SECRET, modelFile }, commands: ["whisper-cli"], secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["speech", "transcribe"], input: { file: [SECRET] }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
