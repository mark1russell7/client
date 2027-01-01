import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SpanStatusCode } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { spawnProgram } from "./command/index.js";
import { processesOfRun, runMark, SWEEP_ATTRIBUTES, SWEEP_GRACE_MS, SWEEP_LIMIT_MS, sweepProcesses, sweepRun, sweepText, type ProcessReads, type RunMark, type SweepIo } from "./leftovers.js";
import { processRuns } from "./lock.js";

const VARIABLE = "JOB_RUN";
const mark = (value: string): RunMark => ({ variable: VARIABLE, value });

interface Fake {
  readonly mark?: string;
  readonly parent?: number;
  readonly cgroup?: string;
}

const table = (processes: Readonly<Record<number, Fake>>): ProcessReads => ({
  pids: () => Object.keys(processes).map(Number),
  read: (pid, file) => {
    const p = processes[pid];
    if (p === undefined) return null;
    if (file === "environ") return `HOME=/h\0${p.mark === undefined ? "" : `${VARIABLE}=${p.mark}\0`}`;
    if (file === "stat") return `${pid} (a (b) c) S ${p.parent ?? 1} 0 0`;
    return p.cgroup ?? "0::/user.slice/app.slice/runner.service\n";
  },
});

const capture = captureTelemetry();
let unregister: () => void;
beforeAll(() => {
  unregister = capture.register();
});
beforeEach(() => capture.reset());
afterAll(async () => {
  unregister();
  await capture.shutdown();
});

describe("the processes of a run", () => {
  it("are the processes with its mark and their descendants, and no other process", () => {
    const reads = table({
      1: {},
      // The browser is in its own group with a new parent, so only its mark names it. Its child wrote over its variables.
      10: { mark: "s-1:5" },
      11: { parent: 10 },
      12: { parent: 11 },
      // A later run of the same job, a run whose mark starts with the same text, and a process with no mark.
      20: { mark: "s-1:6" },
      21: { mark: "s-1:55" },
      30: {},
      // The reader itself can have the mark, when a job starts a test of this file.
      40: { mark: "s-1:5" },
    });
    expect(processesOfRun(mark("s-1:5"), { reads, self: 40 })).toEqual([10, 11, 12]);
    expect(processesOfRun(mark("s-9:1"), { reads, self: 40 })).toEqual([]);
    expect(processesOfRun({ variable: "OTHER", value: "s-1:5" }, { reads, self: 40 })).toEqual([]);
  });

  it("do not include a process that has another owner", () => {
    const scope = (client: number): string => `0::/user.slice/app.slice/queue-job-${client}-mabc.scope\n`;
    const reads = table({
      50: { mark: "s-1:5", cgroup: scope(50) },
      51: { mark: "s-1:5", cgroup: scope(50) },
      // The client of this scope ended, so nothing else ends the process.
      60: { mark: "s-1:5", cgroup: scope(59) },
    });
    const hasOwner = (cgroup: string, live: ReadonlySet<number>): boolean => live.has(Number(/\/queue-job-(\d+)-/.exec(cgroup)?.[1]));
    expect(processesOfRun(mark("s-1:5"), { reads, self: 0, hasOwner })).toEqual([60]);
    expect(processesOfRun(mark("s-1:5"), { reads, self: 0 })).toEqual([50, 51, 60]);
  });

  it("include a process of the owner of the sweep itself, because only the sweep ends it", () => {
    const scope = (client: number): string => `0::/user.slice/app.slice/queue-job-${client}-mabc.scope\n`;
    const holder = (cgroup: string): number => Number(/\/queue-job-(\d+)-/.exec(cgroup)?.[1] ?? 0);
    const hasOwner = (cgroup: string, live: ReadonlySet<number>, own: string): boolean => holder(cgroup) !== holder(own) && live.has(holder(cgroup));
    const reads = table({
      // The sweep (70) runs in the job of 69. The browser 71 is a process of that job, and the job of 80 goes on.
      69: {},
      70: { cgroup: scope(69) },
      71: { mark: "s-1:5", cgroup: scope(69) },
      80: { mark: "s-1:5", cgroup: scope(80) },
    });
    expect(processesOfRun(mark("s-1:5"), { reads, self: 70, hasOwner })).toEqual([71]);
    // A sweep that the reads do not know has an empty text.
    expect(processesOfRun(mark("s-1:5"), { reads, self: 0, hasOwner })).toEqual([]);
  });

  it("refuse a mark that names the processes of others", () => {
    for (const bad of [mark(""), mark("a\0b"), { variable: "", value: "x" }, { variable: "A=B", value: "x" }]) {
      expect(() => processesOfRun(bad, { reads: table({ 1: {} }) })).toThrow(RangeError);
    }
  });

  it("have a mark with the start time, and two runs of one millisecond have two marks", () => {
    const [first, second] = [runMark(VARIABLE, "s-1", 5), runMark(VARIABLE, "s-1", 5)];
    expect(first).toEqual(mark(expect.stringMatching(/^s-1:5:[0-9a-f-]{36}$/) as unknown as string));
    const reads = table({ 10: { mark: first.value }, 20: { mark: second.value } });
    expect(processesOfRun(first, { reads, self: 0 })).toEqual([10]);
  });
});

/** A computer with processes that end after a signal, or that ignore SIGTERM or each signal. */
function computer(processes: Readonly<Record<number, "ends" | "ignores" | "stuck">>): { readonly list: () => number[]; readonly io: SweepIo; readonly sent: string[]; now: number } {
  const alive = new Map(Object.entries(processes).map(([pid, kind]) => [Number(pid), kind]));
  const c = {
    now: 0,
    sent: [] as string[],
    list: () => [...alive.keys()],
    io: {
      now: () => c.now,
      pause: async (ms: number) => void (c.now += ms),
      signal: (pid: number, signal: string) => {
        c.sent.push(`${signal} ${pid}`);
        const kind = alive.get(pid);
        if (kind === "ends" || (kind === "ignores" && signal === "SIGKILL")) alive.delete(pid);
      },
    },
  };
  return c;
}

describe("a sweep", () => {
  it("sends SIGTERM one time, and SIGKILL after the grace to each process that is still alive", async () => {
    const c = computer({ 1: "ends", 2: "ignores" });
    expect(await sweepProcesses(c.list, { io: c.io })).toEqual({ left: 2, killed: 1, alive: [] });
    expect(c.sent).toEqual(["SIGTERM 1", "SIGTERM 2", "SIGKILL 2"]);
    expect(c.now).toBeGreaterThanOrEqual(SWEEP_GRACE_MS);
    expect(c.now).toBeLessThan(SWEEP_LIMIT_MS);
    const [span] = await capture.spans();
    expect(span).toMatchObject({ name: "processes sweep", attributes: { [SWEEP_ATTRIBUTES.left]: 2, [SWEEP_ATTRIBUTES.killed]: 1, [SWEEP_ATTRIBUTES.alive]: 0 } });
    expect(span?.status.code).toBe(SpanStatusCode.UNSET);
  });

  it.each([
    { graceMs: 5000, limitMs: 1000 },
    { graceMs: 1000, limitMs: 1000 },
    { graceMs: 5000, limitMs: 100 },
  ])("sends SIGKILL before its limit, also with a longer grace: %j", async (times) => {
    const c = computer({ 1: "ignores" });
    expect(await sweepProcesses(c.list, { io: c.io, ...times })).toEqual({ left: 1, killed: 1, alive: [] });
    expect(c.sent.at(-1)).toBe("SIGKILL 1");
    expect(c.now).toBeLessThanOrEqual(times.limitMs);
  });

  it("sends SIGKILL also when a slow step passes the window before the limit", async () => {
    const c = computer({ 1: "ignores" });
    // Each pause takes 7 ms more, so the steps are at 0, 207, 414, 621 and 828 ms, and no step is in the last 200 ms before the limit
    const io: SweepIo = { ...c.io, pause: (ms) => c.io.pause(ms + 7) };
    expect(await sweepProcesses(c.list, { io, graceMs: 5000, limitMs: 1030 })).toEqual({ left: 1, killed: 1, alive: [] });
    expect(c.sent).toEqual(["SIGTERM 1", "SIGKILL 1"]);
    expect(c.now).toBe(1242);
  });

  it("gives a process that starts late its own grace", async () => {
    const c = computer({ 1: "ignores", 2: "ends" });
    const times: string[] = [];
    const io: SweepIo = { ...c.io, signal: (pid, signal) => (times.push(`${signal} ${pid} at ${c.now}`), c.io.signal(pid, signal)) };
    // The process 2 is not there in the first two seconds
    const end = await sweepProcesses(() => c.list().filter((pid) => pid !== 2 || c.now >= 2800), { io, graceMs: 3000, limitMs: 10_000 });
    expect(end).toEqual({ left: 2, killed: 1, alive: [] });
    expect(times).toEqual(["SIGTERM 1 at 0", "SIGTERM 2 at 2800", "SIGKILL 1 at 3000"]);
    const late = computer({ 3: "ignores" });
    const sent: string[] = [];
    const lateIo: SweepIo = { ...late.io, signal: (pid, signal) => (sent.push(`${signal} at ${late.now}`), late.io.signal(pid, signal)) };
    let first = true;
    await sweepProcesses(() => (first && late.now === 0 ? ((first = false), [99]) : late.list()), { io: { ...lateIo, now: () => late.now }, graceMs: 400, limitMs: 10_000 });
    expect(sent).toEqual(["SIGTERM at 0", "SIGTERM at 200", "SIGKILL at 600"]);
  });

  it("of a run that left no process sends no signal and gives no text", async () => {
    const c = computer({});
    const end = await sweepProcesses(c.list, { io: c.io });
    expect([end, c.sent, c.now]).toEqual([{ left: 0, killed: 0, alive: [] }, [], 0]);
    expect(sweepText(end)).toBeNull();
  });

  it("ends at its limit and names the process that did not end", async () => {
    const c = computer({ 7: "stuck" });
    const end = await sweepProcesses(c.list, { io: c.io, graceMs: 400, limitMs: 1000 });
    expect(c.now).toBe(1000);
    expect(end).toEqual({ left: 1, killed: 1, alive: [7] });
    expect(sweepText(end)).toBe("the run left 1 process, and 1 did not end: pid 7");
    expect(sweepText({ left: 3, killed: 1, alive: [] })).toBe("the run left 3 processes, and the sweep ended them, 1 with SIGKILL");
    const [span] = await capture.spans();
    expect(span).toMatchObject({ attributes: { "error.type": "timeout", [SWEEP_ATTRIBUTES.alive]: 1 }, status: { code: SpanStatusCode.ERROR } });
  });

  it("ends a process that lost its marked parent, and leaves a new process with the same id", async () => {
    // 10 has the mark and ends at SIGTERM. Its children 11, 12 and 13 wrote over their variables, so only the parent named them.
    const start: Record<number, number> = { 10: 100, 11: 110, 12: 120, 13: 130 };
    let parent = 10;
    const reads: ProcessReads = {
      pids: () => Object.keys(start).map(Number),
      read: (pid, file) => {
        const time = start[pid];
        if (time === undefined) return null;
        if (file === "stat") return `${pid} (a (b) c) S ${pid === 10 ? 1 : parent} ${"0 ".repeat(17)}${time} 0`;
        return file === "environ" && pid === 10 ? `${VARIABLE}=s-1:5\0` : "";
      },
    };
    const sent: string[] = [];
    let now = 0;
    const io: SweepIo = {
      now: () => now,
      pause: async (ms) => void (now += ms),
      signal: (pid, signal) => {
        sent.push(`${signal} ${pid}`);
        if (pid === 10) {
          delete start[10];
          parent = 1;
        }
        if (pid === 12) delete start[12];
        // 13 ends, and the system gives its id to a new process
        if (pid === 13) start[13] = 999;
        if (signal === "SIGKILL") delete start[pid];
      },
    };
    expect(await sweepRun(mark("s-1:5"), { reads, self: 0, io })).toEqual({ left: 4, killed: 1, alive: [] });
    expect(sent).toEqual(["SIGTERM 10", "SIGTERM 11", "SIGTERM 12", "SIGTERM 13", "SIGKILL 11"]);
  });

  it("ends its span when a read throws", async () => {
    await expect(sweepProcesses(() => { throw new TypeError("no table"); })).rejects.toThrow("no table");
    const [span] = await capture.spans();
    expect(span).toMatchObject({ attributes: { "error.type": "TypeError" }, status: { code: SpanStatusCode.ERROR } });
  });
});

/**
 * The job: it starts a program in its own process group, as a test runner starts a browser, and then it exits with an error.
 * The program ignores SIGTERM and has a child, as a browser that hangs. No true browser starts.
 */
const JOB = `
  const { spawn } = require("node:child_process");
  const { writeFileSync } = require("node:fs");
  const child = "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000);";
  const browser = child + "const c = require('node:child_process').spawn(process.execPath, ['-e', " + JSON.stringify(child + "process.send('ready');") + "], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] }); c.once('message', () => process.send(c.pid));";
  const b = spawn(process.execPath, ["-e", browser], { detached: true, stdio: ["ignore", "ignore", "ignore", "ipc"] });
  b.once("message", (pid) => {
    writeFileSync(process.argv[1], b.pid + " " + pid);
    process.exit(1);
  });
`;

it.runIf(process.platform === "linux")("a job that exits with an error leaves no process of its browser, and a process that it did not start goes on", { timeout: 30_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "leftovers-"));
  const own = runMark(VARIABLE, "s-real", process.pid);
  const other = spawnProgram(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore", env: { ...process.env, [VARIABLE]: "s-other:1" } });
  let left: number[] = [];
  try {
    const job = spawnProgram(process.execPath, ["-e", JOB, join(dir, "pids")], { stdio: "ignore", detached: true, env: { ...process.env, [VARIABLE]: own.value } });
    expect(await new Promise((resolve) => job.once("close", resolve))).toBe(1);
    left = readFileSync(join(dir, "pids"), "utf8").split(" ").map(Number);
    // The browser is alive after the end of its job.
    expect(left.map(processRuns)).toEqual([true, true]);
    expect(await sweepRun(own, { graceMs: 400 })).toEqual({ left: 2, killed: 2, alive: [] });
    expect(left.map(processRuns)).toEqual([false, false]);
    // The sweep ends only the processes of its run.
    expect(processRuns(other.pid!)).toBe(true);
  } finally {
    other.kill("SIGKILL");
    for (const pid of left) if (processRuns(pid)) process.kill(pid, "SIGKILL");
    rmSync(dir, { recursive: true, force: true });
  }
});
