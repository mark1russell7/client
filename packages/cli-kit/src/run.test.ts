/** The steps of a run: the global flags, `--data`, the validation, the client, the abort and the problems. */

import { describe, expect, it, vi } from "vitest";
import * as z from "zod";
import { fakeCli, procedure, TERMINAL } from "../test/fakes.js";
import type { ParseProblem } from "./args.js";
import type { CliClient, ProcedureCliOptions } from "./cli.js";

const copy = procedure(["copy"], z.object({ from: z.string(), dryRun: z.boolean().optional(), mode: z.enum(["fast", "safe"]).optional() }), { description: "Copy a file", args: ["from"] }, () => "done");

/** One run of the program: the exit code, the outputs and the problems. */
async function run(argv: string[], options: Partial<ProcedureCliOptions> = {}, signal?: AbortSignal) {
  const problems: ParseProblem[] = [];
  const { program, out, err } = fakeCli({ procedures: [copy], usageExitCode: 2, onProblems: (list) => problems.push(...list), ...options });
  const code = await program.run(argv, { signal });
  return { code, out, err, codes: problems.map((problem) => problem.code) };
}

describe("the global flags", () => {
  it("gives the letter of a standard flag to a flag of the program", async () => {
    const globals = [{ long: "file", short: "f", takesValue: true, description: "The file" }];
    const seen: unknown[] = [];
    const client = (given: Record<string, unknown>) => {
      seen.push(given["file"], given["format"]);
      return { call: async () => "done" };
    };
    expect(await run(["-f", "x.txt", "copy", "a"], { globals, client })).toMatchObject({ code: 0, out: ["done"] });
    expect(seen).toEqual(["x.txt", undefined]);
    const { out } = await run(["copy", "--help"], { globals });
    expect(out.join("\n")).toContain("-f, --file");
    expect(out.join("\n")).not.toContain("-f, --format");
  });

  it("keeps the meaning of a standard flag that the program replaces", async () => {
    const globals = [{ long: "format", short: "o", takesValue: true, description: "The format of the report" }];
    expect(await run(["copy", "a", "-o", "json"], { globals })).toMatchObject({ code: 0, out: ['"done"'] });
    expect(await run(["copy", "a", "--format", "github"], { globals })).toMatchObject({ code: 2, codes: ["BAD_FORMAT"] });
  });

  it("shows the help for --version in a program without a version", async () => {
    const program = await run(["--version"], { version: undefined });
    expect(program.out.join("\n")).toContain("Commands:");
    const command = await run(["copy", "a", "--version"], { version: undefined });
    expect(command).toMatchObject({ code: 0 });
    expect(command.out.join("\n")).toContain("Usage: tool copy <from> [options]");
    expect(await run(["copy", "a", "--version"])).toMatchObject({ code: 0, out: ["tool v1.2.3"] });
  });

  it("names files in the help of --data only when the program reads files", async () => {
    expect((await run(["copy", "--help"])).out.join("\n")).toContain("or @<file>");
    expect((await run(["copy", "--help"], { readFile: false })).out.join("\n")).not.toContain("@<file>");
  });
});

describe("a wrong command line", () => {
  it("gives each problem as a record, writes nothing to stdout and uses the usage exit code", async () => {
    const readFile = (path: string): string => {
      if (path === "list.json") return "[]";
      throw new Error("not found");
    };
    const cases: [string[], string][] = [
      [["nope"], "UNKNOWN_COMMAND"],
      [["copy", "a", "--bogus"], "UNKNOWN_FLAG"],
      [["copy", "a", "--format=xml"], "BAD_FORMAT"],
      [["copy", "a", "--data={"], "BAD_DATA"],
      [["copy", "a", "--data=@no.json"], "BAD_DATA"],
      [["copy", "a", "--data=@list.json"], "BAD_DATA"],
      [["copy"], "INVALID_INPUT"],
      [["copy", "a", "--mode=slow"], "INVALID_INPUT"],
    ];
    for (const [argv, code] of cases) {
      const result = await run(argv, { readFile });
      expect({ argv, ...result, err: result.err.length > 0 }).toEqual({ argv, code: 2, out: [], err: true, codes: [code] });
    }
  });

  it("names the flag and the argument, not the field", async () => {
    const schema = z.object({ target: z.string(), maxSize: z.union([z.number(), z.enum(["auto"])]), retryCount: z.number().max(3).optional() });
    const procedures = [procedure(["copy"], schema, { args: ["target"] })];
    const { err } = await run(["copy", "--max-size=big", "--retry-count=9"], { procedures });
    expect(err[0]).toMatch(/\n {2}target: /);
    expect(err[0]).toMatch(/\n {2}--max-size: .*\(needs number\|auto\)/);
    expect(err[0]).toMatch(/\n {2}--retry-count: /);
  });

  it("uses the usage exit code when the client refuses the input of a description", async () => {
    const refusal = Object.assign(new Error("id: too short"), { code: "VALIDATION_ERROR" });
    const call = async () => {
      throw refusal;
    };
    const description = { path: ["copy"], metadata: {}, fields: [] };
    expect(await run(["copy"], { procedures: [description], client: { call } })).toMatchObject({ code: 2, codes: ["INVALID_INPUT"] });
    // This program checked the input, so the error comes from a call inside the command
    expect(await run(["copy", "a"], { client: { call } })).toMatchObject({ code: 1, codes: [], err: ["Error: id: too short"] });
  });

  it("checks the list of an enum for a description without a schema", async () => {
    const input = { type: "object", properties: { mode: { enum: ["fast", "safe"] }, both: { anyOf: [{ type: "string" }, { type: "null" }] } }, required: ["mode"] };
    const client = { call: async () => "done" };
    const procedures = [{ path: ["copy"], metadata: {}, input }];
    expect(await run(["copy", "--mode=slow"], { procedures, client })).toMatchObject({ code: 2, codes: ["INVALID_INPUT"] });
    expect(await run(["copy"], { procedures, client })).toMatchObject({ code: 2, codes: ["INVALID_INPUT"] });
    expect(await run(["copy", "--mode=safe", '--data={"both":null}'], { procedures, client })).toMatchObject({ code: 0, out: ["done"] });
  });
});

describe("the input", () => {
  it("passes a schema with an async check", async () => {
    const schema = z.object({ id: z.string().refine(async (id) => id !== "taken", "is taken") });
    const procedures = [procedure(["add"], schema, { args: ["id"] }, () => "added")];
    // The client of this process validates the input one more time, so this test gives its own
    const client = { call: async () => "added" };
    expect(await run(["add", "free"], { procedures, client })).toMatchObject({ code: 0, out: ["added"] });
    expect(await run(["add", "taken"], { procedures, client })).toMatchObject({ code: 2, codes: ["INVALID_INPUT"] });
  });

  it("reads a file with a byte order mark", async () => {
    const readFile = () => '\uFEFF{"from":"a"}';
    expect(await run(["copy", "--data=@in.json"], { readFile })).toMatchObject({ code: 0, out: ["done"], err: [] });
  });

  it("warns for a key of --data that the command does not have", async () => {
    expect(await run(["copy", '--data={"from":"a","dryrun":true}'])).toMatchObject({ code: 0, err: ['--data: the command has no field "dryrun"'] });
    const open = [procedure(["copy"], z.looseObject({ from: z.string() }), {}, () => "done")];
    expect(await run(["copy", '--data={"from":"a","more":1}'], { procedures: open })).toMatchObject({ code: 0, err: [] });
  });

  it("asks three times for a wrong answer", async () => {
    const procedures = [procedure(["wait"], z.object({ seconds: z.number() }), {}, ({ seconds }: { seconds: number }) => `waited ${String(seconds)}`)];
    const asker = (answers: string[]) => async () => ({ value: answers.shift() });
    expect(await run(["wait"], { procedures, terminal: TERMINAL, ask: asker(["x", "y", "5"]) })).toMatchObject({
      code: 0,
      out: ["waited 5"],
      err: ['seconds needs a number, not "x"', 'seconds needs a number, not "y"'],
    });
    expect(await run(["wait"], { procedures, terminal: TERMINAL, ask: asker(["x", "y", "z", "5"]) })).toMatchObject({ code: 2, codes: ["INVALID_INPUT"] });
  });
});

describe("the client", () => {
  it("is closed after the run when the function made it, also after an error", async () => {
    const closed: string[] = [];
    const call = async () => "done";
    const close = () => void closed.push("close");
    expect(await run(["copy", "a"], { client: () => ({ call, close }) })).toMatchObject({ code: 0 });
    const disposable = { call, close, [Symbol.asyncDispose]: async () => void closed.push("dispose") };
    expect(await run(["copy", "a"], { client: () => disposable })).toMatchObject({ code: 0 });
    const broken = { call: () => Promise.reject(new Error("lost")), close };
    expect(await run(["copy", "a"], { client: () => broken })).toMatchObject({ code: 1, err: ["Error: lost"] });
    expect(closed).toEqual(["close", "dispose", "close"]);
  });

  it("stays open when the option gives it as a value", async () => {
    const close = () => {
      throw new Error("closed");
    };
    expect(await run(["copy", "a"], { client: { call: async () => "done", close } })).toMatchObject({ code: 0, err: [] });
  });

  it("is closed when it comes after the abort", async () => {
    const abort = new AbortController();
    const closed: string[] = [];
    let give = (_client: CliClient): void => undefined;
    const client = () => new Promise<CliClient>((resolve) => { give = resolve; });
    const running = run(["copy", "a"], { client }, abort.signal);
    await vi.waitFor(() => expect(String(give)).toContain("native code"));
    abort.abort(new Error("stop"));
    expect(await running).toMatchObject({ code: 1, out: [] });
    give({ call: async () => "done", close: () => void closed.push("close") });
    await vi.waitFor(() => expect(closed).toEqual(["close"]));
  });

  it("gives a warning when it does not close", async () => {
    const close = () => {
      throw new Error("stuck");
    };
    expect(await run(["copy", "a"], { client: () => ({ call: async () => "done", close }) })).toMatchObject({ code: 0, err: ["The client did not close: stuck"] });
  });
});

describe("an abort", () => {
  it("ends each wait before the call", async () => {
    const never = () => new Promise<never>(() => {});
    const cases: Partial<ProcedureCliOptions>[] = [{ procedures: never }, { terminal: TERMINAL, ask: never }, { client: never }];
    for (const options of cases) {
      const abort = new AbortController();
      const argv = options.ask ? ["copy"] : ["copy", "a"];
      const wait = run(argv, options, abort.signal);
      setTimeout(() => abort.abort(new Error("stopped by the person")), 5);
      expect(await wait).toMatchObject({ code: 1, err: ["Error: stopped by the person"] });
    }
  });
});
