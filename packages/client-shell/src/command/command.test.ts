/**
 * runCommand and streamCommand: the one way the wrapper packages start a program (roadmap 2.2).
 * The tests start small Node scripts, so they run the same on Windows and elsewhere.
 */

import { afterEach, describe, it, expect, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PassThrough, Readable, Writable } from "node:stream";
import { ProcessRegistry, runCommand, streamCommand, stripAnsi, type CommandStreamItem } from "./index.js";
import { alive, settled, tempFolder, until } from "../../test/support.js";

/**
 * A script that starts a grandchild that runs for ever, prints the grandchild's pid, then waits.
 * On Windows, Node puts a child in a job object that ends it with its parent. A program such as
 * cmd.exe does not, so the grandchild starts detached (outside the job) to show that case.
 */
const PARENT_OF_SLEEPER = [
  "const { spawn } = require('node:child_process');",
  "const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', detached: process.platform === 'win32' });",
  "console.log(child.pid);",
  "setInterval(() => {}, 1000);",
].join("");

/**
 * A script whose child keeps the output pipes after the script ends. The script prints the pid of
 * the child and ends at once. With `leave`, the child starts outside the group of the script (and
 * outside its job object on Windows), so no signal to the tree reaches it. The child ends after 60 s.
 */
function parentThatLeavesPipes(leave: boolean): string {
  return [
    "const { spawn } = require('node:child_process');",
    `const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: ['ignore', 'inherit', 'inherit'], detached: ${String(leave)} });`,
    "console.log(child.pid);",
    "child.unref();",
  ].join("");
}

describe("a descendant that keeps the output pipes after the first process ends", () => {
  const holders: number[] = [];
  /** This function records the pid in the first line of the output, so the test end kills it. */
  const holder = (output: string): number => {
    const pid = Number(output.trim().split(/\r?\n/)[0]);
    if (pid > 0) holders.push(pid);
    return pid;
  };
  afterEach(() => {
    for (const pid of holders.splice(0)) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {
        // The process ended
      }
    }
  });

  it("does not hold runCommand after its timeout", async () => {
    const started = Date.now();
    const result = await runCommand(process.execPath, { args: ["-e", parentThatLeavesPipes(true)], timeout: 2000 });
    expect(holder(result.stdout)).toBeGreaterThan(0);
    expect(result).toMatchObject({ timedOut: true, success: false, exitCode: 0, signal: "SIGTERM" });
    expect(Date.now() - started).toBeLessThan(10_000);
  }, 15_000);

  it("does not hold runCommand after the abort of its signal", async () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 2000);
    const started = Date.now();
    const result = await runCommand(process.execPath, { args: ["-e", parentThatLeavesPipes(true)], signal: controller.signal });
    expect(holder(result.stdout)).toBeGreaterThan(0);
    expect(result).toMatchObject({ aborted: true, success: false });
    expect(Date.now() - started).toBeLessThan(10_000);
  }, 15_000);

  it("does not hold streamCommand after its timeout", async () => {
    const items: CommandStreamItem[] = [];
    const started = Date.now();
    for await (const item of streamCommand(process.execPath, { args: ["-e", parentThatLeavesPipes(true)], timeout: 2000 })) items.push(item);
    const first = items[0];
    expect(first?.type).toBe("stdout");
    holder(first?.type === "stdout" ? first.line : "");
    expect(items.at(-1)).toMatchObject({ type: "exit", timedOut: true });
    expect(Date.now() - started).toBeLessThan(10_000);
  }, 15_000);

  it("ends the record at the stop of the registry", async () => {
    const registry = new ProcessRegistry();
    const started = registry.start(process.execPath, { args: ["-e", parentThatLeavesPipes(true)] });
    const ready = await registry.waitFor(started.id, /(\d+)/, 10_000);
    holder(ready[1] ?? "");
    // The first process ends at once, so the stop finds a record whose pipes a descendant keeps
    const pid = started.pid;
    expect(pid).toBeGreaterThan(0);
    expect(await until(() => !alive(pid))).toBe(true);
    const stopped = await registry.stop(started.id);
    expect(stopped.stopped).toBe(true);
    expect(registry.get(started.id)?.status).toBe("exited");
  }, 20_000);

  it.skipIf(process.platform === "win32")("signals the group of a first process that ended, so a descendant in the group ends", async () => {
    const result = await runCommand(process.execPath, { args: ["-e", parentThatLeavesPipes(false)], timeout: 2000 });
    const pid = holder(result.stdout);
    expect(pid).toBeGreaterThan(0);
    expect(result.timedOut).toBe(true);
    expect(await until(() => !alive(pid))).toBe(true);
  }, 15_000);
});

describe("runCommand", () => {
  it("gives stdout, stderr, the exit code and the duration", async () => {
    const result = await runCommand(process.execPath, {
      args: ["-e", "process.stdout.write('out'); process.stderr.write('err'); process.exit(3)"],
    });
    expect(result).toMatchObject({ stdout: "out", stderr: "err", exitCode: 3, success: false });
    expect(result.duration).toBeGreaterThanOrEqual(0);
  });

  it("passes each argument as it is: no shell reads it", async () => {
    const result = await runCommand(process.execPath, {
      args: ["-e", "process.stdout.write(process.argv[1])", "$(echo x) & echo y | z"],
    });
    expect(result.stdout).toBe("$(echo x) & echo y | z");
  });

  it("writes the input to stdin, and gives the program an empty stdin without it", async () => {
    const echo = "let s = ''; process.stdin.on('data', (d) => (s += d)); process.stdin.on('end', () => process.stdout.write('[' + s + ']'))";
    expect((await runCommand(process.execPath, { args: ["-e", echo], input: "hello" })).stdout).toBe("[hello]");
    // Before, stdin was an open pipe: a program that read it waited for ever
    expect((await runCommand(process.execPath, { args: ["-e", echo], timeout: 10_000 })).stdout).toBe("[]");
  });

  it("kills the whole process tree at the timeout (deep dive WRP-10)", async () => {
    const result = await runCommand(process.execPath, { args: ["-e", PARENT_OF_SLEEPER], timeout: 1500 });
    expect(result.timedOut).toBe(true);
    expect(result.success).toBe(false);
    expect(result.signal).toBe("SIGTERM");
    const grandchild = Number(result.stdout.trim());
    expect(grandchild).toBeGreaterThan(0);
    expect(await until(() => !alive(grandchild))).toBe(true);
  }, 15_000);

  it("kills the process tree when the signal aborts", async () => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 1500);
    const started = Date.now();
    const result = await runCommand(process.execPath, { args: ["-e", PARENT_OF_SLEEPER], signal: controller.signal });
    expect(result.aborted).toBe(true);
    expect(Date.now() - started).toBeLessThan(10_000);
    const grandchild = Number(result.stdout.trim());
    expect(grandchild).toBeGreaterThan(0);
    expect(await until(() => !alive(grandchild))).toBe(true);
  }, 15_000);

  it("does not start a program when the signal has already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const marker = join(tempFolder("run-command-"), "ran");
    const result = await runCommand(process.execPath, {
      args: ["-e", `require('node:fs').writeFileSync(${JSON.stringify(marker)}, '')`],
      signal: controller.signal,
    });
    expect(result.aborted).toBe(true);
    expect(existsSync(marker)).toBe(false);
  });

  it("keeps the head of a large output, or its tail", async () => {
    const script = "for (let i = 0; i < 1000; i++) console.log('line ' + i)";
    const head = await runCommand(process.execPath, { args: ["-e", script], maxOutputBytes: 100 });
    expect(head.truncated).toEqual({ stdout: true, stderr: false });
    expect(head.stdout.startsWith("line 0\n")).toBe(true);
    expect(head.stdout).not.toContain("line 999");

    const tail = await runCommand(process.execPath, { args: ["-e", script], maxOutputBytes: 100, keep: "tail" });
    expect(tail.truncated).toEqual({ stdout: true, stderr: false });
    expect(tail.stdout.endsWith("line 999\n")).toBe(true);
    expect(tail.stdout).not.toContain("line 0\n");
  });

  /** This function gives a stream that keeps each chunk that it gets. */
  function keeper(): { sink: Writable; bytes: () => Buffer } {
    const chunks: Buffer[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _encoding, done) {
        chunks.push(chunk);
        done();
      },
    });
    return { sink, bytes: () => Buffer.concat(chunks) };
  }

  it("gives each byte of stdout to the stream of stdoutTo, and ends the stream", async () => {
    // Each byte value, 4096 times: 1 MiB in 16 writes. A decode as text changes some of these bytes.
    const script = "const b = Buffer.alloc(65536); for (let i = 0; i < b.length; i++) b[i] = i % 256; for (let n = 0; n < 16; n++) process.stdout.write(b)";
    const { sink, bytes } = keeper();
    const result = await runCommand(process.execPath, { args: ["-e", script], stdoutTo: sink });
    expect(result.success).toBe(true);
    expect(result.stdout).toBe("");
    expect(result.truncated).toBeUndefined();
    expect(sink.writableFinished).toBe(true);
    const got = bytes();
    expect(got.length).toBe(16 * 65536);
    expect(got.every((value, index) => value === index % 256)).toBe(true);
  }, 20_000);

  it("does not read the pipe while the stream of stdoutTo is full, so the program waits", async () => {
    const marker = join(tempFolder("run-command-"), "done");
    // The script writes 16 MiB and respects back-pressure: it writes the marker only when the pipe took all the data
    const script = [
      "const b = Buffer.alloc(65536, 120); let n = 0;",
      "function go() {",
      "  while (n < 256) { n++; if (!process.stdout.write(b)) { process.stdout.once('drain', go); return; } }",
      `  require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'done');`,
      "}",
      "go();",
    ].join("\n");
    // The first write callback of the stream, held until the test lets it go
    const gate: { held?: () => void; holding: boolean } = { holding: true };
    let got = 0;
    const sink = new Writable({
      highWaterMark: 65536,
      write(chunk: Buffer, _encoding, done) {
        got += chunk.length;
        if (gate.holding && gate.held === undefined) gate.held = done;
        else done();
      },
    });
    const run = runCommand(process.execPath, { args: ["-e", script], stdoutTo: sink, maxOutputBytes: 32 * 1024 * 1024 });
    await until(() => gate.held !== undefined);
    // The stream takes no more: the pipe is full, or the program wrote all its data
    await settled(() => sink.writableLength);
    // A paused pipe holds the program back. The stream holds about one chunk past its limit, not 16 MiB.
    expect(existsSync(marker)).toBe(false);
    expect(sink.writableLength).toBeLessThan(1024 * 1024);
    gate.holding = false;
    gate.held?.();
    const result = await run;
    expect(result.success).toBe(true);
    expect(got).toBe(256 * 65536);
    expect(existsSync(marker)).toBe(true);
  }, 20_000);

  it("kills the process tree at once when an output passes the limit, with onLimit: stop", async () => {
    // The script writes 1 byte past the limit, then waits for 60 s
    const script = "process.stdout.write('x'.repeat(1001)); setTimeout(() => {}, 60000)";
    const { sink, bytes } = keeper();
    const streamed = await runCommand(process.execPath, { args: ["-e", script], maxOutputBytes: 1000, onLimit: "stop", stdoutTo: sink });
    expect(streamed.duration).toBeLessThan(15_000);
    expect(streamed.stoppedAtLimit).toBe(true);
    expect(streamed.success).toBe(false);
    expect(streamed.truncated).toEqual({ stdout: true, stderr: false });
    expect(bytes().length).toBe(1000);
    expect(sink.writableFinished).toBe(true);

    const kept = await runCommand(process.execPath, { args: ["-e", script.replace("stdout", "stderr")], maxOutputBytes: 1000, onLimit: "stop" });
    expect(kept.duration).toBeLessThan(15_000);
    expect(kept.stoppedAtLimit).toBe(true);
    expect(kept.truncated).toEqual({ stdout: false, stderr: true });
    expect(kept.stderr.length).toBe(1000);
  }, 40_000);

  it("keeps the program to its end at the limit without onLimit: stop", async () => {
    const script = "process.stdout.write('x'.repeat(1001)); setTimeout(() => process.stdout.write('y'), 300)";
    const { sink, bytes } = keeper();
    const result = await runCommand(process.execPath, { args: ["-e", script], maxOutputBytes: 1000, stdoutTo: sink });
    expect(result.success).toBe(true);
    expect(result.stoppedAtLimit).toBeUndefined();
    expect(result.truncated).toEqual({ stdout: true, stderr: false });
    expect(bytes().toString()).toBe("x".repeat(1000));
  }, 20_000);

  it("gives stdout its own limit with maxStdoutBytes, and stderr keeps maxOutputBytes", async () => {
    const script = "process.stdout.write('o'.repeat(3000)); process.stderr.write('e'.repeat(3000))";
    const { sink, bytes } = keeper();
    const streamed = await runCommand(process.execPath, { args: ["-e", script], maxOutputBytes: 1000, maxStdoutBytes: 5000, stdoutTo: sink });
    expect(bytes().length).toBe(3000);
    expect(streamed.stderr.length).toBe(1000);
    expect(streamed.truncated).toEqual({ stdout: false, stderr: true });

    const kept = await runCommand(process.execPath, { args: ["-e", script], maxOutputBytes: 1000, maxStdoutBytes: 2000 });
    expect([kept.stdout.length, kept.stderr.length]).toEqual([2000, 1000]);
    expect(kept.truncated).toEqual({ stdout: true, stderr: true });
  }, 20_000);

  it("kills the process tree at an error of the stream of stdoutTo, and gives the error", async () => {
    const script = "process.stdout.write('x'.repeat(100)); setTimeout(() => {}, 60000)";
    const sink = new Writable({
      write(_chunk: Buffer, _encoding, done) {
        done(new Error("no space left on the disk"));
      },
    });
    const result = await runCommand(process.execPath, { args: ["-e", script], stdoutTo: sink });
    expect(result.duration).toBeLessThan(15_000);
    expect(result.success).toBe(false);
    expect(result.outputError).toContain("no space left on the disk");
  }, 20_000);

  it("refuses keep: tail with stdoutTo, starts nothing, and ends the stream", async () => {
    const { sink } = keeper();
    const result = await runCommand(process.execPath, { args: ["-e", "process.stdout.write('x')"], stdoutTo: sink, keep: "tail" });
    expect(result.success).toBe(false);
    expect(result.error).toContain('keep: "tail"');
    expect(sink.writableFinished).toBe(true);
  });

  it("pipes a stream to stdin in chunks, and the end of the stream ends stdin", async () => {
    // 64 chunks of 64 KiB: the program counts the bytes and sums their values
    const count = "let n = 0, sum = 0; process.stdin.on('data', (d) => { n += d.length; for (const v of d) sum += v; }); process.stdin.on('end', () => console.log(n + ' ' + sum))";
    const chunk = Buffer.alloc(65536, 7);
    const input = Readable.from(Array.from({ length: 64 }, () => chunk));
    const result = await runCommand(process.execPath, { args: ["-e", count], input });
    expect(result.success).toBe(true);
    expect(result.stdout.trim()).toBe(`${String(64 * 65536)} ${String(64 * 65536 * 7)}`);
  }, 20_000);

  it("leaves the stream input of the caller open when the program ends first", async () => {
    const input = new PassThrough();
    input.write("x\n");
    const result = await runCommand(process.execPath, { args: ["-e", "process.exit(0)"], input });
    expect(result.exitCode).toBe(0);
    expect(input.destroyed).toBe(false);
    expect(input.listenerCount("data")).toBe(0);
    input.end();
  });

  it("adds env to the environment of the host, and gives only env when inheritEnv is false", async () => {
    const names = "process.stdout.write(JSON.stringify(Object.keys(process.env).sort()))";
    // On Windows, libuv copies these variables from the host when env does not have them (make_program_env)
    const libuvWindows = ["HOMEDRIVE", "HOMEPATH", "LOGONSERVER", "PATH", "SYSTEMDRIVE", "SYSTEMROOT", "TEMP", "USERDOMAIN", "USERNAME", "USERPROFILE", "WINDIR"];
    process.env["SHELL_TEST_HOST"] = "host";
    try {
      const added = JSON.parse((await runCommand(process.execPath, { args: ["-e", names], env: { SHELL_TEST_ADDED: "added", SHELL_TEST_HOST: undefined } })).stdout) as string[];
      expect(added).toContain("SHELL_TEST_ADDED");
      expect(added).not.toContain("SHELL_TEST_HOST");
      expect(added.length).toBeGreaterThan(1);
      const only = JSON.parse((await runCommand(process.execPath, { args: ["-e", names], env: { SHELL_TEST_ONLY: "only" }, inheritEnv: false })).stdout) as string[];
      const others = only.filter((name) => name !== "SHELL_TEST_ONLY");
      expect(only).toContain("SHELL_TEST_ONLY");
      if (process.platform === "win32") expect(others.filter((name) => !libuvWindows.includes(name.toUpperCase()))).toEqual([]);
      else expect(others).toEqual([]);
    } finally {
      delete process.env["SHELL_TEST_HOST"];
    }
  });

  it("reports a program that cannot start, and does not throw", async () => {
    const result = await runCommand("no-such-program-xyz", {});
    expect(result.success).toBe(false);
    expect(result.exitCode).not.toBe(0);
    expect(result.error).toMatch(/ENOENT/);
  });
});

describe("stripAnsi", () => {
  it.each(["\x1b[1;31m", "\x1b[38:2::255:0:0m", "\x1b[s", "\x1b[?25l", "\x1b]0;my long title\x07", "\x1b]8;;https://example.com/a b\x1b\\", "\x1bM", "\x9b31m"])("removes the code %j", (code) => {
    expect(stripAnsi(`a${code}b`)).toBe("ab");
  });
});

describe("streamCommand", () => {
  it.each([0, -1, Number.NaN])("refuses the longest line %s before the program starts", async (maxLineLength) => {
    // The span and the start of the program read the arguments, so no read tells that nothing started
    const args = vi.fn(() => ["-e", ""]);
    const read = async (): Promise<void> => {
      for await (const item of streamCommand(process.execPath, { maxLineLength, get args() { return args(); } })) expect(item).toBeUndefined();
    };
    await expect(read()).rejects.toThrow(RangeError);
    expect(args).not.toHaveBeenCalled();
  });

  it("gives each line while the program runs, then the exit", async () => {
    const items: CommandStreamItem[] = [];
    for await (const item of streamCommand(process.execPath, { args: ["-e", "console.log('a'); console.error('b'); console.log('c')"] })) {
      items.push(item);
    }
    expect(items.filter((item) => item.type === "stdout")).toEqual([
      { type: "stdout", line: "a" },
      { type: "stdout", line: "c" },
    ]);
    expect(items).toContainEqual({ type: "stderr", line: "b" });
    expect(items.at(-1)).toMatchObject({ type: "exit", exitCode: 0 });
  });

  it("stops reading the program when the reader is slow (deep dive WRP-9)", async () => {
    const folder = tempFolder("stream-command-");
    const marker = join(folder, "done");
    const progress = join(folder, "progress");
    // The script writes about 10 MB and respects back-pressure: it writes the marker only when
    // the pipe took all the data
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
    const stream = streamCommand(process.execPath, { args: ["-e", script], highWaterMark: 100 });
    let read = 0;
    for await (const item of stream) {
      if (item.type === "stdout" && ++read === 5) break;
      // The program writes its progress at each full pipe: it stops when the pipe stays full
      if (read === 1) await settled(() => (existsSync(progress) ? Number(readFileSync(progress, "utf8")) : 0));
    }
    expect(read).toBe(5);
    // A paused pipe holds the program back. Before, the queue took all 10 MB.
    expect(existsSync(marker)).toBe(false);
  }, 20_000);

  it("gives a long line in parts, so one line cannot fill the memory", async () => {
    const items: CommandStreamItem[] = [];
    for await (const item of streamCommand(process.execPath, {
      args: ["-e", "process.stdout.write('y'.repeat(5000))"],
      maxLineLength: 1000,
    })) {
      items.push(item);
    }
    const parts = items.filter((item) => item.type === "stdout");
    expect(parts.length).toBe(5);
    expect(parts.every((item) => item.type === "stdout" && item.line.length === 1000)).toBe(true);
  });

  it("pipes a stream to stdin, and the end of the stream ends stdin", async () => {
    const upper = "process.stdin.setEncoding('utf8'); let all = ''; process.stdin.on('data', (d) => { all += d; }); process.stdin.on('end', () => console.log(all.toUpperCase()));";
    const input = Readable.from(["a\nb", "\nc"]);
    const lines: string[] = [];
    for await (const item of streamCommand(process.execPath, { args: ["-e", upper], input })) {
      if (item.type === "stdout") lines.push(item.line);
    }
    expect(lines).toEqual(["A", "B", "C"]);
  });

  it("leaves the stream of the caller open when the program ends first", async () => {
    const input = new PassThrough();
    input.write("x\n");
    const items: CommandStreamItem[] = [];
    for await (const item of streamCommand(process.execPath, { args: ["-e", "process.exit(0)"], input })) items.push(item);
    expect(items.at(-1)).toMatchObject({ type: "exit", exitCode: 0 });
    expect(input.destroyed).toBe(false);
    expect(input.listenerCount("data")).toBe(0);
    input.end();
  });

  it("kills the process tree when the reader stops", async () => {
    let grandchild = 0;
    for await (const item of streamCommand(process.execPath, { args: ["-e", PARENT_OF_SLEEPER] })) {
      if (item.type === "stdout") {
        grandchild = Number(item.line);
        break;
      }
    }
    expect(grandchild).toBeGreaterThan(0);
    expect(await until(() => !alive(grandchild))).toBe(true);
  }, 15_000);
});
