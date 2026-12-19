/**
 * The record of a run, on the recorded fixtures of `test/fixtures`.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { normalizeText, type ClaudeEvent } from "./events.js";
import { createRunRecorder, RUN_RECORD_LOG_LINES, runRecord, tokensOf } from "./record.js";

const events = (name: string): ClaudeEvent[] => normalizeText(readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url), "utf8"));

describe("runRecord", () => {
  it("gives the record of the success fixture", () => {
    expect(runRecord(events("run-success.ndjson"), { exitCode: 0, durationMs: 92000 })).toEqual({
      exitCode: 0,
      timedOut: false,
      aborted: false,
      finished: true,
      isError: false,
      subtype: "success",
      sessionId: "5362494e-a534-412f-b12d-b6a15d5f39b1",
      model: "claude-opus-5-5",
      turns: 7,
      durationMs: 91234,
      costUsd: 1.25,
      stopReason: "end_turn",
      tokens: { input: 12, output: 3000, cacheRead: 200000, cacheCreation: 40000 },
      toolCalls: 2,
      refusals: [
        { toolName: "Bash", toolUseId: "toolu_1", reason: "Bash(git push --force:*) is a deny rule", reasonType: "rule", input: { command: "git push --force" } },
        { toolName: "WebFetch", toolUseId: "toolu_2", input: { url: "https://example.com" } },
      ],
      text: "Done: the README has one heading. Ünïcødé ✓",
      errors: [],
      logs: [],
    });
  });

  it("marks an error result as an error, with its errors", () => {
    const record = runRecord(events("run-max-turns.ndjson"), { exitCode: 1 });
    expect(record).toMatchObject({ finished: true, isError: true, subtype: "error_max_turns", turns: 2, errors: ["Reached the maximum number of turns (1)"], refusals: [] });
    expect(record.tokens).toEqual({ input: 900, output: 40, cacheRead: 0, cacheCreation: 0 });
  });

  it("marks a run with no result, a time-out or an exit code that is not 0 as an error", () => {
    const success = events("run-success.ndjson");
    expect(runRecord(success.slice(0, -1), { exitCode: 0 })).toMatchObject({ finished: false, isError: true, tokens: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 } });
    expect(runRecord(success, { exitCode: 1, signal: "SIGTERM", timedOut: true })).toMatchObject({ finished: true, isError: true, timedOut: true, signal: "SIGTERM" });
    expect(runRecord(success, { exitCode: 2 }).isError).toBe(true);
    expect(runRecord(success, { exitCode: 1, aborted: true })).toMatchObject({ isError: true, aborted: true });
  });

  it("keeps the session of the init line when no result comes, and the time of the process", () => {
    expect(runRecord(events("run-success.ndjson").slice(0, 4), { exitCode: 1, durationMs: 50 })).toMatchObject({
      sessionId: "5362494e-a534-412f-b12d-b6a15d5f39b1",
      model: "claude-opus-5-5",
      durationMs: 50,
    });
  });

  it("keeps a refusal with no tool name and no id, from the line and from the result", () => {
    const lines = [
      { type: "system", subtype: "permission_denied", message: "A deny rule matched" },
      { type: "result", subtype: "success", permission_denials: [{ tool_input: { command: "ls" } }] },
    ];
    const record = runRecord(normalizeText(lines.map((line) => JSON.stringify(line)).join("\n")), { exitCode: 0 });
    // With no id, the two sides do not join: each one stays
    expect(record.refusals).toEqual([
      { toolName: "tool", reason: "A deny rule matched" },
      { toolName: "tool", input: { command: "ls" } },
    ]);
  });

  it("keeps the last log lines and the errors of the stream", () => {
    const recorder = createRunRecorder();
    for (let index = 0; index < RUN_RECORD_LOG_LINES + 5; index += 1) recorder.add({ type: "log", text: `line ${index}` });
    recorder.add({ type: "log", text: "x".repeat(1000) });
    recorder.add({ type: "error", message: "The process ended without a result" });
    const record = recorder.finish({ exitCode: 1 });
    expect(record.logs).toHaveLength(RUN_RECORD_LOG_LINES);
    expect(record.logs[0]).toBe("line 6");
    expect(record.logs.at(-1)).toHaveLength(401);
    expect(record.errors).toEqual(["The process ended without a result"]);
  });

  it("gives 0 for a token kind that is absent or not a count", () => {
    expect(tokensOf({ input_tokens: -1, output_tokens: "7", cache_read_input_tokens: 3 })).toEqual({ input: 0, output: 0, cacheRead: 3, cacheCreation: 0 });
    expect(tokensOf(undefined)).toEqual({ input: 0, output: 0, cacheRead: 0, cacheCreation: 0 });
  });
});
