/**
 * The end of a command that something stops: a time limit, an abort, or the end of the host.
 *
 * Each test runs with the three forms: `runCommand`, `streamCommand` and `execProgram`. The programs are real, and each one
 * writes its process id to a file when it is ready for the stop. The clock of the timers is a fake one, so a test moves the
 * time limit and the grace by hand, and no test sleeps for a fixed time.
 *
 * Windows has no SIGTERM: `taskkill /F` ends a tree at once there, so a program cannot ignore the stop or answer it.
 */

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { execProgram, runCommand, streamCommand, type CommandStreamItem, type ExecProgramError } from "./index.js";
import { onSignal } from "./tree-kill.js";

/** The real timer of this file: the tests replace the global one */
const later = globalThis.setTimeout;

const LIMIT = 1000;
/** A grace that a test passes only by hand */
const GRACE = 60_000;
/** The longest real wait for the end of a call */
const SETTLE_MS = 5000;

let folder: string;
let pids: number[] = [];

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "shell-stop-"));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  // A test that failed can leave its programs
  for (const pid of pids) {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // The program ended
    }
  }
  pids = [];
  rmSync(folder, { recursive: true, force: true });
});

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** This function waits for a condition in real time. */
async function until(what: string, check: () => boolean): Promise<void> {
  const end = Date.now() + SETTLE_MS;
  while (!check()) {
    if (Date.now() > end) throw new Error(`not in ${SETTLE_MS} ms: ${what}`);
    await new Promise((resolve) => later(resolve, 5));
  }
}

/** This function gives the process ids that the program wrote when it was ready. */
async function ready(): Promise<number[]> {
  await until("the program is ready", () => existsSync(join(folder, "ready")));
  pids = readFileSync(join(folder, "ready"), "utf8").trim().split(" ").map(Number);
  return pids;
}

/** The end of a call of each form, with the same names */
interface End {
  exitCode?: number | string | null | undefined;
  signal?: string | null | undefined;
  timedOut?: boolean | undefined;
  timeLimitMs?: number | undefined;
  aborted?: boolean | undefined;
  error?: string | undefined;
  stdout: string;
  success: boolean;
}

interface Stop {
  timeout?: number;
  killGraceMs?: number;
  signal?: AbortSignal;
}

/** Each form runs a script of `sh`. The script gets the folder of the test as `$1`. */
const forms: ReadonlyArray<{ form: string; start: (script: string, stop: Stop) => Promise<End> }> = [
  { form: "runCommand", start: (script, stop) => runCommand("sh", { args: ["-c", script, "sh", folder], ...stop }) },
  {
    form: "streamCommand",
    start: async (script, stop) => {
      const items: CommandStreamItem[] = [];
      try {
        for await (const item of streamCommand("sh", { args: ["-c", script, "sh", folder], ...stop })) items.push(item);
      } catch (error) {
        return { error: (error as Error).message, stdout: "", success: false };
      }
      const exit = items.at(-1) as Extract<CommandStreamItem, { type: "exit" }>;
      const stdout = items.map((item) => (item.type === "stdout" ? `${item.line}\n` : "")).join("");
      return { ...exit, stdout, success: exit.exitCode === 0 && exit.signal === undefined && !exit.timedOut && !exit.aborted };
    },
  },
  {
    form: "execProgram",
    start: (script, stop) =>
      execProgram("sh", ["-c", script, "sh", folder], stop).then(
        ({ stdout }) => ({ exitCode: 0, stdout, success: true }),
        (error: ExecProgramError) => ({ ...error, exitCode: error.code, stdout: error.stdout, error: error.message, success: false }),
      ),
  },
];

/** The words that write the file of `ready()`, in one step */
const tellReady = (ids: string): string => `echo "${ids}" > "$1/ready.part"; mv "$1/ready.part" "$1/ready"`;
/** A program that ignores SIGTERM */
const IGNORES = `trap "" TERM; ${tellReady("$$")}; exec tail -f /dev/null`;
/** A program that ends at SIGTERM, with a child in its group that ignores SIGTERM and keeps the output pipes */
const LEAVES_CHILD = `trap "" TERM; tail -f /dev/null & trap - TERM; ${tellReady("$$ $!")}; wait`;
/** A program that ends in a clean way at SIGTERM, with the exit code 0 */
const ENDS_CLEAN = `trap 'echo bye; exit 0' TERM; echo work; ${tellReady("$$")}; while :; do sleep 0.02; done`;

/** This function waits for the end of a call in real time. With `move`, it also moves the fake clock by small steps, for the timers of the pipes. */
async function ended(call: Promise<End>, move = false): Promise<End> {
  let end: End | undefined;
  void call.then((value) => (end = value));
  await until("the call settles", () => {
    if (move && end === undefined) vi.advanceTimersByTime(10);
    return end !== undefined;
  });
  return end!;
}

describe.skipIf(process.platform === "win32").each(forms)("a stop of $form", ({ start }) => {
  it("ends a program that ignores SIGTERM: at its time limit, with SIGKILL after the grace", async () => {
    const call = start(IGNORES, { timeout: LIMIT, killGraceMs: GRACE });
    const [pid] = await ready();
    vi.advanceTimersByTime(LIMIT);
    vi.advanceTimersByTime(GRACE - 1);
    expect(alive(pid!)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(await ended(call)).toMatchObject({ timedOut: true, timeLimitMs: LIMIT, signal: "SIGKILL", success: false });
    expect(alive(pid!)).toBe(false);
  });

  it("ends a program that ignores SIGTERM: at an abort, with SIGKILL after the grace", async () => {
    const abort = new AbortController();
    const call = start(IGNORES, { signal: abort.signal, killGraceMs: GRACE });
    const [pid] = await ready();
    abort.abort();
    vi.advanceTimersByTime(GRACE);
    const end = await ended(call);
    expect(end).toMatchObject({ aborted: true, success: false });
    expect(end.timedOut).toBeUndefined();
    expect(alive(pid!)).toBe(false);
  });

  it("settles when a child of the program keeps the pipes, and then ends that child", async () => {
    const call = start(LEAVES_CHILD, { timeout: LIMIT, killGraceMs: GRACE });
    const [pid, child] = await ready();
    vi.advanceTimersByTime(LIMIT);
    expect(await ended(call, true)).toMatchObject({ timedOut: true, success: false });
    expect(alive(pid!)).toBe(false);
    expect(alive(child!)).toBe(true);
    vi.advanceTimersByTime(GRACE);
    await until("the child of the program ends", () => !alive(child!));
  });

  it("is no success when the program exits with 0 after SIGTERM", async () => {
    const call = start(ENDS_CLEAN, { timeout: LIMIT, killGraceMs: GRACE });
    await ready();
    vi.advanceTimersByTime(LIMIT);
    expect(await ended(call)).toMatchObject({ timedOut: true, timeLimitMs: LIMIT, signal: "SIGTERM", success: false, stdout: "work\nbye\n" });
  });

  it("starts nothing for a signal that is aborted before the start", async () => {
    const end = await ended(start(tellReady("$$"), { signal: AbortSignal.abort() }));
    expect(end).toMatchObject({ aborted: true, success: false });
    expect(existsSync(join(folder, "ready"))).toBe(false);
  });

  it("settles with an error when the program does not end after SIGKILL", async () => {
    const hooks = process.listenerCount("SIGTERM");
    const call = start(IGNORES, { timeout: LIMIT, killGraceMs: GRACE });
    const [pid] = await ready();
    // The signals do not reach the program, as for a program of another user
    vi.spyOn(process, "kill").mockReturnValue(true);
    vi.advanceTimersByTime(LIMIT + GRACE + GRACE);
    expect((await ended(call)).error).toContain(`the process ${pid} did not end after SIGKILL`);
    // The end of the host does not wait for this program
    expect(process.listenerCount("SIGTERM")).toBe(hooks);
  });

  it.each([0, Infinity, 2 ** 31 + LIMIT])("does not stop a program early for the time limit %d", async (timeout) => {
    const call = start(`${tellReady("$$")}; until [ -e "$1/go" ]; do sleep 0.02; done; echo out`, { timeout });
    await ready();
    vi.advanceTimersByTime(LIMIT);
    writeFileSync(join(folder, "go"), "");
    expect(await ended(call)).toMatchObject({ success: true, stdout: "out\n" });
  });

  it("holds a time limit that is longer than one timer of Node", async () => {
    const call = start(IGNORES, { timeout: 2 ** 31 + LIMIT, killGraceMs: 0 });
    await ready();
    vi.advanceTimersByTime(2 ** 31 + LIMIT);
    expect(await ended(call, true)).toMatchObject({ timedOut: true, timeLimitMs: 2 ** 31 + LIMIT, signal: "SIGKILL" });
  });

  it.each([{ timeout: -1 }, { timeout: NaN }, { killGraceMs: -1 }])("starts nothing for a time that is no time: %o", async (stop) => {
    const end = await ended(start(tellReady("$$"), stop));
    expect(end.success).toBe(false);
    expect(end.error).toMatch(/^The option (timeout|killGraceMs) is (-1|NaN)\. Use a count of milliseconds of 0 or more\.$/);
    expect(existsSync(join(folder, "ready"))).toBe(false);
  });
});

describe.skipIf(process.platform === "win32")("the end of the host at a signal", () => {
  /** This function starts a script, and it records the signals that the hook sends to this process instead of the end of the tests. */
  const host = (script: string, form = forms[0]!): { call: Promise<End>; own: () => unknown[] } => {
    const kill = process.kill.bind(process);
    const spy = vi.spyOn(process, "kill").mockImplementation((pid, signal) => (pid === process.pid ? true : kill(pid, signal)));
    return { call: form.start(script, {}), own: () => spy.mock.calls.filter(([pid]) => pid === process.pid).map(([, signal]) => signal) };
  };

  it("gives each command its grace, so a program removes its lock file", async () => {
    const { call, own } = host(`echo x > "$1/lock"; trap 'rm "$1/lock"; exit 0' TERM; ${tellReady("$$")}; while :; do sleep 0.02; done`);
    await ready();
    onSignal("SIGTERM");
    await ended(call);
    expect(existsSync(join(folder, "lock"))).toBe(false);
    // The group ends right after the program: the hook looks at it by a timer
    await until("the host ends", () => {
      vi.advanceTimersByTime(10);
      return own().length > 0;
    });
    expect(own()).toEqual(["SIGTERM"]);
  });

  it.each(forms)("is no success of $form, also when the program exits with 0", async (form) => {
    const { call, own } = host(ENDS_CLEAN, form);
    await ready();
    onSignal("SIGTERM");
    expect(await ended(call)).toMatchObject({ success: false, signal: "SIGTERM" });
    await until("the host ends", () => {
      vi.advanceTimersByTime(10);
      return own().length > 0;
    });
  });

  it("ends a program that ignores the signal after the grace", async () => {
    const { call, own } = host(IGNORES);
    const [pid] = await ready();
    onSignal("SIGTERM", GRACE);
    vi.advanceTimersByTime(GRACE - 1);
    expect(own()).toEqual([]);
    expect(alive(pid!)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(own()).toEqual(["SIGTERM"]);
    expect(await ended(call)).toMatchObject({ signal: "SIGKILL" });
  });

  it("ends each program at once at a second signal", async () => {
    const { call, own } = host(IGNORES);
    await ready();
    onSignal("SIGTERM", GRACE);
    onSignal("SIGTERM", GRACE);
    expect(own()).toEqual(["SIGTERM"]);
    expect(await ended(call)).toMatchObject({ signal: "SIGKILL" });
  });
});

describe.skipIf(process.platform === "win32")("the output pipes after the end of a program that something stopped", () => {
  // The process outside the group keeps the pipes, so only the limit of 250 ms closes them
  const LEAVES_KEEPER = `
    const { spawn } = require("node:child_process");
    const { renameSync, writeFileSync } = require("node:fs");
    const keeper = spawn("tail", ["-f", "/dev/null"], { detached: true, stdio: ["ignore", "inherit", "inherit"] });
    writeFileSync(process.argv[1] + "/ready.part", process.pid + " " + keeper.pid);
    renameSync(process.argv[1] + "/ready.part", process.argv[1] + "/ready");
    setInterval(() => {}, 1000);`;

  it("stay open for 250 ms, so the last output is not lost", async () => {
    const stop = new AbortController();
    let settled = false;
    const call = runCommand(process.execPath, { args: ["-e", LEAVES_KEEPER, folder], signal: stop.signal }).finally(() => (settled = true));
    await ready();
    stop.abort();
    const timers = vi.getTimerCount();
    await until("the program ends", () => vi.getTimerCount() > timers);
    vi.advanceTimersByTime(249);
    await new Promise((resolve) => later(resolve, 50));
    expect(settled).toBe(false);
    vi.advanceTimersByTime(1);
    await until("the command ends", () => settled);
    expect(await call).toMatchObject({ aborted: true, success: false });
  });
});
