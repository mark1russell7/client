/** The telemetry of the live procedures: the spans of each call, the wait for a text, and a failed engine. No sound, text or speaker goes into it. */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, createRegistry, LocalTransport } from "@procedures/client";
import { captureCall, describeCallTelemetry } from "@procedures/client/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { fakeShell, type FakeShellInput } from "@procedures/shell/testing";
import { base64Of, soundOf } from "../test/sounds.js";
import { createSpeechModule, LIVE_DELAY, LIVE_FAILED, LIVE_OUTCOME } from "./index.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";
const folder = mkdtempSync(join(tmpdir(), "speech-live-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));
writeFileSync(join(folder, "ggml-base.bin"), "a made-up model");

/** The engine hears the secret in the first sentence, and fails at the second one. */
const engine = (input: FakeShellInput, index: number): { exitCode?: number; stderr?: string } => {
  if (index % 2 === 1) return { exitCode: 3, stderr: SECRET };
  const json = { result: { language: "en" }, transcription: [{ offsets: { from: 0, to: 400 }, text: SECRET, tokens: [{ text: SECRET, p: 0.9 }] }] };
  writeFileSync(`${input.args[input.args.indexOf("-of") + 1]!}.json`, JSON.stringify(json));
  return {};
};
const registry = createRegistry(fakeShell(engine).module, createSpeechModule({ executable: "/opt/whisper-cli", modelFolders: [folder], tempFolder: folder, env: {} }));

const SOUND = base64Of(soundOf([[300, 0], [500, 3000], [800, 0], [500, 3000], [800, 0]]));
let id = "";
beforeAll(async () => {
  const client = new Client({ transport: new LocalTransport({ registry }) });
  ({ id } = (await client.call({ service: "speech", operation: "live.start" }, { speaker: SECRET })) as { id: string });
});

const suite = { describe, it, beforeAll, afterAll, expect };
const registerContext = (): void => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());

describeCallTelemetry(suite, {
  name: "the live procedures of @procedures/speech",
  registry,
  capture: captureTelemetry(),
  registerContext,
  commandScope: CLI_TOOL_SCOPE,
  cases: [
    { path: ["speech", "live", "start"], input: { speaker: SECRET }, secret: SECRET },
    { path: ["speech", "live", "start"], input: { speaker: [SECRET] }, error: "VALIDATION_ERROR", secret: SECRET },
    { path: ["speech", "live", "push"], input: () => ({ id, chunk: 0, audio: SOUND }), output: (output) => expect(output).toEqual({ next: 1 }) },
    { path: ["speech", "live", "stop"], input: () => ({ id }), output: (output) => expect(output).toEqual({ stopped: true }) },
    // The spans of the two runs of the engine are in the trace of the follow
    { path: ["speech", "live", "follow"], input: () => ({ id }), commands: ["whisper-cli", "whisper-cli"], output: (output) => expect(output).toMatchObject({ type: "end" }) },
  ],
});

describe("the wait for the text of a sentence", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    registerContext();
    unregister = capture.register();
  });
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("is one point for each result, and a failed engine is an error record in the trace of the follow", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    const call = (name: string, input: unknown): Promise<unknown> => client.call({ service: "speech", operation: `live.${name}` }, input);
    const live = ((await call("start", { speaker: SECRET })) as { id: string }).id;
    await call("push", { id: live, chunk: 0, audio: SOUND });
    await call("stop", { id: live });
    const { points, spans, exported } = await captureCall(capture, registry, ["speech", "live", "follow"], { id: live });
    expect(points.filter(({ name }) => name === LIVE_DELAY).map(({ attributes }) => attributes)).toEqual([{ [LIVE_OUTCOME]: "text" }, { [LIVE_OUTCOME]: "failed" }]);
    const [failed, ...others] = (await capture.logRecords()).filter((record) => (record as { eventName?: string }).eventName === LIVE_FAILED);
    expect(others).toEqual([]);
    expect(failed!.attributes).toEqual({ "error.type": "CliToolError" });
    const follow = spans.find(({ name }) => name === "speech.live.follow")!;
    expect((failed as { spanContext?: { traceId: string } }).spanContext?.traceId).toBe(follow.spanContext().traceId);
    for (const text of [SECRET, live]) expect(exported).not.toContain(text);
  });
});
