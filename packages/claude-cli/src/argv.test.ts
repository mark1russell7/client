/**
 * The argv builder: examples, refusals, and properties with seeds from `rigor-generators`.
 *
 * The round-trip property reads the argument list back with a small reader of the flags, and
 * compares the options. So each value follows its own flag, and no flag gets the value of another.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { buildClaudeArgs, buildClaudeCommand, CLAUDE_EFFORTS, CLAUDE_PERMISSION_MODES, type ClaudeArgsOptions } from "./argv.js";

const RUNS = 300;
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`claude-cli argv: ${name}`), numRuns: RUNS });

const SESSION = "5362494e-a534-412f-b12d-b6a15d5f39b1";

describe("buildClaudeArgs", () => {
  it("gives the stream flags in print mode by default", () => {
    expect(buildClaudeArgs()).toEqual(["-p", "--output-format", "stream-json", "--verbose"]);
  });

  it("gives the flags of a headless worker run, in a fixed order", () => {
    const args = buildClaudeArgs({
      includeHookEvents: true,
      permissionMode: "auto",
      sessionId: SESSION,
      name: "worker-1",
      model: "opus",
      effort: "high",
      maxTurns: 400,
      strictMcpConfig: true,
      mcpConfig: ["/srv/empty.mcp.json"],
    });
    expect(args).toEqual([
      "-p", "--output-format", "stream-json", "--verbose", "--include-hook-events",
      "--session-id", SESSION,
      "--model", "opus", "--effort", "high", "--name", "worker-1", "--max-turns", "400",
      "--strict-mcp-config", "--mcp-config", "/srv/empty.mcp.json",
      "--permission-mode", "auto",
    ]);
  });

  it("gives a resume and a settings file", () => {
    expect(buildClaudeArgs({ resume: SESSION, settings: "/srv/settings.json" })).toEqual([
      "-p", "--output-format", "stream-json", "--verbose", "--resume", SESSION, "--settings", "/srv/settings.json",
    ]);
  });

  it("gives no --verbose for the text format, and no print flags out of print mode", () => {
    expect(buildClaudeArgs({ outputFormat: "json" })).toEqual(["-p", "--output-format", "json"]);
    expect(buildClaudeArgs({ print: false, model: "opus" })).toEqual(["--model", "opus"]);
  });

  it("puts a single value that starts with - in the form --flag=value", () => {
    expect(buildClaudeArgs({ appendSystemPrompt: "- keep it short" })).toContain("--append-system-prompt=- keep it short");
  });

  it("gives the environment apart from the arguments", () => {
    expect(buildClaudeCommand({ env: { ENABLE_CLAUDEAI_MCP_SERVERS: "false" } })).toEqual({
      args: ["-p", "--output-format", "stream-json", "--verbose"],
      env: { ENABLE_CLAUDEAI_MCP_SERVERS: "false" },
    });
  });

  it.each<[string, ClaudeArgsOptions, RegExp]>([
    ["a session id that is not a UUID", { sessionId: "abc" }, /not a session UUID/],
    ["a session id with a resume and no fork", { sessionId: SESSION, resume: "x" }, /needs --fork-session/],
    ["a fork with no resume", { forkSession: true }, /needs --resume/],
    ["a turn limit of 0", { maxTurns: 0 }, /--max-turns/],
    ["a turn limit that is not an integer", { maxTurns: 1.5 }, /--max-turns/],
    ["a budget of 0", { maxBudgetUsd: 0 }, /--max-budget-usd/],
    ["an unknown effort", { effort: "huge" as never }, /--effort/],
    ["an unknown permission mode", { permissionMode: "yolo" as never }, /--permission-mode/],
    ["an unknown output format", { outputFormat: "xml" as never }, /--output-format/],
    ["an output format out of print mode", { print: false, outputFormat: "json" }, /only in print mode/],
    ["an empty model", { model: "" }, /not empty/],
    ["a list value that starts with -", { allowedTools: ["--dangerously-skip-permissions"] }, /starts with "-"/],
    ["an empty list value", { addDirs: [""] }, /not empty/],
    ["a bad name of an environment variable", { env: { "A=B": "x" } }, /environment variable/],
  ])("refuses %s", (_name, options, error) => {
    expect(() => buildClaudeArgs(options)).toThrow(error);
  });
});

/** The flags of one value, and the key of each in the options. */
const SINGLE: Record<string, keyof ClaudeArgsOptions> = {
  "--session-id": "sessionId",
  "--resume": "resume",
  "--model": "model",
  "--effort": "effort",
  "--name": "name",
  "--max-turns": "maxTurns",
  "--max-budget-usd": "maxBudgetUsd",
  "--settings": "settings",
  "--permission-mode": "permissionMode",
  "--append-system-prompt": "appendSystemPrompt",
  "--output-format": "outputFormat",
};
const LIST: Record<string, keyof ClaudeArgsOptions> = {
  "--mcp-config": "mcpConfig",
  "--allowedTools": "allowedTools",
  "--disallowedTools": "disallowedTools",
  "--add-dir": "addDirs",
};
const FLAG: Record<string, keyof ClaudeArgsOptions> = {
  "--verbose": "verbose",
  "--include-partial-messages": "includePartialMessages",
  "--include-hook-events": "includeHookEvents",
  "--fork-session": "forkSession",
  "--strict-mcp-config": "strictMcpConfig",
  "--no-session-persistence": "noSessionPersistence",
};
const NUMBERS = new Set(["maxTurns", "maxBudgetUsd"]);

/** This function reads an argument list back into options, as the CLI reads its flags. */
function readBack(args: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  let at = 0;
  const isFlag = (text: string | undefined): boolean => text !== undefined && text.startsWith("-");
  while (at < args.length) {
    const token = args[at++]!;
    if (token === "-p") {
      out["print"] = true;
      continue;
    }
    const eq = token.indexOf("=");
    const name = eq > 0 ? token.slice(0, eq) : token;
    if (SINGLE[name] !== undefined) {
      const key = SINGLE[name];
      const raw = eq > 0 ? token.slice(eq + 1) : args[at++];
      if (raw === undefined) throw new Error(`no value after ${name}`);
      out[key] = NUMBERS.has(key) ? Number(raw) : raw;
    } else if (LIST[name] !== undefined) {
      const values: string[] = [];
      while (at < args.length && !isFlag(args[at])) values.push(args[at++]!);
      out[LIST[name]] = values;
    } else if (FLAG[name] !== undefined) {
      out[FLAG[name]] = true;
    } else {
      throw new Error(`unknown token ${token}`);
    }
  }
  return out;
}

const text = fc.string({ minLength: 1, maxLength: 12 });
const listValue = text.filter((value) => !value.startsWith("-"));
const options: fc.Arbitrary<ClaudeArgsOptions> = fc
  .record(
    {
      sessionId: fc.uuid(),
      resume: text,
      forkSession: fc.boolean(),
      model: text,
      effort: fc.constantFrom(...CLAUDE_EFFORTS),
      name: text,
      maxTurns: fc.integer({ min: 1, max: 10_000 }),
      maxBudgetUsd: fc.double({ min: 0.01, max: 1000, noNaN: true }),
      mcpConfig: fc.array(listValue, { minLength: 1, maxLength: 3 }),
      strictMcpConfig: fc.boolean(),
      settings: text,
      permissionMode: fc.constantFrom(...CLAUDE_PERMISSION_MODES),
      allowedTools: fc.array(listValue, { minLength: 1, maxLength: 3 }),
      disallowedTools: fc.array(listValue, { minLength: 1, maxLength: 3 }),
      addDirs: fc.array(listValue, { minLength: 1, maxLength: 3 }),
      appendSystemPrompt: text,
      includePartialMessages: fc.boolean(),
      includeHookEvents: fc.boolean(),
      noSessionPersistence: fc.boolean(),
    },
    { requiredKeys: [] }
  )
  .map((value) => {
    // Keep only the pairs that the CLI allows: a fork needs a resume, and a session id with a resume needs a fork
    const fixed: Record<string, unknown> = { ...value };
    if (fixed["resume"] === undefined) delete fixed["forkSession"];
    if (fixed["sessionId"] !== undefined && fixed["resume"] !== undefined) fixed["forkSession"] = true;
    return fixed as ClaudeArgsOptions;
  });

/** This function gives the options that the argument list holds: a false flag gives no flag. */
function expected(value: ClaudeArgsOptions): Record<string, unknown> {
  const out: Record<string, unknown> = { print: true, outputFormat: "stream-json", verbose: true };
  for (const [key, field] of Object.entries(value)) {
    if (field === false || field === undefined) continue;
    out[key] = key === "maxBudgetUsd" ? Number(String(field)) : field;
  }
  return out;
}

describe("the properties of buildClaudeArgs", () => {
  it("gives an argument list that reads back to the same options", () => {
    fc.assert(
      fc.property(options, (value) => {
        expect(readBack(buildClaudeArgs(value))).toEqual(expected(value));
      }),
      params("round trip")
    );
  });

  it("is pure: the same options give the same list, and the options do not change", () => {
    fc.assert(
      fc.property(options, (value) => {
        const copy = structuredClone(value);
        expect(buildClaudeArgs(value)).toEqual(buildClaudeArgs(value));
        expect(value).toEqual(copy);
      }),
      params("pure")
    );
  });
});
