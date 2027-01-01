/**
 * The three command forms read one supervisor (`supervise.ts`), so each condition below has the same end in each form: a
 * failed start, a missing working folder, an input that fails and an abort. Before, each form had its own copy of the steps.
 *
 * The programs are real. The tests need a POSIX shell.
 */

import { getEventListeners } from "node:events";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Writable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { didNotStart, execProgram, NO_FOLDER_CODE, runCommand, streamCommand, type CommandOutcome, type CommandStreamItem, type ExecProgramError } from "./index.js";

const POSIX = process.platform !== "win32";

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "shell-supervise-"));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

interface Call {
  cwd?: string;
  input?: string;
  signal?: AbortSignal;
  timeout?: number;
}

interface End extends CommandOutcome {
  stdout: string;
  success: boolean;
}

/** This function gives the end of a form that throws. */
const thrown = (error: unknown): End => ({ error: (error as Error).message, errorCode: (error as { code?: string }).code, stdout: "", success: false });

const forms: ReadonlyArray<{ form: string; start: (command: string, args: string[], call?: Call) => Promise<End> }> = [
  { form: "runCommand", start: (command, args, call) => runCommand(command, { args, ...call }) },
  {
    form: "streamCommand",
    async start(command, args, call) {
      const items: CommandStreamItem[] = [];
      try {
        for await (const item of streamCommand(command, { args, ...call })) items.push(item);
      } catch (error) {
        return thrown(error);
      }
      const exit = items.at(-1) as Extract<CommandStreamItem, { type: "exit" }>;
      return { ...exit, stdout: items.map((item) => (item.type === "stdout" ? `${item.line}\n` : "")).join(""), success: exit.exitCode === 0 };
    },
  },
  {
    form: "execProgram",
    start: (command, args, call) =>
      execProgram(command, args, call).then(
        ({ stdout }) => ({ stdout, success: true }),
        (error: ExecProgramError) => thrown(error),
      ),
  },
];

describe.skipIf(!POSIX).each(forms)("the start and the input of $form", ({ start }) => {
  it("tells a program that is not there", async () => {
    const end = await start("no-such-program-of-the-tests", []);
    expect(end).toMatchObject({ error: "spawn no-such-program-of-the-tests ENOENT", errorCode: "ENOENT", success: false });
  });

  it("tells a working folder that is not there, and does not blame the program", async () => {
    const cwd = join(folder, "gone");
    const end = await start("sh", ["-c", "exit 0"], { cwd });
    expect(end).toMatchObject({ error: "The working folder does not exist, or it is no folder", errorCode: NO_FOLDER_CODE, success: false });
  });

  it("tells a working folder that is a file, or that is below a file", async () => {
    const file = join(folder, "file");
    writeFileSync(file, "");
    for (const cwd of [file, join(file, "below")]) {
      const end = await start("sh", ["-c", "exit 0"], { cwd });
      expect(end, cwd).toMatchObject({ errorCode: NO_FOLDER_CODE, success: false });
    }
  });

  it("gives an error that spawn throws as a failed start", async () => {
    expect(await start("sh", ["-c", "a\0b"])).toMatchObject({ errorCode: "ERR_INVALID_ARG_VALUE", success: false });
    expect(await start("", [])).toMatchObject({ errorCode: "ERR_INVALID_ARG_VALUE", success: false });
    // One argument of Linux has at most 128 KiB
    if (process.platform === "linux") expect(await start("sh", ["-c", "exit 0", "x".repeat(256 * 1024)])).toMatchObject({ errorCode: "E2BIG", success: false });
  });

  it("gives the end of a program that closes its stdin before it reads the input", async () => {
    expect(await start("sh", ["-c", "exec 0<&-; echo done"], { input: "x".repeat(4 * 1024 * 1024) })).toMatchObject({ stdout: "done\n", success: true });
  });

  it("leaves no listener at the signal of the caller after many commands", async () => {
    const { signal } = new AbortController();
    for (let call = 0; call < 20; call++) await start("sh", ["-c", "exit 0"], { signal, timeout: 60_000 });
    await start("no-such-program-of-the-tests", [], { signal });
    expect(getEventListeners(signal, "abort")).toHaveLength(0);
  });
});

/** This function gives a stream that gives one text and then fails. */
function brokenInput(): Readable {
  let sent = false;
  return new Readable({
    read() {
      if (sent) this.destroy(new Error("the disk failed"));
      else this.push("first\n");
      sent = true;
    },
  });
}

describe.skipIf(!POSIX)("an input stream that fails", () => {
  it("ends the program of runCommand, and the result has the error", async () => {
    // Before, the stdin of cat stayed open, and the call did not settle
    const result = await runCommand("cat", { input: brokenInput() });
    expect(result).toMatchObject({ success: false, inputError: "the disk failed", signal: "SIGTERM" });
    expect(didNotStart(result)).toBe(false);
  });

  it("ends the program of streamCommand, and the exit item has the error", async () => {
    const items: CommandStreamItem[] = [];
    for await (const item of streamCommand("cat", { input: brokenInput() })) items.push(item);
    expect(items.at(-1)).toMatchObject({ type: "exit", inputError: "the disk failed" });
  });

  it("is no success for a program that exits with 0 after the stop", async () => {
    const script = "trap 'exit 0' TERM; echo ready; while :; do sleep 0.02; done";
    let fail: (() => void) | undefined;
    const input = new Readable({ read: () => undefined });
    fail = () => input.destroy(new Error("the disk failed"));
    const sink = new Writable({
      write(_chunk, _encoding, done) {
        fail?.();
        done();
      },
    });
    const result = await runCommand("sh", { args: ["-c", script], input, stdoutTo: sink });
    expect(result).toMatchObject({ exitCode: 0, success: false, inputError: "the disk failed" });
  });
});

describe.skipIf(!POSIX)("the stream of stdoutTo", () => {
  it("ends also when spawn throws", async () => {
    const sink = new Writable({ write: (_chunk, _encoding, done) => done() });
    const result = await runCommand("sh", { args: ["a\0b"], stdoutTo: sink });
    expect(result).toMatchObject({ success: false, errorCode: "ERR_INVALID_ARG_VALUE" });
    expect(sink.writableFinished).toBe(true);
  });

  it("gives an error of its end in outputError", async () => {
    const sink = new Writable({ write: (_chunk, _encoding, done) => done(), final: (done) => done(new Error("the flush failed")) });
    const result = await runCommand("echo", { args: ["x"], stdoutTo: sink });
    expect(result).toMatchObject({ exitCode: 0, success: false, outputError: "the flush failed" });
  });
});

describe.skipIf(!POSIX)("the queue of streamCommand", () => {
  it("stops the read at its limit of characters, and gives each line when the reader goes on", async () => {
    const LINE = 256 * 1024;
    const LINES = 40;
    const count = join(folder, "count");
    const script = `const fs = require("node:fs"); for (let n = 1; n <= ${LINES}; n++) { fs.writeSync(1, "x".repeat(${LINE - 1}) + "\\n"); fs.writeFileSync(process.argv[1], String(n)); }`;
    const lines: number[] = [];
    let written = 0;
    for await (const item of streamCommand(process.execPath, { args: ["-e", script, count], highWaterLength: 4 * LINE })) {
      if (item.type !== "stdout") continue;
      lines.push(item.line.length);
      if (lines.length > 1) continue;
      // The reader waits. The program goes on until the queue and the pipes are full.
      for (let same = 0; same < 10; ) {
        await new Promise((resolve) => setTimeout(resolve, 20));
        const now = Number(readFileSync(count, { encoding: "utf8", flag: "a+" }) || 0);
        same = now === written && now > 0 ? same + 1 : 0;
        written = now;
      }
    }
    expect(written).toBeLessThan(20);
    expect(lines).toEqual(Array.from({ length: LINES }, () => LINE - 1));
  }, 30_000);

  it.each([Number.NaN, 0, -1])("refuses the limit of characters %d", async (highWaterLength) => {
    await expect(streamCommand("echo", { args: ["x"], highWaterLength }).next()).rejects.toThrow("The option highWaterLength is");
  });

  it("gives each line when the limit of lines is NaN and the limit of characters stops the read", async () => {
    let lines = 0;
    for await (const item of streamCommand("seq", { args: ["5000"], highWaterMark: Number.NaN, highWaterLength: 100 })) if (item.type === "stdout") lines++;
    expect(lines).toBe(5000);
  }, 10_000);
});
