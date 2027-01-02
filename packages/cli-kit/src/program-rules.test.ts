/**
 * The rules of a program of `createProcedureCli()` that a script depends on: the exit code, the
 * output format, the questions, the stop signal and the items of a stream. All parts are fakes, so
 * the tests use no terminal, no file and no network.
 */

import { describe, expect, it } from "vitest";
import * as z from "zod";
import { createProcedure, outputSchema, type AnyProcedure } from "@procedures/client";
import type { Terminal } from "./ask.js";
import { createProcedureCli, type CliClient, type ProcedureCliOptions, type ProcedureCliRunOptions } from "./cli.js";
import type { CLIMeta } from "./fields.js";
import type { Print } from "./format.js";

function command(path: string[], schema: z.ZodTypeAny, meta: CLIMeta = {}): AnyProcedure {
  return createProcedure()
    .path(path)
    .input(schema)
    .output(outputSchema<unknown>())
    .meta(meta as Record<string, unknown>)
    .handler(async (input: unknown) => input)
    .build() as unknown as AnyProcedure;
}

/** One line of the program: the channel and its data. */
type Line = [channel: string, data: unknown];

/** This function runs one command line of a program and gives its exit code and its lines. */
async function runOf(
  procedures: readonly AnyProcedure[],
  argv: readonly string[],
  options: Partial<ProcedureCliOptions> = {},
  runOptions?: ProcedureCliRunOptions
): Promise<{ code: number; lines: Line[] }> {
  const lines: Line[] = [];
  const to = (channel: string) => (data?: unknown): void => void lines.push([channel, data]);
  const print: Print = {
    info: to("info"),
    error: to("error"),
    success: to("success"),
    warning: to("warning"),
    table: to("table"),
    spin: (text) => {
      lines.push(["spin", text]);
      return { stop: to("spin.stop"), succeed: to("spin.succeed"), fail: to("spin.fail"), text };
    },
  };
  const terminal: Terminal = { stdinIsTTY: false, stdoutIsTTY: false, env: {} };
  const program = createProcedureCli({ name: "tool", procedures, print, terminal, readFile: false, ...options });
  return { code: await program.run(argv, runOptions), lines };
}

/** This function gives a client whose stream has the given items. */
function clientOf(...items: unknown[]): CliClient {
  return {
    async *stream() {
      yield* items;
    },
  };
}

const show = command(["show"], z.object({}));

describe("the exit code", () => {
  it.each<[name: string, items: unknown[], code: number, last: Line]>([
    ["0 for a result with no failure", [{ message: "done" }], 0, ["success", "done"]],
    ["0 for an exit code of 0", [{ exitCode: 0, output: "ok" }], 0, ["info", "ok"]],
    ["1 for an exit code that is not 0", [{ exitCode: 1, output: "red" }], 1, ["error", "tool show failed: exit code 1"]],
    ["1 for success: false, with the first text of errors", [{ success: false, errors: ["no disk"] }], 1, ["error", "tool show failed: no disk"]],
    ["1 when an earlier item of a stream failed", [{ success: false, error: "first" }, { success: false, error: "second" }, { message: "done" }], 1, ["error", "tool show failed: first"]],
  ])("is %s", async (_name, items, code, last) => {
    const run = await runOf([show], ["show"], { client: clientOf(...items) });
    expect(run.code).toBe(code);
    expect(run.lines.at(-1)).toEqual(last);
  });

  it("is usageExitCode for a wrong command line, and 1 for a failed result", async () => {
    const options = { usageExitCode: 2, client: clientOf({ exitCode: 5 }) };
    const named = command(["named"], z.object({ name: z.string() }));
    expect((await runOf([show], ["nope"], options)).code).toBe(2);
    expect((await runOf([named], ["named", "--bogus"], options)).code).toBe(2);
    expect((await runOf([named], ["named"], options)).code).toBe(2);
    expect((await runOf([show], ["show", "--format", "xml"], options)).code).toBe(2);
    expect((await runOf([show], ["show"], options)).code).toBe(1);
  });
});

describe("the output format", () => {
  const rows = [{ name: "a", size: 1 }];

  it("is a table with --format table, and -f is the same flag", async () => {
    const table: Line[] = [["table", [["name", "size"], ["a", "1"]]]];
    expect((await runOf([show], ["show", "--format", "table"], { client: clientOf(rows) })).lines).toEqual(table);
    expect((await runOf([show], ["show", "-f", "table"], { client: clientOf(rows) })).lines).toEqual(table);
  });

  it("comes from the metadata of the command, and a flag goes before it", async () => {
    const listed = command(["show"], z.object({}), { output: "table" });
    expect((await runOf([listed], ["show"], { client: clientOf(rows) })).lines).toEqual([["table", [["name", "size"], ["a", "1"]]]]);
    expect((await runOf([listed], ["show", "--json"], { client: clientOf(rows) })).lines).toEqual([["info", JSON.stringify(rows, null, 2)]]);
  });

  it("is an error for a name that is no format, and the command does not start", async () => {
    const run = await runOf([show], ["show", "--format", "xml"], { client: clientOf("started") });
    expect(run.lines).toEqual([["error", "Invalid format: xml. Valid formats: text, json, table, streaming"]]);
  });

  it("has a spinner for streaming: it stops at the first item, and its end is the end of the command", async () => {
    const streaming = ["show", "--format", "streaming"];
    const good = await runOf([show], streaming, { client: clientOf("a", "b") });
    expect(good.lines).toEqual([["spin", "Running show..."], ["spin.stop", undefined], ["info", "a"], ["info", "b"], ["spin.succeed", "show complete"]]);
    const bad = await runOf([show], streaming, { client: clientOf({ exitCode: 1, output: "red" }) });
    expect(bad.lines).toContainEqual(["spin.fail", "show failed"]);
    expect(bad.code).toBe(1);
  });
});

describe("the questions", () => {
  const TERMINAL: Terminal = { stdinIsTTY: true, stdoutIsTTY: true, env: {} };
  const greet = command(["greet"], z.object({ name: z.string() }));

  it.each<[name: string, meta: CLIMeta, env: Record<string, string>]>([
    ["when CI is set", {}, { CI: "true" }],
    ["with interactive: false", { interactive: false }, {}],
  ])("do not come %s: the missing argument is an error", async (_name, meta, env) => {
    let asked = 0;
    const quiet = command(["greet"], z.object({ name: z.string() }), meta);
    const run = await runOf([quiet], ["greet"], {
      terminal: { ...TERMINAL, env },
      ask: async () => {
        asked++;
        return { value: "kay" };
      },
    });
    expect(asked).toBe(0);
    expect(run.code).toBe(1);
  });

  it("stop the command with exit code 1 when the person cancels", async () => {
    let started = false;
    const client: CliClient = {
      call: async () => {
        started = true;
      },
    };
    const run = await runOf([greet], ["greet"], { terminal: TERMINAL, ask: async () => ({ cancelled: true }), client });
    expect(run).toEqual({ code: 1, lines: [["error", "Cancelled"]] });
    expect(started).toBe(false);
  });
});

describe("the stop signal", () => {
  it.each(["stream", "call"] as const)("reaches the %s of the client", async (kind) => {
    const { signal } = new AbortController();
    const signals: unknown[] = [];
    const client: CliClient =
      kind === "stream"
        ? {
            async *stream(_method, _payload, options) {
              signals.push(options?.signal);
            },
          }
        : { call: async (_method, _payload, options) => void signals.push(options?.signal) };
    await runOf([show], ["show"], { client }, { signal });
    expect(signals).toHaveLength(1);
    expect(signals[0]).toBe(signal);
  });

  it("reaches a command of this process", async () => {
    const stop = new AbortController();
    stop.abort(new Error("the person stops"));
    const run = await runOf([show], ["show"], {}, { signal: stop.signal });
    expect(run.code).toBe(1);
  });
});

describe("a wrong input", () => {
  it("has each problem of the schema on its own line", async () => {
    const made = command(["make"], z.object({ name: z.string().min(2, "too short"), size: z.number().max(3, "too large") }));
    const run = await runOf([made], ["make", "--name", "a", "--size", "9"]);
    expect(run.code).toBe(1);
    expect(run.lines[0]).toEqual(["error", "Invalid input for tool make:\n  name: too short\n  size: too large"]);
  });
});
