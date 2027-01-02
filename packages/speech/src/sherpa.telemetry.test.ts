/** The telemetry of `speech.say` with sherpa-onnx. The program gets the text in its arguments and writes it to its standard error, and no telemetry holds it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { fakeShell } from "@procedures/shell/testing";
import { silence } from "../test/fake-piper.js";
import { createSpeechModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "speech-sherpa-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

/** The name of the voice is a secret too, because a host can name a voice after a person */
const voiceFile = join(folder, SECRET, "model.onnx");
mkdirSync(join(dirname(voiceFile), "espeak-ng-data"), { recursive: true });
for (const name of ["model.onnx", "voices.bin", "tokens.txt"]) writeFileSync(join(dirname(voiceFile), name), "a made-up voice");
const executable = join(folder, "sherpa");
writeFileSync(executable, "a made-up engine");

/** The shell of the host: no program starts */
const shell = fakeShell((input) => {
  if (input.args.at(-1)?.startsWith("fail ") === true) return { exitCode: 255, stderr: `The text is: ${input.args.at(-1)!}\n` };
  writeFileSync(input.args.find((arg) => arg.startsWith("--output-filename="))!.slice(18), silence(0.1, 24_000));
  return {};
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/speech with sherpa-onnx",
    registry: createRegistry(shell.module, createSpeechModule({ say: { engine: "kokoro", executable, tempFolder: folder, env: {} } })),
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: CLI_TOOL_SCOPE,
    cases: [
      { path: ["speech", "say"], input: { text: SECRET, voiceFile }, commands: ["sherpa-onnx-offline-tts"], secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["speech", "say"], input: { text: `fail ${SECRET}`, voiceFile }, commands: ["sherpa-onnx-offline-tts"], error: "HANDLER_ERROR", secret: SECRET },
    ],
  },
);
