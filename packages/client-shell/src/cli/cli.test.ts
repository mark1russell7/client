/**
 * The runner of the CLI wrapper packages (`@procedures/shell/cli`) and the fake shell of their
 * tests (`@procedures/shell/testing`): no program starts.
 */

import { describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { tempFolder } from "../../test/support.js";
import { fakeShell } from "../testing.js";
import {
  answerCode,
  buildArgv,
  cliArg,
  cliToolJsonOutputSchema,
  cliToolOutputSchema,
  CliToolError,
  commandFailure,
  defineCliTool,
  execPathProgram,
  findInPath,
  nodeScript,
  parseJsonDocument,
  parseJsonOutput,
  parseNdjson,
} from "./index.js";

describe("the argument helpers", () => {
  it("read NDJSON as a list for each count of lines, and count the lines that are no JSON", () => {
    expect(parseNdjson('{"a":1}\n')).toEqual({ items: [{ a: 1 }], bad: 0 });
    expect(parseNdjson('{"a":1}\r\n\n{"a":2}\n{"a":')).toEqual({ items: [{ a: 1 }, { a: 2 }], bad: 1 });
    expect(parseNdjson("[1]\n")).toEqual({ items: [[1]], bad: 0 });
    expect(parseNdjson("")).toEqual({ items: [], bad: 0 });
  });

  it("refuse a value that starts with -", () => {
    expect(cliArg("package", "zod")).toBe("zod");
    expect(() => cliArg("package", "--global")).toThrow('Invalid package (starts with "-"): --global');
  });

  it("build the argv: path, flags, named arguments, then -- and the positional arguments", () => {
    expect(buildArgv({ path: ["snapshots"], flags: ["--json"], args: { tag: ["a", "b"], quiet: true, force: false, limit: 3 }, positional: ["-x"] })).toEqual([
      "snapshots",
      "--json",
      "--tag=a",
      "--tag=b",
      "--quiet",
      "--limit=3",
      "--",
      "-x",
    ]);
    expect(() => buildArgv({ path: [], args: { "--evil": true } })).toThrow("not a flag name");
  });

  it("read one JSON document, or NDJSON", () => {
    expect(parseJsonDocument('{"a":1}\n')).toEqual({ a: 1 });
    expect(parseJsonDocument("not json")).toBeUndefined();
    expect(parseJsonDocument("")).toBeUndefined();
    expect(parseJsonOutput('{"a":1}\n{"a":2}\n')).toEqual([{ a: 1 }, { a: 2 }]);
  });
});

describe("the output schemas", () => {
  it("name the program and keep the fields that they do not name", () => {
    const value = { exitCode: 0, stdout: "", stderr: "", success: true, duration: 1, signal: "SIGTERM" };
    expect(cliToolOutputSchema("docker").parse(value)).toEqual(value);
    expect(cliToolJsonOutputSchema("npm").parse({ ...value, data: [1] })).toMatchObject({ data: [1] });
  });
});

describe("the program lookup", () => {
  it("runs a script with this Node, and reads npm_execpath and PATH", () => {
    expect(nodeScript("/x/cli.js")).toEqual({ command: process.execPath, prefix: ["/x/cli.js"] });
    const folder = tempFolder("cli-tool-");
    const script = join(folder, "tool.cjs");
    writeFileSync(script, "");
    const saved = process.env["npm_execpath"];
    try {
      process.env["npm_execpath"] = script;
      expect(execPathProgram({ script: /tool\.cjs$/ })).toEqual(nodeScript(script));
      expect(execPathProgram({ executable: /tool\.cjs$/ })).toEqual({ command: script, prefix: [] });
      expect(execPathProgram({ script: /other\.js$/ })).toBeUndefined();
    } finally {
      if (saved === undefined) delete process.env["npm_execpath"];
      else process.env["npm_execpath"] = saved;
    }
    const path = ["", "/a", folder].join(delimiter);
    expect(findInPath((dir) => (dir === folder ? nodeScript(join(dir, "tool.cjs")) : undefined), path)).toEqual(nodeScript(script));
    expect(findInPath(() => undefined, path)).toBeUndefined();
  });
});

describe("defineCliTool", () => {
  it("runs the program with argv through shell.run, with the options that are set", async () => {
    const shell = fakeShell({ stdout: "out" });
    const tool = defineCliTool({ name: "tool", resolve: () => ({ command: "node", prefix: ["tool.js"] }) });
    expect(tool.shellInput(["apply"], { stdin: "{}" })).toEqual({ command: "node", args: ["tool.js", "apply"], stdin: "{}" });
    const result = await tool.run(["list", "x & calc"], { cwd: "/w", timeout: undefined }, { client: shell.client });
    expect(result).toMatchObject({ exitCode: 0, stdout: "out", stderr: "", success: true });
    expect(typeof result.duration).toBe("number");
    expect(shell.calls).toEqual([{ command: "node", args: ["tool.js", "list", "x & calc"], cwd: "/w" }]);
  });

  it("gives a failed result and does not throw when the program is not found", async () => {
    const shell = fakeShell();
    const tool = defineCliTool({
      name: "tool",
      resolve: () => {
        throw new Error("tool was not found");
      },
    });
    expect(await tool.run(["x"], {}, { client: shell.client })).toMatchObject({ exitCode: 1, success: false, stderr: "tool was not found" });
    expect(shell.calls).toEqual([]);
  });

  it("gives data only for output that the parser reads", async () => {
    const tool = defineCliTool({ name: "tool" });
    expect((await tool.runJson(["x"], {}, { client: fakeShell({ stdout: "[1]" }).client })).data).toEqual([1]);
    expect((await tool.runJson(["x"], {}, { client: fakeShell({ stdout: "text" }).client })).data).toBeUndefined();
    const broken = await tool.runJson(["x"], {}, { client: fakeShell({ stdout: "text" }).client }, () => {
      throw new Error("the parser of the caller");
    });
    expect(broken).toMatchObject({ success: true, stdout: "text" });
    expect(broken).not.toHaveProperty("data");
    // The fault of the function is visible. An output that is not JSON is no fault
    expect(broken.dataError).toBe("the parser of the caller");
    expect(await tool.runJson(["x"], {}, { client: fakeShell({ stdout: "text" }).client }, (text) => JSON.parse(text) as unknown)).not.toHaveProperty("dataError");
  });

  it("throws the error of the tool for a failed command and for output that is not JSON", async () => {
    class ToolError extends Error {
      readonly exitCode: number;
      readonly stderr: string;

      constructor(message: string, exitCode: number, stderr: string) {
        super(message);
        this.exitCode = exitCode;
        this.stderr = stderr;
      }
    }
    const tool = defineCliTool({ name: "tool", error: (message, exitCode, stderr) => new ToolError(message, exitCode, stderr) });
    const shell = fakeShell([{ exitCode: 4, stderr: "bad\n" }, { stdout: "not json" }, { stdout: '{"a":1}' }]);
    const ctx = { client: shell.client };
    await expect(tool.output(["pr", "list"], {}, ctx)).rejects.toMatchObject({ message: "tool pr list failed (exit 4): bad", exitCode: 4, stderr: "bad\n" });
    await expect(tool.json(["pr", "view"], {}, ctx)).rejects.toThrow(ToolError);
    expect(await tool.json(["pr", "view"], {}, ctx)).toEqual({ a: 1 });
    await expect(defineCliTool({ name: "x" }).output(["y"], {}, { client: fakeShell({ exitCode: 1 }).client })).rejects.toThrow(CliToolError);
  });
});

describe("a command that something stopped", () => {
  const tool = defineCliTool({ name: "tool" });
  // A server that ends in a clean way at its time limit: exit 0, and a part of the output
  const LATE = { exitCode: 0, stdout: "[1]", signal: "SIGTERM", timedOut: true, timeLimitMs: 50 };

  it("is no success in run, also with the exit code 0, and the result tells what stopped it", async () => {
    const ctx = { client: fakeShell(LATE).client };
    expect(await tool.run(["list"], { timeout: 50 }, ctx)).toMatchObject({ success: false, exitCode: 0, timedOut: true, timeLimitMs: 50, signal: "SIGTERM" });
  });

  it("gives no data in runJson: its output is not whole", async () => {
    const result = await tool.runJson(["list"], {}, { client: fakeShell(LATE).client });
    expect(result.success).toBe(false);
    expect("data" in result).toBe(false);
    const cut = await tool.runJson(["list"], {}, { client: fakeShell({ stdout: "[1]", truncated: { stdout: true, stderr: false } }).client });
    expect("data" in cut).toBe(false);
  });

  it.each([
    { end: LATE, words: "the time limit of 50 ms stopped it", exitCode: 1 },
    { end: { exitCode: 0, aborted: true }, words: "an abort stopped it", exitCode: 1 },
    { end: { exitCode: 1, signal: "SIGSEGV" }, words: "the signal SIGSEGV ended it", exitCode: 1 },
    { end: { exitCode: 1, error: "spawn tool ENOENT", errorCode: "ENOENT" }, words: "spawn tool ENOENT", exitCode: 1 },
    { end: { exitCode: 3 }, words: "exit 3", exitCode: 3 },
    { end: { stdout: "[1]", truncated: { stdout: true, stderr: false } }, words: "its output is longer than the limit", exitCode: 1 },
  ])("throws in output and json: $words", async ({ end, words, exitCode }) => {
    const ctx = { client: fakeShell(end).client };
    for (const call of [tool.output(["list"], {}, ctx), tool.json(["list"], {}, ctx)]) {
      const error = (await call.catch((e: unknown) => e)) as CliToolError;
      expect(error).toBeInstanceOf(CliToolError);
      expect(error.message).toContain(`tool list  failed (${words}):`);
      expect(error.exitCode).toBe(exitCode);
    }
  });

  it("gives its end to the error of the tool", async () => {
    const ctx = { client: fakeShell(LATE).client };
    await expect(tool.output([], {}, ctx)).rejects.toMatchObject({ end: { timedOut: true, timeLimitMs: 50, signal: "SIGTERM" } });
    const own = defineCliTool({ name: "own", error: (_message, _exitCode, _stderr, end) => new Error(JSON.stringify(end)) });
    await expect(own.output([], {}, ctx)).rejects.toThrow('"timedOut":true');
  });

  it("has no answer code, and its error tells the end", async () => {
    const ctx = { client: fakeShell([LATE, { exitCode: 1 }]).client };
    const stopped = await tool.call([], {}, ctx);
    expect(answerCode(stopped)).toBeUndefined();
    expect(answerCode(await tool.call([], {}, ctx))).toBe(1);
    expect(commandFailure("tool list failed", { ...stopped, stderr: "half\n" })).toMatchObject({
      message: "tool list failed (the time limit of 50 ms stopped it): half",
      exitCode: 1,
      stderr: "half\n",
      end: { timedOut: true },
    });
  });

  it("gives the error of a start in the field error of run", async () => {
    const missing = defineCliTool({ name: "tool", resolve: () => { throw Object.assign(new Error("no tool here"), { code: "ENOENT" }); } });
    expect(await missing.run([], {}, { client: fakeShell().client })).toMatchObject({ success: false, exitCode: 1, error: "no tool here", errorCode: "ENOENT" });
  });

  it("keeps each field of its end through the schema of the output", () => {
    const value = { stderr: "", success: false, duration: 1, ...LATE, aborted: true, stoppedAtLimit: true, truncated: { stdout: true, stderr: false }, error: "e", errorCode: "E" };
    expect(cliToolOutputSchema("tool").parse(value)).toEqual(value);
    expect(() => cliToolOutputSchema("tool").parse({ ...value, timedOut: "yes" })).toThrow();
  });
});

describe("fakeShell", () => {
  it("gives a stopped command no success, and exit code 1 when the test names no code", async () => {
    const shell = fakeShell({ signal: "SIGTERM", timedOut: true, timeLimitMs: 5 });
    const ended = { exitCode: 1, signal: "SIGTERM", timedOut: true, timeLimitMs: 5 };
    expect(await shell.client.call(["shell", "run"], { command: "x", args: [] })).toMatchObject({ ...ended, success: false });
    expect(await shell.client.call(["shell", "stream"], { command: "x", args: [] })).toMatchObject({ ...ended, type: "exit" });
  });

  it("takes the place of the real shell in a registry, with the rules of the real shell.run", async () => {
    const shell = fakeShell([{ stdout: "a\nb\n" }], { fallback: { exitCode: 2 } });
    const registry = createRegistry(shell.module);
    const first = await outputValue(await invokePath(["shell", "run"], { command: "git", args: ["status"] }, { registry }));
    expect(first).toMatchObject({ exitCode: 0, stdout: "a\nb\n", success: true });
    expect(shell.args()).toEqual(["status"]);
    expect(shell.calls[0]).toMatchObject({ command: "git", encoding: "utf8" });
    const second = await outputValue(await invokePath(["shell", "run"], { command: "git" }, { registry }));
    expect(second).toMatchObject({ exitCode: 2, success: false });
    await expect(invokePath(["shell", "run"], { command: "git", encoding: "no-such" }, { registry }).then((output) => outputValue(output))).rejects.toThrow();
    expect(() => shell.args(5)).toThrow("no shell.run call 5");
  });

  it("streams the lines of the result and an exit item, and refuses shell.exec", async () => {
    const shell = fakeShell({ stdout: "one\ntwo\n", stderr: "warn" });
    const items: unknown[] = [];
    for await (const item of shell.client.stream!(["shell", "stream"], { command: "docker", args: ["logs"] })) items.push(item);
    expect(items).toEqual([
      { type: "stdout", line: "one" },
      { type: "stdout", line: "two" },
      { type: "stderr", line: "warn" },
      { type: "exit", exitCode: 0, duration: 1 },
    ]);
    expect(shell.streams).toHaveLength(1);
    const registry = createRegistry(shell.module);
    await expect(invokePath(["shell", "exec"], { command: "echo x" }, { registry }).then((output) => outputValue(output))).rejects.toThrow("fakeShell");
    await expect(shell.client.call(["fs", "read"], {})).rejects.toThrow("fs.read");
  });
});
