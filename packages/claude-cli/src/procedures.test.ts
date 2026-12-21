import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { EventEmitter } from "node:events";
import { describe, expect, it } from "vitest";
import { ProcedureRegistry, invokePath, outputItems, outputValue } from "@procedures/client";
import { claudeCliProcedures } from "./module.js";
import { claudeStart } from "./procedures/claude/index.js";
import type { SpawnedProcess, Spawner } from "./turn.js";
import type { ClaudeReadOutput, ClaudeRunOutput, ClaudeStartOutput, ClaudeStreamOutput } from "./types.js";

/** A Node program in place of `claude`: it prints the file of its first argument. */
const PRINT_FIXTURE = "process.stdout.write(require('node:fs').readFileSync(process.argv[1], 'utf8'))";

const line = (value: unknown): string => `${JSON.stringify(value)}\n`;
const FILE_TEXT =
  line({ type: "system", subtype: "init", session_id: "00000000-0000-4000-8000-000000000003" }) +
  line({ type: "assistant", message: { content: [{ type: "text", text: "Hello" }] } }) +
  line({ type: "result", subtype: "success", is_error: false, result: "Hello" });

const registry = new ProcedureRegistry();
for (const procedure of claudeCliProcedures) registry.register(procedure);
const call = <T>(path: string[], input: unknown): Promise<T> => invokePath<T>(path, input, { registry }).then((output) => outputValue(output, path));

function outputFile(): string {
  const file = join(mkdtempSync(join(tmpdir(), "claude-cli-procedures-")), "turn.ndjson");
  writeFileSync(file, FILE_TEXT);
  return file;
}

describe("the procedures of claude-cli", () => {
  it("declares the effects of each procedure", () => {
    const effects = Object.fromEntries(claudeCliProcedures.map((procedure) => [procedure.path.join("."), procedure.metadata?.effects]));
    expect(effects).toEqual({
      "claude.start": { reads: ["fs", "network", "process"], writes: ["fs", "network", "process", "jobs"] },
      "claude.read": { reads: ["fs", "jobs"], writes: [] },
      "claude.follow": { reads: ["fs", "jobs"], writes: [] },
      "claude.cancel": { reads: ["jobs"], writes: ["jobs"], destructive: true, idempotent: true },
      "claude.run": { reads: ["fs", "network", "process"], writes: ["fs", "network", "process"] },
      "claude.stream": { reads: ["fs", "network", "process"], writes: ["fs", "network", "process"] },
    });
  });

  it("claude.run gives the record of a run, and claude.stream gives the events then the record", async () => {
    const fixture = fileURLToPath(new URL("../test/fixtures/run-max-turns.ndjson", import.meta.url));
    const input = { prompt: "x", executable: process.execPath, executableArgs: ["-e", PRINT_FIXTURE, "--", fixture], maxTurns: 1 };
    const record = await call<ClaudeRunOutput>(["claude", "run"], input);
    expect(record).toMatchObject({ exitCode: 0, finished: true, isError: true, subtype: "error_max_turns", toolCalls: 1, tokens: { input: 900, output: 40 } });
    const output = await invokePath(["claude", "stream"], input, { registry });
    const types: string[] = [];
    for await (const item of outputItems(output)) {
      const value = item as ClaudeStreamOutput;
      types.push(value.type === "event" ? value.event.type : "record");
    }
    expect(types).toEqual(["meta", "tool-use", "tool-result", "result", "record"]);
  });

  it("claude.run refuses a turn limit of 0 before a start", async () => {
    await expect(call(["claude", "run"], { prompt: "x", executable: process.execPath, maxTurns: 0 })).rejects.toThrow();
  });

  it("claude.read gives the events and the next offset", async () => {
    const result = await call<ClaudeReadOutput>(["claude", "read"], { outputFile: outputFile() });
    expect(result.events.map((item) => item.event.type)).toEqual(["meta", "text", "result"]);
    expect(result.events[1]!.event).toEqual({ type: "text", text: "Hello" });
    expect(result.finished).toBe(true);
    expect(result.offset).toBe(Buffer.byteLength(FILE_TEXT));
  });

  it("claude.follow streams the events up to the result", async () => {
    const output = await invokePath(["claude", "follow"], { outputFile: outputFile(), pollMs: 10 }, { registry });
    const types: string[] = [];
    for await (const item of outputItems(output)) types.push((item as { event: { type: string } }).event.type);
    expect(types).toEqual(["meta", "text", "result"]);
  });

  it("claude.cancel refuses a low process id, and reports a process that does not run", async () => {
    await expect(call(["claude", "cancel"], { pid: 1 })).rejects.toThrow();
    expect(await call(["claude", "cancel"], { pid: 99_999_999 })).toEqual({ stopped: false, reason: "The process has ended" });
  });

  it("claude.start refuses an empty prompt", async () => {
    await expect(call(["claude", "start"], { prompt: "" })).rejects.toThrow();
  });

  it("claude.start adds the variables of env to the environment of the host", async () => {
    let env: NodeJS.ProcessEnv | undefined;
    const spawner: Spawner = (_command, _args, options) => {
      env = options.env;
      const child = new EventEmitter() as EventEmitter & SpawnedProcess;
      Object.assign(child, { pid: 4321, unref: () => undefined });
      queueMicrotask(() => child.emit("spawn"));
      return child;
    };
    const turn: ClaudeStartOutput = await claudeStart({ prompt: "x", executable: "/opt/claude", env: { EXAMPLE_FLAG: "1" } }, spawner);
    expect(turn.pid).toBe(4321);
    expect(env).toMatchObject({ EXAMPLE_FLAG: "1" });
    expect(Object.keys(env ?? {}).length).toBe(Object.keys(process.env).length + 1);
  });
});
