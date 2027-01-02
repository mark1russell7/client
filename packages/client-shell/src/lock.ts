/**
 * `@procedures/shell/lock`: a lock file is a file that one process at a time holds. The processes of one computer use it
 * to do a piece of work one after the other, for example a push or an install. This entry point registers no procedures.
 *
 * - The holder writes its owner record into the file. The record has its process ID, its start time, the name of the
 *   computer and the time of the write. The file then tells which process holds it.
 * - A waiter removes at once a lock whose owner process stopped. It also removes a lock when a new process has the
 *   process ID of the record. On Linux, the proof is the identity of the process in the kernel: its start in ticks after
 *   the boot, and the ID of the boot. A correction of the clock does not change them. Without them, the proof is the start
 *   time: the process started after the lock was written.
 * - A lock older than the stale time goes, as before. A lock of the old format (`<pid> <time>`, no owner record) and a
 *   lock of another computer keep only this rule. `withFileLock()` renews the time of its lock while its work runs.
 * - The holder removes its lock at the end of its work, and an exit handler removes it at the exit of the process.
 *   Each removal removes only a file that has the record of this process. Thus a holder does not remove the lock of
 *   another holder at any time.
 * - Each removal holds the removal lock `<file>.rm` for its read and its delete. Only a removal deletes a lock file,
 *   and a new lock file comes only with the `wx` flag in the place of no file. Thus the file that the removal read
 *   is the file that it deletes. Without the removal lock, a second waiter could remove the same old lock and write
 *   its new lock between the read and the delete. Then the delete removed the new lock, and two processes held the lock.
 *
 * With an SDK of OpenTelemetry, each wait gives a point of a histogram, and a wait with a pause gives a span. The removal of
 * the lock of another holder gives a log record. `lock-telemetry.ts` tells the names.
 */

import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { resolve } from "node:path";
import { setTimeout as pauseFor } from "node:timers/promises";
import { execProgram, type ExecProgramError } from "./command/exec.js";
import { spawnProgramSync } from "./command/spawn.js";
import { MAX_DELAY_MS } from "./command/time-limit.js";
import { lockKept, lockLost, startLockWait, type LockWaitEnd } from "./lock-telemetry.js";
import { lstartArgs, lstartEnv, parseLstart, procEnded, readProcStat } from "./process-facts.js";

export { FILE_LOCK_LOST_EVENT } from "./lock-telemetry.js";
export { FILE_LOCK_ATTRIBUTES, FILE_LOCK_FREED_EVENT, FILE_LOCK_KEPT_EVENT, FILE_LOCK_SCOPE, FILE_LOCK_WAIT, type LockWaitEnd } from "./lock-telemetry.js";

/** The owner record of a lock file. */
export interface LockOwner {
  /** The process ID of the holder. */
  readonly pid: number;
  /** The start time of the holder in ms after the epoch, from `performance.timeOrigin`. */
  readonly start: number;
  /** The name of the computer of the holder. A process ID tells nothing on another computer. */
  readonly host: string;
  /** The time of the write of the lock, as an ISO text. */
  readonly at: string;
  /** The start of the holder in ticks after the boot of the computer. Only Linux gives it. */
  readonly ticks?: number | undefined;
  /** The ID of the boot of the computer. Only Linux gives it. */
  readonly boot?: string | undefined;
}

/** The identity of a process in the kernel of Linux. No other process of the computer has the same one. */
export interface ProcessIdentity {
  /** The start of the process, in ticks after the boot. */
  readonly ticks: number;
  /** The ID of the boot of the computer. */
  readonly boot: string;
}

/** The largest lock file that a waiter reads, in bytes. An owner record has about 200 bytes. */
export const LOCK_BYTES_MAX: number = 64 * 1024;

/** The code of the error of a lock path that is no regular file, for example a folder, a pipe or a link that leads to no file. */
export const LOCK_NO_FILE_CODE = "ERR_LOCK_NO_FILE";

/** The code of the error of a lock path whose file is longer than `LOCK_BYTES_MAX`. Such a file is no lock. */
export const LOCK_TOO_LARGE_CODE = "ERR_LOCK_TOO_LARGE";

/** True when Windows holds a file for a short time, for example while another process deletes it. */
export function isLockContention(error: unknown, platform: NodeJS.Platform = process.platform): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return platform === "win32" && (code === "EPERM" || code === "EACCES" || code === "EBUSY");
}

/**
 * This function reads the text of a lock file. It opens the path with no wait, so a pipe does not block the process. A path
 * that is no regular file, or a file that is too long, is an error with a code.
 */
function readLockText(file: string): { text: string; mtimeMs: number } {
  const fd = openSync(file, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) throw Object.assign(new Error(`The lock path ${file} is no regular file`), { code: LOCK_NO_FILE_CODE });
    if (stat.size > LOCK_BYTES_MAX) throw Object.assign(new Error(`The file ${file} has ${stat.size} bytes, so it is no lock`), { code: LOCK_TOO_LARGE_CODE });
    return { text: readFileSync(fd, "utf8"), mtimeMs: stat.mtimeMs };
  } finally {
    closeSync(fd);
  }
}

/** What a waiter finds in the place of the lock. */
export type LockFound =
  | { readonly kind: "none" }
  /** A lock of the old format, a lock of another computer, or a text that is not a record. Only its age tells something. */
  | { readonly kind: "unknown"; readonly text: string; readonly ageMs: number }
  | { readonly kind: "owner"; readonly text: string; readonly ageMs: number; readonly owner: LockOwner };

/** The rules of a lock. */
export interface LockPolicy {
  /** A lock older than this time goes, also when its owner runs. `withFileLock()` renews the time of its lock while its work runs. */
  readonly staleMs: number;
  /**
   * The age of a lock with a live owner before the waiter asks for the start time of the owner. A usual holder ends
   * before this time, so a usual wait starts no process. On Windows, the start time costs one PowerShell.
   */
  readonly checkAfterMs: number;
}

/** The rules of a wait for a lock. */
export interface WaitPolicy extends LockPolicy {
  /** The time between two tries. */
  readonly pauseMs: number;
  /** The number of pauses before the waiter stops. The waiter tries one time before each pause, and one time after the last one. */
  readonly tries: number;
  /** An abort ends the wait, and the function throws the reason of the abort. It does not stop work that started. */
  readonly signal?: AbortSignal | undefined;
}

/** What the waiter does with a lock. `start`: the waiter needs the start time of the process first. */
export type LockVerdict =
  | { readonly kind: "wait" }
  | { readonly kind: "start"; readonly pid: number }
  | { readonly kind: "free"; readonly why: string; readonly reason: LockFreeReason };

/** The reasons why a waiter removes a lock: the owner stopped, the lock is too old, or its process ID is in use again. */
export const LOCK_FREE_REASONS = ["owner-stopped", "stale", "pid-reused"] as const;

/** The class of the reason why a waiter removes a lock. */
export type LockFreeReason = (typeof LOCK_FREE_REASONS)[number];

/** One step of a wait for a lock: a pause, or a question for the start time of a process. */
export type LockStep = { readonly kind: "pause"; readonly ms: number } | { readonly kind: "start"; readonly pid: number };

/**
 * The time after the write of a lock before which a process can be the owner. A start time on Linux comes from ticks
 * of 10 ms, and a correction of the clock can move a time a little. The margin keeps a live owner safe from these errors.
 */
export const START_MARGIN_MS = 1000;

/** The start time of this process in ms after the epoch. */
export const SELF_START: number = Math.round(performance.timeOrigin);

/** The identity of this process, read one time. It is empty when the system does not give it. */
let selfIdentity: ProcessIdentity | Record<string, never> | undefined;

/** This function gives the owner record of this process, with the time of the write. */
export function selfOwner(now: Date = new Date()): LockOwner {
  selfIdentity ??= processIdentity(process.pid) ?? {};
  return { pid: process.pid, start: SELF_START, host: hostname(), at: now.toISOString(), ...selfIdentity };
}

/** This function gives the text of a lock file for an owner record. */
export const lockText = (owner: LockOwner): string => `${JSON.stringify(owner)}\n`;

/** This function reads an owner record from the text of a lock, or gives null for an old lock or another text. */
export function parseOwner(text: string): LockOwner | null {
  try {
    const value = JSON.parse(text) as Partial<LockOwner> | null;
    if (typeof value !== "object" || value === null) return null;
    const { pid, start, host, at, ticks, boot } = value;
    if (typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0) return null;
    if (typeof start !== "number" || !Number.isFinite(start) || typeof host !== "string" || typeof at !== "string" || !Number.isFinite(Date.parse(at))) return null;
    const identity = typeof ticks === "number" && Number.isSafeInteger(ticks) && typeof boot === "string" && boot !== "" ? { ticks, boot } : {};
    return { pid, start, host, at, ...identity };
  } catch {
    return null;
  }
}

/**
 * This function reads the place of a lock. A file that goes during the read gives `none`. A link that leads to no file is no
 * such file: a write never makes the lock there, so a new try cannot help. A path that cannot be a lock gives
 * an error with the code `LOCK_NO_FILE_CODE` or `LOCK_TOO_LARGE_CODE`.
 */
export function readLock(file: string, now: number = Date.now()): LockFound {
  let text: string;
  let mtimeMs: number;
  try {
    ({ text, mtimeMs } = readLockText(file));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    if (lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) throw Object.assign(new Error(`The lock path ${file} is a link that leads to no file`), { code: LOCK_NO_FILE_CODE });
    return { kind: "none" };
  }
  // The time of a file has parts of a ms, and `now` has none. So the time of a new file can be after `now`.
  const ageMs = Math.max(0, now - mtimeMs);
  const owner = parseOwner(text);
  return owner ? { kind: "owner", text, ageMs, owner } : { kind: "unknown", text, ageMs };
}

/**
 * This function tells if a process with this ID runs. The check starts no process. On Linux, a process that ended and that its
 * parent did not read yet (a zombie) does not run.
 */
export function processRuns(pid: number): boolean {
  try {
    process.kill(pid, 0);
    if (process.platform !== "linux") return true;
    const stat = readProcStat(pid);
    return stat === null || !procEnded(stat);
  } catch (error) {
    // EPERM: the process runs, but it is a process of a different user.
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** The PowerShell command that gives the start time of a process in ms after the epoch. */
const startCommand = (pid: number): string => `[DateTimeOffset]::new((Get-Process -Id ${pid} -ErrorAction Stop).StartTime).ToUnixTimeMilliseconds()`;
const POWERSHELL_ARGS = ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command"];

/** This function gives the identity of a process on Linux, or null. It starts no process. */
export function processIdentity(pid: number): ProcessIdentity | null {
  if (process.platform !== "linux") return null;
  try {
    const ticks = readProcStat(pid)?.startTicks ?? NaN;
    const boot = readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim();
    return Number.isSafeInteger(ticks) && boot !== "" ? { ticks, boot } : null;
  } catch {
    return null;
  }
}

/** This function gives the start time of a process on Linux from `/proc`, or null. It starts no process. */
function linuxStart(pid: number): number | null {
  try {
    const ticks = readProcStat(pid)?.startTicks ?? NaN;
    const uptime = Number(readFileSync("/proc/uptime", "utf8").split(" ")[0]);
    if (!Number.isFinite(ticks) || !Number.isFinite(uptime)) return null;
    // The kernel counts the start in ticks after the boot, with 100 ticks in each second (USER_HZ).
    return Math.round(Date.now() - (uptime - ticks / 100) * 1000);
  } catch {
    return null;
  }
}

const startValue = (out: string | undefined, ok: boolean): number | null => {
  const value = Number((out ?? "").trim());
  return ok && Number.isInteger(value) && value > 0 ? value : null;
};

/**
 * This function gives the start time of a process, in ms after the epoch, or null when it cannot find it.
 * On Linux, it reads `/proc` and starts no process. On Windows, it starts one PowerShell. On each other system, it starts one `ps`.
 */
export function processStart(pid: number): number | null {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  if (process.platform === "linux") return linuxStart(pid);
  if (process.platform === "win32") {
    const result = spawnProgramSync("powershell.exe", [...POWERSHELL_ARGS, startCommand(pid)], { encoding: "utf8", windowsHide: true, timeout: 30_000 });
    return startValue(result.stdout, result.status === 0);
  }
  return parseLstart(spawnProgramSync("ps", lstartArgs(pid), { encoding: "utf8", env: lstartEnv(), timeout: 30_000 }).stdout);
}

/** This function does the same as `processStart`, but it does not block. A server uses it. */
export function processStartAsync(pid: number): Promise<number | null> {
  if (!Number.isInteger(pid) || pid <= 0) return Promise.resolve(null);
  if (process.platform === "linux") return Promise.resolve(linuxStart(pid));
  if (process.platform !== "win32") {
    return execProgram("ps", lstartArgs(pid), { env: lstartEnv(), timeout: 30_000 }).then(
      ({ stdout }) => parseLstart(stdout),
      () => null,
    );
  }
  return execProgram("powershell.exe", [...POWERSHELL_ARGS, startCommand(pid)], { windowsHide: true, timeout: 30_000 }).then(
    ({ stdout }) => startValue(stdout, true),
    (error: ExecProgramError) => startValue(error.stdout, false),
  );
}

const minutes = (ms: number): string => (ms < 120_000 ? `${Math.round(ms / 100) / 10} s` : `${Math.round(ms / 60_000)} min`);

/**
 * This function tells what a waiter does with a lock that it found.
 *
 * - A lock with no owner record, or with the record of another computer: it goes when it is older than the stale time.
 * - A lock whose owner process stopped: it goes at once.
 * - A lock older than the stale time: it goes, also when its owner runs.
 * - A lock of a live process ID: the waiter waits. After `checkAfterMs`, it asks for the start time of the process
 *   one time (`started`). A process that started after the write of the lock is not the owner, so the lock goes.
 * - When the record and the system give the identity of the process, the identity answers at once, and the waiter asks for
 *   no start time.
 *
 * @param started The start time of the process of the record: undefined when the waiter did not ask yet, null when it is not known.
 * @param identityOf The function that gives the identity of a process, or null.
 */
export function judgeLock(found: Exclude<LockFound, { kind: "none" }>, policy: LockPolicy, runs: (pid: number) => boolean = processRuns, started?: number | null, identityOf: (pid: number) => ProcessIdentity | null = processIdentity): LockVerdict {
  if (found.kind === "unknown" || found.owner.host !== hostname()) {
    return found.ageMs > policy.staleMs ? { kind: "free", why: `it is older than ${minutes(policy.staleMs)}`, reason: "stale" } : { kind: "wait" };
  }
  const { owner } = found;
  if (!runs(owner.pid)) return { kind: "free", why: `its owner, process ${owner.pid}, stopped`, reason: "owner-stopped" };
  if (found.ageMs > policy.staleMs) return { kind: "free", why: `it is older than ${minutes(policy.staleMs)}`, reason: "stale" };
  const identity = owner.ticks === undefined ? null : identityOf(owner.pid);
  if (identity !== null) {
    if (identity.ticks === owner.ticks && identity.boot === owner.boot) return { kind: "wait" };
    return { kind: "free", why: `process ${owner.pid} is a new process with the ID of the owner`, reason: "pid-reused" };
  }
  // This process knows its own start time, so the check of its own ID needs no question.
  if (owner.pid === process.pid) return owner.start === SELF_START ? { kind: "wait" } : { kind: "free", why: `process ${owner.pid} is now this process, so its owner stopped`, reason: "pid-reused" };
  if (found.ageMs < policy.checkAfterMs) return { kind: "wait" };
  if (started === undefined) return { kind: "start", pid: owner.pid };
  const at = Date.parse(owner.at);
  if (started !== null && started > at + START_MARGIN_MS) return { kind: "free", why: `process ${owner.pid} started after the lock, so it is a new process with the ID of the owner`, reason: "pid-reused" };
  return { kind: "wait" };
}

/**
 * The time that a removal waits for the removal lock of another process. A removal holds that lock for one read and
 * one delete, so a usual wait is much shorter.
 */
export const REMOVE_WAIT_MS = 200;

/** A removal lock older than this time is the lock of a process that stopped in its removal. It goes. */
export const REMOVE_STALE_MS = 10_000;

/** This function gives the name of the removal lock of a lock file. */
export const removalLock = (file: string): string => `${file}.rm`;

/** This function waits for some ms and blocks the thread. An exit handler cannot wait for a timer. */
const sleepSync = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

/**
 * This function takes the removal lock of a lock file. It tells if it has the removal lock.
 * On Windows, a file that another process deletes at this time can give an error for a short time (`isLockContention`).
 */
function takeRemoval(file: string): boolean {
  const rm = removalLock(file);
  const until = Date.now() + REMOVE_WAIT_MS;
  for (;;) {
    try {
      writeFileSync(rm, lockText(selfOwner()), { flag: "wx" });
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST" && !isLockContention(error)) throw error;
    }
    try {
      // The age of a link is its own age. So a link that leads to no file goes too.
      if (Date.now() - lstatSync(rm).mtimeMs > REMOVE_STALE_MS) {
        rmSync(rm, { force: true });
        continue;
      }
    } catch (error) {
      // The other removal ended between the write and the stat.
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    if (Date.now() >= until) return false;
    sleepSync(1);
  }
}

/** A map with a file as its key. Two spellings of one path are one key, also after a change of the working folder. */
class FileMap<V> extends Map<string, V> {
  override get(file: string): V | undefined {
    return super.get(resolve(file));
  }
  override has(file: string): boolean {
    return super.has(resolve(file));
  }
  override set(file: string, value: V): this {
    return super.set(resolve(file), value);
  }
  override delete(file: string): boolean {
    return super.delete(resolve(file));
  }
}

/** The locks that this process holds: the file and the text that this process wrote into it. */
const held = new FileMap<string>();
let exitHandler = false;

/**
 * This function removes a lock file only when it holds this text. It tells if the file is gone.
 * The read and the delete occur while it holds the removal lock, so no other removal occurs between them.
 * When another removal holds the removal lock for more than `REMOVE_WAIT_MS`, the file stays, and the result is false.
 * With `olderThanMs`, a younger file stays too: its holder renewed it after the waiter read its age.
 */
export function removeIfSame(file: string, text: string, olderThanMs: number = -Infinity): boolean {
  try {
    if (!takeRemoval(file)) return false;
  } catch (error) {
    // No folder: the lock file is gone too.
    return (error as NodeJS.ErrnoException).code === "ENOENT";
  }
  try {
    const found = readLockText(file);
    if (found.text !== text || Date.now() - found.mtimeMs <= olderThanMs) return false;
    rmSync(file, { force: true });
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT";
  } finally {
    try {
      rmSync(removalLock(file), { force: true });
    } catch {
      // A removal lock that stays goes after REMOVE_STALE_MS.
    }
  }
}

/**
 * This function removes each lock that this process holds, when the file still has the record of this process.
 * The exit handler of the process uses it. It is synchronous, as an exit handler must be.
 */
export function releaseHeld(): void {
  for (const [file, text] of held) removeIfSame(file, text);
  held.clear();
}

/** This function records a lock that this process holds. The first lock adds the exit handler. */
function hold(file: string, text: string): void {
  held.set(file, text);
  if (exitHandler) return;
  exitHandler = true;
  process.on("exit", releaseHeld);
}

/** The first pause before a new try of a release that failed. Each later pause is two times longer, up to `RELEASE_PAUSE_MAX_MS`. */
export const RELEASE_PAUSE_MS = 250;
const RELEASE_PAUSE_MAX_MS = 60_000;

/** True when the lock file still has this text. A file that this process cannot read counts as true. */
function hasText(file: string, text: string): boolean {
  try {
    return readLockText(file).text === text;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ENOENT";
  }
}

/** This function tries one release of a lock. It tells if the file no longer has the record of this process. */
function release(file: string, text: string): boolean {
  if (!removeIfSame(file, text) && hasText(file, text)) return false;
  if (held.get(file) === text) held.delete(file);
  return true;
}

/**
 * This function removes a lock that this process holds, when the file still has the record of this process. It tells if the
 * lock is released. When the file stays, for example because another process holds the removal lock, a timer tries again
 * until the file goes, and the exit handler is the last try. The timer does not keep the process alive. Without these tries,
 * each waiter sees a live owner until the stale time.
 */
export function releaseLock(file: string, text: string): boolean {
  if (release(file, text)) return true;
  lockKept(file);
  const again = (pause: number): void => {
    setTimeout(() => {
      // A new lock of this process at the same path ends the tries: the old file is gone
      if (held.get(file) === text && !release(file, text)) again(Math.min(2 * pause, RELEASE_PAUSE_MAX_MS));
    }, pause).unref();
  };
  again(RELEASE_PAUSE_MS);
  return false;
}

/** This function tells if this process holds the lock file. A test uses it. */
export const holds = (file: string): boolean => held.has(file);

/**
 * This function reads the lock file and tells if this process is its owner. Call it just before a write under
 * `withFileLock()`: after a sleep of the computer, the timer that aborts the signal of the work can come later than the write.
 * A lock file that Windows holds for a moment gives true, because no other process can take it at that time.
 */
export function ownsLock(file: string): boolean {
  let found: LockFound;
  try {
    found = readLock(file);
  } catch (error) {
    if (isLockContention(error)) return true;
    throw error;
  }
  if (found.kind !== "owner") return false;
  const self = selfOwner();
  return found.owner.pid === self.pid && found.owner.start === self.start && found.owner.host === self.host;
}

/** This function writes a new file. It gives false when the file exists. */
function writeNew(file: string, text: string): boolean {
  try {
    writeFileSync(file, text, { flag: "wx" });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw error;
  }
}

/**
 * The steps of a wait for a lock. The result is the text of the lock of this process, or null when the tries end.
 * A runner does each step: a pause, or the start time of a process (the runner gives the number or null back).
 *
 * @throws RangeError for a number of the policy that is negative or `NaN`. With `NaN`, a wait had no end.
 */
export function* acquireLock(file: string, policy: WaitPolicy, runs: (pid: number) => boolean = processRuns): Generator<LockStep, string | null, unknown> {
  for (const name of ["staleMs", "checkAfterMs", "pauseMs", "tries"] as const) {
    if (!(policy[name] >= 0)) throw new RangeError(`The option ${name} of the lock is ${policy[name]}. Use a number of 0 or more.`);
  }
  // The exit handler removes this file, also after a change of the working folder
  file = resolve(file);
  // The start time of the process of the record, for one text of the lock. A new text needs a new question.
  let asked: { readonly text: string; readonly started: number | null } | undefined;
  const wait = startLockWait(file);
  // A runner that stops the steps before their end has no need for the lock.
  let end: LockWaitEnd = "abandoned";
  let fault: unknown;
  try {
    for (let attempt = 0; ; attempt++) {
      const text = lockText(selfOwner());
      let found: LockFound;
      try {
        if (writeNew(file, text)) {
          hold(file, text);
          end = "held";
          return text;
        }
        found = readLock(file);
      } catch (error) {
        // Windows holds the file for a moment: a pause, and then a new try. An error that stays is no lock of a process.
        if (!isLockContention(error) || attempt >= policy.tries) throw error;
        wait.paused();
        yield { kind: "pause", ms: policy.pauseMs };
        continue;
      }
      if (found.kind === "none") continue;
      let started = asked?.text === found.text ? asked.started : undefined;
      let verdict = judgeLock(found, policy, runs, started);
      if (verdict.kind === "start") {
        const answer = yield { kind: "start", pid: verdict.pid };
        started = typeof answer === "number" ? answer : null;
        asked = { text: found.text, started };
        verdict = judgeLock(found, policy, runs, started);
      }
      // A removal that fails waits as a live lock does, so the loop does not turn without a pause.
      if (verdict.kind === "free" && removeIfSame(file, found.text, verdict.reason === "stale" ? policy.staleMs : undefined)) {
        wait.freed(verdict.reason, found.ageMs);
        continue;
      }
      if (attempt >= policy.tries) {
        end = "timeout";
        return null;
      }
      wait.paused();
      yield { kind: "pause", ms: policy.pauseMs };
    }
  } catch (error) {
    end = "error";
    fault = error;
    throw error;
  } finally {
    wait.end(end, fault);
  }
}

/** This function does the steps of a wait for a lock with timers. It gives the text of the lock, or null. */
export async function acquireLockAsync(file: string, policy: WaitPolicy, runs: (pid: number) => boolean = processRuns, startOf: (pid: number) => Promise<number | null> = processStartAsync): Promise<string | null> {
  const got = await acquireLockUnless(file, policy, () => false, runs, startOf);
  return got.kind === "held" ? got.text : null;
}

/** The result of `acquireLockUnless()`: the lock and its text, the end of the need for the lock, or the end of the tries. */
export type LockWait = { readonly kind: "held"; readonly text: string } | { readonly kind: "done" } | { readonly kind: "timeout" };

/**
 * This function does the steps of a wait for a lock with timers, as `acquireLockAsync()` does. Before each pause, it asks
 * `done()`. When `done()` is true, the waiter has no need for the lock: the wait ends, and the result is `done`. For example,
 * the install of a lockfile waits for the lock of another install. When the other install records the same lockfile, the
 * wait ends before the other command releases the lock. The wait holds no lock at a pause, so the end leaves no lock.
 *
 * An abort of `policy.signal` ends the wait, and the function throws the reason of the abort. An error of `done()` or of
 * `startOf()` ends the wait too.
 */
export async function acquireLockUnless(file: string, policy: WaitPolicy, done: () => boolean, runs: (pid: number) => boolean = processRuns, startOf: (pid: number) => Promise<number | null> = processStartAsync): Promise<LockWait> {
  const { signal } = policy;
  signal?.throwIfAborted();
  const steps = acquireLock(file, policy, runs);
  try {
    let next = steps.next();
    while (!next.done) {
      const step = next.value;
      let answer: number | null | undefined;
      if (step.kind === "start") {
        answer = await unlessAborted(startOf(step.pid), signal);
      } else {
        if (done()) {
          steps.return(null);
          return { kind: "done" };
        }
        await pauseFor(Math.min(step.ms, MAX_DELAY_MS), undefined, { signal });
      }
      signal?.throwIfAborted();
      next = steps.next(answer);
    }
    return next.value === null ? { kind: "timeout" } : { kind: "held", text: next.value };
  } catch (error) {
    // The wait ends with its telemetry. The waiter that aborts has no more need, so its end is no error.
    if (signal?.aborted) {
      steps.return(null);
      throw signal.reason;
    }
    steps.throw(error);
    throw error;
  }
}

/** The last holder of each lock file in this process. */
const lines = new FileMap<Promise<void>>();

/**
 * This function renews the time of a lock file while the work of its holder runs: three times in each stale time. Thus no
 * waiter removes the lock of long work. When the file has another text, or is gone, another process can hold the lock: `lost`
 * gets the error, and the renewal ends. The same occurs when no renewal is possible for the stale time, because a waiter can
 * then remove the lock. The result ends the renewal. The timer does not hold the process.
 */
function renewLock(file: string, text: string, staleMs: number, lost: (error: Error) => void): () => void {
  let renewed = Date.now();
  let fault = "its file does not have the record of this process any more";
  const timer = setInterval(() => {
    try {
      if (readLockText(file).text === text) {
        const now = new Date();
        utimesSync(file, now, now);
        renewed = now.getTime();
        return;
      }
    } catch (error) {
      // Another error can go, for example a file that Windows holds for a moment: the next turn tries again until the lock is old
      const { code } = error as NodeJS.ErrnoException;
      if (code !== "ENOENT") {
        if (Date.now() - renewed < staleMs) return;
        fault = `its time is too old, and the last renewal failed with ${code ?? "an error"}`;
      }
    }
    clearInterval(timer);
    lockLost(file);
    lost(new Error(`The lock ${file} is lost: ${fault}`));
  }, Math.min(Math.max(staleMs / 3, 10), MAX_DELAY_MS)).unref();
  return () => clearInterval(timer);
}

/** This function gives the value of a promise. An abort ends the wait for it, and the function throws the reason of the abort. */
async function unlessAborted<T>(before: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (signal === undefined) return before;
  signal.throwIfAborted();
  const over = new AbortController();
  try {
    return await Promise.race([before, new Promise<never>((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true, signal: over.signal }))]);
  } finally {
    over.abort();
  }
}

/**
 * This function does `work` while this process holds the lock file. The callers of this process stand in one line, so only a
 * wait for another process does a pause. The work must not ask for the same lock.
 * The function throws `busy()` when another process keeps the lock.
 *
 * While the work runs, a timer renews the time of the file, so work that is longer than `staleMs` keeps its lock. Work that
 * blocks the thread for longer than `staleMs` can lose it. The signal of `work` aborts when this process lost the lock.
 */
export function withFileLock<T>(file: string, policy: WaitPolicy, work: (lost: AbortSignal) => Promise<T>, busy: () => Error): Promise<T> {
  file = resolve(file);
  const before = lines.get(file) ?? Promise.resolve();
  const done = unlessAborted(before, policy.signal).then(async () => {
    const text = await acquireLockAsync(file, policy);
    if (text === null) throw busy();
    const lost = new AbortController();
    const stop = renewLock(file, text, policy.staleMs, (error) => lost.abort(error));
    try {
      return await work(lost.signal);
    } finally {
      stop();
      releaseLock(file, text);
    }
  });
  // A caller that aborts leaves the line, and the next caller still waits for the work before it
  const ended = done.then(
    () => undefined,
    () => undefined,
  );
  const tail = before.then(() => ended);
  lines.set(file, tail);
  void tail.then(() => {
    if (lines.get(file) === tail) lines.delete(file);
  });
  return done;
}
