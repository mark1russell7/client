/**
 * The schemas of the procedures: the root entry exports each of them, the lists of reasons are complete, and the inputs
 * have their limits.
 */

import { describe, expect, it } from "vitest";
import { Client, createRegistry, LocalTransport } from "@procedures/client";
import * as root from "../../index.js";
import { shellModule } from "../../module.js";
import type { ShellRunOutput, ShellStreamItem } from "../../types.js";

const client = new Client(new LocalTransport({ registry: createRegistry(shellModule) }));
const PRINT_ENV = ["-e", "console.log(JSON.stringify([process.env.SHELL_TEST_HOST ?? null, process.env.SHELL_TEST_OWN ?? null]))"];

describe("the schemas of the shell procedures", () => {
  it("are exports of the root entry, the input and the output of each procedure", () => {
    const exported = new Set<unknown>(Object.values(root));
    expect(shellModule.procedures.length).toBeGreaterThan(7);
    for (const { path, input, output } of shellModule.procedures) {
      expect(exported.has(input), `the input of ${path.join(".")}`).toBe(true);
      expect(exported.has(output), `the output of ${path.join(".")}`).toBe(true);
    }
  });

  it("refuse a command text over the limit in each reader", () => {
    const long = "x".repeat(root.MAX_COMMAND_TEXT + 1);
    for (const schema of [root.ShellParseInputSchema, root.ShellEstimateInputSchema, root.ShellWordsInputSchema]) {
      expect(schema.safeParse({ command: long, program: "git" }).success).toBe(false);
      expect(schema.safeParse({ command: long.slice(1), program: "git" }).success).toBe(true);
    }
  });
});

describe("the environment of a program", () => {
  const env = { SHELL_TEST_OWN: "own" };

  it("has no variable of the host with inheritEnv false", async () => {
    process.env["SHELL_TEST_HOST"] = "host";
    try {
      const run = (input: object) => client.call<unknown, ShellRunOutput>({ service: "shell", operation: "run" }, { command: process.execPath, args: PRINT_ENV, env, ...input });
      expect(JSON.parse((await run({})).stdout)).toEqual(["host", "own"]);
      expect(JSON.parse((await run({ inheritEnv: false })).stdout)).toEqual([null, "own"]);
      const exec = await client.call<unknown, ShellRunOutput>({ service: "shell", operation: "exec" }, { command: `"${process.execPath}" -p "typeof process.env.SHELL_TEST_HOST"`, inheritEnv: false });
      expect(exec.stdout.trim()).toBe("undefined");
      const items: ShellStreamItem[] = [];
      for await (const item of client.stream<unknown, ShellStreamItem>({ service: "shell", operation: "stream" }, { command: process.execPath, args: PRINT_ENV, env, inheritEnv: false })) items.push(item);
      expect(items[0]).toEqual({ type: "stdout", line: '[null,"own"]' });
    } finally {
      delete process.env["SHELL_TEST_HOST"];
    }
  }, 20_000);

  it("streams the lines of a program that reads the stdin input", async () => {
    const items: ShellStreamItem[] = [];
    for await (const item of client.stream<unknown, ShellStreamItem>({ service: "shell", operation: "stream" }, { command: process.execPath, args: ["-e", "process.stdin.pipe(process.stdout)"], stdin: "a\nb\n" })) items.push(item);
    expect(items).toMatchObject([{ line: "a" }, { line: "b" }, { type: "exit", exitCode: 0 }]);
  }, 20_000);
});

describe.skipIf(process.platform === "win32")("the output past the limit of shell.run", () => {
  it("has no note in base64, and the field truncated tells of the cut", async () => {
    const result = await client.call<unknown, ShellRunOutput>({ service: "shell", operation: "run" }, { command: "head", args: ["-c", String(64 * 1024 * 1024 + 1), "/dev/zero"], encoding: "base64" });
    expect(result.truncated).toEqual({ stdout: true, stderr: false });
    expect(result.stdout.includes("truncated")).toBe(false);
    expect(Buffer.from(result.stdout, "base64").length).toBe(64 * 1024 * 1024);
  }, 30_000);
});
