/**
 * The end of a host at a signal. Each host is a real process that loads the source, so these tests need no build.
 *
 * A host ends at SIGTERM also when it has two copies of the package, or when it has the package `signal-exit`. Before, each
 * handler took the other one as the owner of the signal. No handler acted, and the host did not end.
 */

import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SOURCE_HOST } from "../../test/support.js";

const source = (module: string): string => new URL(`./${module}.ts`, import.meta.url).href;
const COPY = JSON.stringify(source("tree-kill"));

const hosts: ChildProcess[] = [];
const sleepers: number[] = [];
const folders: string[] = [];

afterEach(() => {
  for (const host of hosts.splice(0)) host.kill("SIGKILL");
  for (const pid of sleepers.splice(0)) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // The program ended
    }
  }
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function until(what: string, check: () => boolean): Promise<void> {
  const end = Date.now() + 10_000;
  while (!check()) {
    if (Date.now() > end) throw new Error(`not in 10 s: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** This function starts a host with a script. It gives the host after the script wrote the process ids of its programs. */
async function startHost(script: string): Promise<{ host: ChildProcess; pids: number[] }> {
  const host = spawn(process.execPath, [...SOURCE_HOST, script], { stdio: ["ignore", "pipe", "inherit"] });
  hosts.push(host);
  let text = "";
  host.stdout.on("data", (chunk: Buffer) => (text += chunk.toString()));
  await until("the host is ready", () => text.includes("\n"));
  const pids = text.trim().split(" ").map(Number);
  sleepers.push(...pids);
  return { host, pids };
}

/** The handler of `signal-exit` 4, in short: it acts only when each handler of the signal is its own. */
const SIGNAL_EXIT = `
const emitter = { count: 1 };
Object.defineProperty(globalThis, Symbol.for("signal-exit emitter"), { value: emitter });
const onTerm = () => {
  if (process.listeners("SIGTERM").length !== emitter.count) return;
  process.off("SIGTERM", onTerm);
  process.kill(process.pid, "SIGTERM");
};
process.on("SIGTERM", onTerm);
`;

const SLEEPER = `
import { spawn } from "node:child_process";
const sleeper = (copy) => {
  const child = spawn("sleep", ["60"], { detached: true, stdio: "ignore" });
  copy.track(child);
  return child.pid;
};
`;

describe.skipIf(process.platform === "win32")("a host with live programs at SIGTERM", () => {
  it.each([
    ["one copy of the package", `console.log(sleeper(await import(${COPY})));`, 1],
    ["two copies of the package", `console.log(sleeper(await import(${COPY})), sleeper(await import(${COPY} + "?copy=2")));`, 2],
    ["the package signal-exit", `${SIGNAL_EXIT} console.log(sleeper(await import(${COPY})));`, 1],
  ])("ends with %s, and its programs end too", async (_name, script, count) => {
    const { host, pids } = await startHost(SLEEPER + script);
    expect(pids).toHaveLength(count);
    host.kill("SIGTERM");
    await until("the host ends", () => host.exitCode !== null || host.signalCode !== null);
    expect(host.signalCode).toBe("SIGTERM");
    await until("the programs end", () => !pids.some(alive));
  }, 30_000);

  it("leaves the signal to another handler, and its programs run on", async () => {
    const { host, pids } = await startHost(`${SLEEPER} process.on("SIGTERM", () => console.log("owned")); console.log(sleeper(await import(${COPY})));`);
    let text = "";
    host.stdout!.on("data", (chunk: Buffer) => (text += chunk.toString()));
    host.kill("SIGTERM");
    await until("the handler runs", () => text.includes("owned"));
    expect(pids.every(alive)).toBe(true);
    expect(host.exitCode).toBeNull();
  }, 30_000);
});

describe.skipIf(process.platform === "win32")("a host with no free file descriptor", () => {
  it("gets a failed start from each form, and it does not end", async () => {
    const folder = mkdtempSync(join(tmpdir(), "shell-descriptors-"));
    folders.push(folder);
    const script = join(folder, "host.mjs");
    writeFileSync(
      script,
      `
import { closeSync, openSync } from "node:fs";
import { execProgram, ProcessRegistry, runCommand, streamCommand } from ${JSON.stringify(source("index"))};
const registry = new ProcessRegistry();
const open = [];
try {
  for (;;) open.push(openSync("/dev/null", "r"));
} catch {
  // No descriptor is free now
}
const stream = async () => {
  for await (const item of streamCommand("sh", { args: ["-c", "exit 0"] })) return item;
};
const code = (call) => call.then((end) => end?.errorCode ?? "no error", (error) => error.code);
const codes = [await code(runCommand("sh", { args: ["-c", "exit 0"] })), await code(stream()), await code(execProgram("sh", ["-c", "exit 0"]))];
const { id } = registry.start("sh", { args: ["-c", "exit 0"] });
codes.push((await registry.exited(id)).status);
for (const fd of open) closeSync(fd);
console.log(codes.join(" "));
`,
    );
    const host = spawn("sh", ["-c", 'ulimit -n 128; exec "$0" "$@"', process.execPath, ...SOURCE_HOST.slice(0, 2), script], { stdio: ["ignore", "pipe", "pipe"] });
    hosts.push(host);
    let text = "";
    for (const stream of [host.stdout, host.stderr]) stream.on("data", (chunk: Buffer) => (text += chunk.toString()));
    await new Promise((resolve) => host.once("close", resolve));
    expect(text.trim()).toBe("EMFILE EMFILE EMFILE error");
  }, 30_000);
});
