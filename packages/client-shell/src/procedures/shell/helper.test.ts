/**
 * shell.run, shell.exec and shell.stream use the command helpers (roadmap 2.2): the timeout and
 * the signal kill the whole process tree (deep dive WRP-10), shell.exec writes its `stdin` input,
 * and shell.stream holds a fast program back while the reader is slow (deep dive WRP-9).
 */

import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client, LocalTransport, PROCEDURE_REGISTRY } from "@procedures/client";
import "../../register.js";
import type { ShellRunOutput, ShellExecOutput, ShellStreamItem } from "../../types.js";
import { alive, settled, tempFolder, until } from "../../../test/support.js";

const client = new Client(new LocalTransport({ registry: PROCEDURE_REGISTRY }));

async function gone(pid: number): Promise<boolean> {
  expect(pid).toBeGreaterThan(0);
  return until(() => !alive(pid));
}

/**
 * A program that starts a grandchild that runs for ever, prints the grandchild's pid, then waits.
 * On Windows, Node puts a child in a job object that ends it with its parent. A program such as
 * cmd.exe does not, so the grandchild starts detached (outside the job) to show that case.
 */
const PARENT_OF_SLEEPER = [
  "const { spawn } = require('node:child_process');",
  "const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', detached: process.platform === 'win32' });",
  "console.log(child.pid);",
  "setInterval(() => {}, 1000);",
].join("");

describe("shell.run", () => {
  it("kills the grandchildren at the timeout", async () => {
    const result = await client.call<unknown, ShellRunOutput>({ service: "shell", operation: "run" }, {
      command: process.execPath,
      args: ["-e", PARENT_OF_SLEEPER],
      timeout: 1500,
    });
    expect(result.success).toBe(false);
    expect(result.signal).toBe("SIGTERM");
    expect(await gone(Number(result.stdout.trim()))).toBe(true);
  }, 20_000);

  it("ends the command when the signal of the call aborts", async () => {
    const controller = new AbortController();
    const ready = join(tempFolder("shell-run-"), "ready");
    const call = client.call<unknown, ShellRunOutput>(
      { service: "shell", operation: "run" },
      { command: process.execPath, args: ["-e", `require('node:fs').writeFileSync(${JSON.stringify(ready)}, String(process.pid)); setInterval(() => {}, 1000)`] },
      { signal: controller.signal },
    );
    const pidOf = (): number => (existsSync(ready) ? Number(readFileSync(ready, "utf8")) : 0);
    expect(await until(() => pidOf() > 0, 10_000)).toBe(true);
    const pid = pidOf();
    controller.abort();
    await expect(call).rejects.toMatchObject({ code: "ABORTED" });
    expect(await gone(pid)).toBe(true);
  }, 20_000);
});

describe("the stdin of shell.run", () => {
  it("writes the text to the program, and is empty without it", async () => {
    const script = "let s = ''; process.stdin.on('data', (d) => (s += d)); process.stdin.on('end', () => process.stdout.write('[' + s + ']'))";
    const run = (input: object) => client.call<unknown, ShellRunOutput>({ service: "shell", operation: "run" }, { command: process.execPath, args: ["-e", script], timeout: 10_000, ...input });
    expect((await run({ stdin: "a\nb" })).stdout).toBe("[a\nb]");
    expect((await run({})).stdout).toBe("[]");
  }, 20_000);
});

describe("shell.exec", () => {
  it("writes the stdin input to the command", async () => {
    const script = "let s = ''; process.stdin.on('data', (d) => (s += d)); process.stdin.on('end', () => process.stdout.write('[' + s + ']'))";
    const result = await client.call<unknown, ShellExecOutput>({ service: "shell", operation: "exec" }, {
      command: `"${process.execPath}" -e "${script}"`,
      stdin: "piped",
      timeout: 10_000,
    });
    expect(result.stdout).toBe("[piped]");
    expect(result.success).toBe(true);
  }, 20_000);

  it("kills the grandchildren at the timeout", async () => {
    const result = await client.call<unknown, ShellExecOutput>({ service: "shell", operation: "exec" }, {
      // The script has no double quote and no "$", so both cmd.exe and sh pass it as it is
      command: `"${process.execPath}" -e "${PARENT_OF_SLEEPER}"`,
      timeout: 1500,
    });
    expect(result.success).toBe(false);
    expect(await gone(Number(result.stdout.trim()))).toBe(true);
  }, 20_000);
});

describe("shell.stream", () => {
  it("holds back a program that writes faster than the reader reads", async () => {
    const folder = tempFolder("shell-stream-");
    const marker = join(folder, "done");
    const progress = join(folder, "progress");
    const script = [
      "let i = 0;",
      "function go() {",
      "  while (i < 200000) {",
      "    const ok = process.stdout.write('x'.repeat(40) + ' ' + i + '\\n'); i++;",
      `    if (!ok) { require('node:fs').writeFileSync(${JSON.stringify(progress)}, String(i)); process.stdout.once('drain', go); return; }`,
      "  }",
      `  require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'done');`,
      "}",
      "go();",
    ].join("\n");
    let read = 0;
    for await (const item of client.stream<unknown, ShellStreamItem>(
      { service: "shell", operation: "stream" },
      { command: process.execPath, args: ["-e", script] },
    )) {
      if (item.type === "stdout" && ++read === 5) break;
      // The program writes its progress at each full pipe: it stops when the pipe stays full
      if (read === 1) await settled(() => (existsSync(progress) ? Number(readFileSync(progress, "utf8")) : 0));
    }
    expect(existsSync(marker)).toBe(false);
  }, 20_000);
});
