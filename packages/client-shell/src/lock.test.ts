import type { ChildProcess } from "node:child_process";
import { existsSync, lstatSync, lutimesSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { spawnProgram, spawnProgramSync } from "./command/spawn.js";
import { acquireLock, acquireLockAsync, acquireLockUnless, FILE_LOCK_ATTRIBUTES, FILE_LOCK_FREED_EVENT, FILE_LOCK_SCOPE, FILE_LOCK_WAIT, FILE_LOCK_KEPT_EVENT, holds, isLockContention, judgeLock, LOCK_BYTES_MAX, LOCK_NO_FILE_CODE, LOCK_TOO_LARGE_CODE, lockText, parseOwner, processIdentity, processRuns, readLock, releaseHeld, releaseLock, removalLock, removeIfSame, REMOVE_STALE_MS, SELF_START, selfOwner, START_MARGIN_MS, withFileLock, type LockFound, type LockOwner, type WaitPolicy } from "./lock.js";
import { shellLockRead } from "./procedures/shell/lock/read.js";

// readFileSync is a spy that calls the real function. A test of a race sets a step of another process into one read.
vi.mock("node:fs", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs")>();
  return { ...real, readFileSync: vi.fn(real.readFileSync) };
});
const realRead = (await vi.importActual<typeof import("node:fs")>("node:fs")).readFileSync;

// The lock files with an owner record. The tests that start a process stop only that process, by its process ID.

const temps: string[] = [];
const children: ChildProcess[] = [];

afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

afterAll(() => {
  // A process that a signal stopped has no exit code on Linux, but it has a signal code.
  for (const child of children) {
    if (child.exitCode !== null || child.signalCode !== null || child.pid === undefined) continue;
    try {
      process.kill(child.pid);
    } catch {
      // The process stopped before the kill.
    }
  }
});

function temp(): string {
  const dir = mkdtempSync(join(tmpdir(), "shell-lock-"));
  temps.push(dir);
  return dir;
}

/** A node process that waits, for a live process ID that is not this process. */
function sleeper(): Promise<ChildProcess> {
  const child = spawnProgram(process.execPath, ["-e", "setTimeout(() => {}, 120000)"], { windowsHide: false, stdio: "ignore" });
  children.push(child);
  return new Promise((resolve, reject) => {
    child.once("spawn", () => resolve(child));
    child.once("error", reject);
  });
}

/** The process ID of a node process that stopped. */
async function stoppedPid(): Promise<number> {
  const child = spawnProgram(process.execPath, ["-e", ""], { windowsHide: false, stdio: "ignore" });
  await new Promise((resolve) => child.once("exit", resolve));
  if (child.pid === undefined) throw new Error("The process did not start.");
  return child.pid;
}

const owner = (fields: Partial<LockOwner>): LockOwner => ({ pid: 4_000_000, start: 1, host: hostname(), at: new Date().toISOString(), ...fields });
const found = (record: LockOwner | string, ageMs: number): Exclude<LockFound, { kind: "none" }> =>
  typeof record === "string" ? { kind: "unknown", text: record, ageMs } : { kind: "owner", text: lockText(record), ageMs, owner: record };
const POLICY = { staleMs: 120_000, checkAfterMs: 10_000 };

/** This function sets the time of the last change of a file to some ms before now. */
function age(file: string, ms: number): void {
  const then = new Date(Date.now() - ms);
  utimesSync(file, then, then);
}

describe("the owner record", () => {
  it("names this process, its start time and this computer, and the text reads back", () => {
    const self = selfOwner(new Date("2026-10-25T09:32:04.756Z"));
    expect(self).toEqual({ pid: process.pid, start: SELF_START, host: hostname(), at: "2026-10-25T09:32:04.756Z", ...processIdentity(process.pid) });
    expect(Math.abs(SELF_START - performance.timeOrigin)).toBeLessThan(1);
    expect(parseOwner(lockText(self))).toEqual(self);
  });

  it("is not in a lock of the old format, or in another text", () => {
    expect(parseOwner("12345 2026-10-25T09:32:04.756Z\n")).toBeNull();
    expect(parseOwner("")).toBeNull();
    expect(parseOwner(JSON.stringify({ pid: "12", start: 1, host: "h", at: "2026-10-25T09:32:04.756Z" }))).toBeNull();
    expect(parseOwner(JSON.stringify({ pid: 12, start: 1, host: "h", at: "not a time" }))).toBeNull();
  });

  it("gives none for a missing file, and the age of a file", () => {
    const dir = temp();
    const file = join(dir, "x.lock");
    expect(readLock(file)).toEqual({ kind: "none" });
    writeFileSync(file, "12345 old\n");
    age(file, 60_000);
    const old = readLock(file);
    expect(old.kind).toBe("unknown");
    if (old.kind !== "none") expect(old.ageMs).toBeGreaterThanOrEqual(59_000);
    writeFileSync(file, lockText(owner({})));
    expect(readLock(file).kind).toBe("owner");
  });
});

describe("judgeLock", () => {
  const live = (): boolean => true;
  const dead = (): boolean => false;

  it("keeps the old rule for a lock without an owner record, or of another computer: only the age tells", () => {
    expect(judgeLock(found("12345 2026-10-25T09:32:04Z\n", 1_000), POLICY, dead).kind).toBe("wait");
    expect(judgeLock(found("12345 2026-10-25T09:32:04Z\n", 121_000), POLICY, dead).kind).toBe("free");
    expect(judgeLock(found(owner({ host: "another-box" }), 1_000), POLICY, dead).kind).toBe("wait");
    expect(judgeLock(found(owner({ host: "another-box" }), 121_000), POLICY, dead).kind).toBe("free");
  });

  it("frees at once a lock whose owner process stopped", () => {
    expect(judgeLock(found(owner({}), 0), POLICY, dead)).toEqual({ kind: "free", why: "its owner, process 4000000, stopped", reason: "owner-stopped" });
  });

  it("respects the lock of a live owner, and asks for its start time only after checkAfterMs", () => {
    expect(judgeLock(found(owner({}), 9_000), POLICY, live)).toEqual({ kind: "wait" });
    expect(judgeLock(found(owner({}), 10_000), POLICY, live)).toEqual({ kind: "start", pid: 4_000_000 });
    const at = Date.parse("2026-10-25T09:32:04.756Z");
    const record = owner({ at: new Date(at).toISOString() });
    // The process started before the lock: it is the owner. A start time that is not known proves nothing.
    expect(judgeLock(found(record, 10_000), POLICY, live, at - 60_000)).toEqual({ kind: "wait" });
    expect(judgeLock(found(record, 10_000), POLICY, live, at + START_MARGIN_MS)).toEqual({ kind: "wait" });
    expect(judgeLock(found(record, 10_000), POLICY, live, null)).toEqual({ kind: "wait" });
    // The stale rule stays as the backstop.
    expect(judgeLock(found(record, 121_000), POLICY, live).kind).toBe("free");
  });

  it("does not take a process that started after the lock for its owner: the process ID is in use again", () => {
    const at = Date.parse("2026-10-25T09:32:04.756Z");
    const verdict = judgeLock(found(owner({ at: new Date(at).toISOString() }), 10_000), POLICY, () => true, at + START_MARGIN_MS + 1);
    expect(verdict).toEqual({ kind: "free", why: "process 4000000 started after the lock, so it is a new process with the ID of the owner", reason: "pid-reused" });
  });

  it("knows its own process: its own lock waits, and a lock of its process ID from another start goes", () => {
    expect(judgeLock(found(selfOwner(), 60_000), POLICY, () => true)).toEqual({ kind: "wait" });
    expect(judgeLock(found(owner({ pid: process.pid, start: SELF_START - 5_000 }), 0), POLICY, () => true).kind).toBe("free");
  });
});

describe("the identity of the owner", () => {
  const identity = { ticks: 500, boot: "boot-1" };
  const live = () => true;

  it.each([
    { name: "is the same: the waiter waits, also after a change of the clock", now: identity, verdict: { kind: "wait" } },
    { name: "has another start: the process ID is in use again", now: { ticks: 501, boot: "boot-1" }, verdict: { kind: "free", reason: "pid-reused" } },
    { name: "has another boot: the process ID is in use again", now: { ticks: 500, boot: "boot-2" }, verdict: { kind: "free", reason: "pid-reused" } },
  ])("$name", ({ now, verdict }) => {
    // The start time of the process looks an hour later than the lock, as after a clock that the host set forward
    expect(judgeLock(found(owner(identity), 60_000), POLICY, live, Date.now() + 3_600_000, () => now)).toMatchObject(verdict);
  });

  it("asks for the start time when the system gives no identity", () => {
    expect(judgeLock(found(owner(identity), 60_000), POLICY, live, undefined, () => null)).toEqual({ kind: "start", pid: 4_000_000 });
  });

  it.skipIf(process.platform !== "linux")("comes from the system, and is in the record of this process", async () => {
    const child = await sleeper();
    const own = processIdentity(process.pid);
    expect(own).toEqual({ ticks: expect.any(Number), boot: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(processIdentity(child.pid!)).toMatchObject({ boot: own!.boot });
    expect(processIdentity(child.pid!)!.ticks).toBeGreaterThanOrEqual(own!.ticks);
    expect(processIdentity(4_000_000)).toBeNull();
    expect(parseOwner(lockText(selfOwner()))).toMatchObject(own!);
  });
});

describe("a path that cannot be a lock", () => {
  const policy: WaitPolicy = { ...POLICY, pauseMs: 1, tries: 3 };

  it("gives a coded error for a folder", async () => {
    const dir = temp();
    expect(() => readLock(dir)).toThrow(expect.objectContaining({ code: LOCK_NO_FILE_CODE }));
    await expect(acquireLockAsync(dir, policy)).rejects.toMatchObject({ code: LOCK_NO_FILE_CODE });
  });

  it.skipIf(process.platform === "win32")("gives a coded error for a pipe, and does not wait for its writer", async () => {
    const pipe = join(temp(), "pipe");
    expect(spawnProgramSync("mkfifo", [pipe]).status).toBe(0);
    await expect(acquireLockAsync(pipe, policy)).rejects.toMatchObject({ code: LOCK_NO_FILE_CODE });
  }, 5000);

  it("gives a coded error for a file that is too long, and leaves the file", async () => {
    const file = join(temp(), "data.bin");
    writeFileSync(file, "x".repeat(LOCK_BYTES_MAX + 1));
    age(file, 10 * POLICY.staleMs);
    await expect(acquireLockAsync(file, policy)).rejects.toMatchObject({ code: LOCK_TOO_LARGE_CODE });
    expect(existsSync(file)).toBe(true);
    writeFileSync(file, "x".repeat(LOCK_BYTES_MAX));
    expect(readLock(file)).toMatchObject({ kind: "unknown" });
  });

  it("knows the errors of a file that Windows holds, and only on Windows", () => {
    for (const code of ["EPERM", "EACCES", "EBUSY"]) {
      expect(isLockContention({ code }, "win32")).toBe(true);
      expect(isLockContention({ code }, "linux")).toBe(false);
    }
    expect(isLockContention({ code: "ENOSPC" }, "win32")).toBe(false);
    expect(isLockContention(null, "win32")).toBe(false);
  });
});

describe("a release that fails", () => {
  const capture = captureTelemetry();
  let unregister: () => void;
  beforeEach(() => {
    unregister = capture.register();
  });
  afterEach(async () => {
    unregister();
    await capture.reset();
  });
  afterAll(async () => {
    await capture.shutdown();
  });

  it("is tried again until the file goes, and gives one record", async () => {
    const dir = temp();
    const file = join(dir, "kept.lock");
    const text = await acquireLockAsync(file, { ...POLICY, pauseMs: 1, tries: 1 });
    // Another process holds the removal lock for longer than one release waits
    writeFileSync(removalLock(file), lockText(owner({})));
    expect(releaseLock(file, text!)).toBe(false);
    expect(holds(file)).toBe(true);
    rmSync(removalLock(file));
    await vi.waitFor(() => expect(existsSync(file)).toBe(false), { timeout: 5000 });
    expect(holds(file)).toBe(false);
    const records = (await capture.logRecords()).filter((record) => record.eventName === FILE_LOCK_KEPT_EVENT);
    expect(records.map((record) => record.attributes[FILE_LOCK_ATTRIBUTES.name])).toEqual(["kept.lock"]);
    expect(JSON.stringify([records[0]?.body, records[0]?.attributes])).not.toContain(dir);
  }, 10_000);

  it("is a success when the file is gone or has another owner", async () => {
    const file = join(temp(), "gone.lock");
    const text = await acquireLockAsync(file, { ...POLICY, pauseMs: 1, tries: 1 });
    rmSync(file);
    expect(releaseLock(file, text!)).toBe(true);
    expect(holds(file)).toBe(false);
  });
});

describe("acquireLock", () => {
  const policy: WaitPolicy = { staleMs: 120_000, checkAfterMs: 10_000, pauseMs: 1, tries: 3 };

  /** This function does the steps of a wait without a pause. Each start step gets `start`. */
  function run(file: string, runs: (pid: number) => boolean, start: number | null = null): { text: string | null; steps: string[] } {
    const steps: string[] = [];
    const wait = acquireLock(file, policy, runs);
    let next = wait.next();
    while (!next.done) {
      steps.push(next.value.kind);
      next = wait.next(next.value.kind === "start" ? start : undefined);
    }
    return { text: next.value, steps };
  }

  it("writes the owner record of this process, and the release removes only that record", () => {
    const file = join(temp(), "x.lock");
    const { text, steps } = run(file, () => true);
    expect(steps).toEqual([]);
    expect(text).not.toBeNull();
    expect(parseOwner(readFileSync(file, "utf8"))).toMatchObject({ pid: process.pid, start: SELF_START });
    expect(holds(file)).toBe(true);
    // Another holder took the file after the stale rule: the release of this process leaves it.
    writeFileSync(file, lockText(owner({ pid: 4_000_003 })));
    releaseLock(file, text ?? "");
    expect(existsSync(file)).toBe(true);
    expect(holds(file)).toBe(false);
  });

  it("removes the lock of a stopped owner at once, with no pause", () => {
    const file = join(temp(), "x.lock");
    writeFileSync(file, lockText(owner({})));
    const { text, steps } = run(file, (pid) => pid !== 4_000_000);
    expect(steps).toEqual([]);
    expect(readFileSync(file, "utf8")).toBe(text);
    releaseLock(file, text ?? "");
  });

  it("waits for a live owner, and gives null when the tries end", () => {
    const file = join(temp(), "x.lock");
    const other = lockText(owner({}));
    writeFileSync(file, other);
    const { text, steps } = run(file, () => true);
    expect(text).toBeNull();
    expect(steps).toEqual(["pause", "pause", "pause"]);
    expect(readFileSync(file, "utf8")).toBe(other);
  });

  // A write to such a link gives EEXIST, and a read gives ENOENT. A new try at once blocks the process for ever, so the wait
  // runs in a child with a time limit.
  it.skipIf(process.platform === "win32")("gives an error with a code for a link that leads to no file, and does not wait", () => {
    const dir = temp();
    const file = join(dir, "link.lock");
    symlinkSync(join(dir, "nothing"), file);
    const script = [
      `import { acquireLock } from ${JSON.stringify(new URL("../dist/lock.js", import.meta.url).href)};`,
      `try { console.log(JSON.stringify(acquireLock(${JSON.stringify(file)}, ${JSON.stringify(policy)}).next())); } catch (error) { console.log(error.code); }`,
    ].join("\n");
    const result = spawnProgramSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", timeout: 5000 });
    expect(result.error).toBeUndefined();
    expect(result.stdout).toBe(`${LOCK_NO_FILE_CODE}\n`);
    expect(() => readLock(file)).toThrow(expect.objectContaining({ code: LOCK_NO_FILE_CODE }));
  });

  it.skipIf(process.platform === "win32")("does not block the process when the removal lock is a link that leads to no file", () => {
    const dir = temp();
    const file = join(dir, "x.lock");
    writeFileSync(file, lockText(owner({})));
    symlinkSync(join(dir, "nothing"), removalLock(file));
    const script = [
      `import { removeIfSame } from ${JSON.stringify(new URL("../dist/lock.js", import.meta.url).href)};`,
      `console.log(removeIfSame(${JSON.stringify(file)}, ${JSON.stringify(readFileSync(file, "utf8"))}));`,
    ].join("\n");
    const result = spawnProgramSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8", timeout: 5000 });
    expect(result.error).toBeUndefined();
    expect(result.stdout).toBe("false\n");
    expect(existsSync(file)).toBe(true);
  });

  it.skipIf(process.platform === "win32")("removes an old removal lock that is a link to no file, by the age of the link", () => {
    const dir = temp();
    const file = join(dir, "x.lock");
    const text = lockText(owner({}));
    writeFileSync(file, text);
    symlinkSync(join(dir, "nothing"), removalLock(file));
    const old = (Date.now() - 2 * REMOVE_STALE_MS) / 1000;
    lutimesSync(removalLock(file), old, old);
    expect(removeIfSame(file, text)).toBe(true);
    expect(existsSync(file)).toBe(false);
    expect(() => lstatSync(removalLock(file))).toThrow(expect.objectContaining({ code: "ENOENT" }));
  });

  it("asks one time for the start time of an old live owner, and removes the lock of a new process with its ID", () => {
    const file = join(temp(), "x.lock");
    writeFileSync(file, lockText(owner({ at: new Date(Date.now() - 3_600_000).toISOString() })));
    age(file, 20_000);
    const reused = run(file, () => true, Date.now() - 60_000);
    expect(reused.steps).toEqual(["start"]);
    expect(reused.text).not.toBeNull();
    releaseLock(file, reused.text ?? "");

    // The owner started before its lock: one question, and then only pauses.
    writeFileSync(file, lockText(owner({ at: new Date(Date.now() - 30_000).toISOString() })));
    age(file, 20_000);
    const kept = run(file, () => true, Date.now() - 3_600_000);
    expect(kept.text).toBeNull();
    expect(kept.steps).toEqual(["start", "pause", "pause", "pause"]);
  });
});

describe("removeIfSame", () => {
  afterEach(() => {
    vi.mocked(readFileSync).mockImplementation(realRead);
  });

  it("removes the old lock, and not the new lock of a second waiter that removes the same old lock at the same time", () => {
    const file = join(temp(), "x.lock");
    const old = lockText(owner({}));
    const fresh = lockText(owner({ pid: 4_000_006 }));
    writeFileSync(file, old);
    // The second waiter found the same old lock. It acts between the read and the delete of the first removal.
    // Before the removal lock, its removal and its new lock came in that gap, and the first removal deleted the new lock.
    let second: boolean | undefined;
    vi.mocked(readFileSync).mockImplementation(((path: string, options: unknown) => {
      const out = realRead(path, options as BufferEncoding);
      // The first read of an open file is the read of the lock: the other reads have a path
      if (typeof path === "number" && second === undefined) {
        second = removeIfSame(file, old);
        if (second) writeFileSync(file, fresh, { flag: "wx" });
      }
      return out;
    }) as typeof readFileSync);
    expect(removeIfSame(file, old)).toBe(true);
    // The first removal held the removal lock, so the second removal did not occur.
    expect(second).toBe(false);
    expect(existsSync(file)).toBe(false);
    // The second waiter tries again after its pause: the place is free, and its lock stays.
    writeFileSync(file, fresh, { flag: "wx" });
    expect(removeIfSame(file, old)).toBe(false);
    expect(readFileSync(file, "utf8")).toBe(fresh);
    expect(existsSync(removalLock(file))).toBe(false);
  });

  it("waits for the removal lock of another process, and removes a removal lock that is older than REMOVE_STALE_MS", () => {
    const file = join(temp(), "x.lock");
    const old = lockText(owner({}));
    writeFileSync(file, old);
    writeFileSync(removalLock(file), lockText(owner({ pid: 4_000_007 })));
    expect(removeIfSame(file, old)).toBe(false);
    expect(readFileSync(file, "utf8")).toBe(old);
    // The other process stopped in its removal: its removal lock goes after REMOVE_STALE_MS.
    age(removalLock(file), REMOVE_STALE_MS + 1_000);
    expect(removeIfSame(file, old)).toBe(true);
    expect(existsSync(file)).toBe(false);
    expect(existsSync(removalLock(file))).toBe(false);
  });

  it("tells that a missing file is gone, also in a missing folder", () => {
    const dir = temp();
    expect(removeIfSame(join(dir, "x.lock"), "text")).toBe(true);
    expect(existsSync(removalLock(join(dir, "x.lock")))).toBe(false);
    expect(removeIfSame(join(dir, "no-folder", "x.lock"), "text")).toBe(true);
  });
});

describe("the exit handler", () => {
  const ONE_TRY: WaitPolicy = { ...POLICY, pauseMs: 1, tries: 0 };

  it("removes each lock of this process, and leaves a file that another holder wrote", () => {
    const dir = temp();
    const mine = join(dir, "mine.lock");
    const taken = join(dir, "taken.lock");
    const first = acquireLock(mine, ONE_TRY).next();
    const second = acquireLock(taken, ONE_TRY).next();
    expect(first.done && second.done).toBe(true);
    const other = lockText(owner({ pid: 4_000_004 }));
    writeFileSync(taken, other);
    releaseHeld();
    expect(existsSync(mine)).toBe(false);
    expect(readFileSync(taken, "utf8")).toBe(other);
  });

  it("runs at process.exit() in a process that holds a lock", () => {
    const dir = temp();
    const mine = join(dir, "mine.lock");
    const taken = join(dir, "taken.lock");
    const other = lockText(owner({ pid: 4_000_005 }));
    const script = [
      `import { acquireLock } from ${JSON.stringify(new URL("../dist/lock.js", import.meta.url).href)};`,
      `import { writeFileSync } from "node:fs";`,
      `const policy = { staleMs: 120000, checkAfterMs: 10000, pauseMs: 1, tries: 0 };`,
      `if (!acquireLock(${JSON.stringify(mine)}, policy).next().done || !acquireLock(${JSON.stringify(taken)}, policy).next().done) process.exit(3);`,
      // Another holder takes the second file. The exit handler must leave it.
      `writeFileSync(${JSON.stringify(taken)}, ${JSON.stringify(other)});`,
      `process.exit(0);`,
    ].join("\n");
    const result = spawnProgramSync(process.execPath, ["--input-type=module", "-e", script], { windowsHide: false, encoding: "utf8" });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(existsSync(mine)).toBe(false);
    expect(readFileSync(taken, "utf8")).toBe(other);
  });
});

describe("a wait with real processes", () => {
  const policy: WaitPolicy = { staleMs: 120_000, checkAfterMs: 10_000, pauseMs: 20, tries: 1000 };

  it("removes at once the lock of a process that stopped", async () => {
    const file = join(temp(), "x.lock");
    writeFileSync(file, lockText(owner({ pid: await stoppedPid() })));
    const text = await acquireLockAsync(file, { ...policy, tries: 0 });
    expect(text).not.toBeNull();
    releaseLock(file, text ?? "");
    expect(existsSync(file)).toBe(false);
  }, 30_000);

  it("respects the lock of a live process, and gets the lock after the process stops", async () => {
    const file = join(temp(), "x.lock");
    const child = await sleeper();
    const record = lockText(owner({ pid: child.pid ?? 0, start: Date.now() }));
    writeFileSync(file, record);
    let got: string | null | undefined;
    const wait = acquireLockAsync(file, policy).then((text) => {
      got = text;
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(got).toBeUndefined();
    expect(readFileSync(file, "utf8")).toBe(record);
    // The test stops only the process that it started, by its process ID.
    process.kill(child.pid ?? 0);
    await wait;
    expect(readFileSync(file, "utf8")).toBe(got);
    releaseLock(file, got ?? "");
  }, 30_000);

  it("does not take a new process with the process ID of the owner for the owner", async () => {
    // Only Windows and Linux give the start time of a process.
    if (process.platform !== "win32" && process.platform !== "linux") return;
    const file = join(temp(), "x.lock");
    const child = await sleeper();
    writeFileSync(file, lockText(owner({ pid: child.pid ?? 0, at: new Date(Date.now() - 3_600_000).toISOString() })));
    age(file, 15_000);
    const text = await acquireLockAsync(file, { ...policy, tries: 0 });
    expect(text).not.toBeNull();
    releaseLock(file, text ?? "");
    expect(processRuns(child.pid ?? 0)).toBe(true);
  }, 60_000);

  it("ends with no lock when the waiter has no more need", async () => {
    const file = join(temp(), "x.lock");
    const other = lockText(owner({ pid: 4_000_008 }));
    writeFileSync(file, other);
    let asked = 0;
    const got = await acquireLockUnless(file, { ...policy, pauseMs: 1 }, () => ++asked === 3, () => true);
    expect(got).toEqual({ kind: "done" });
    expect(holds(file)).toBe(false);
    expect(readFileSync(file, "utf8")).toBe(other);
  });
});

describe("withFileLock", () => {
  const policy: WaitPolicy = { ...POLICY, pauseMs: 1, tries: 2 };

  it("does the work of the callers of one process one after the other, also after a work that fails", async () => {
    const file = join(temp(), "x.lock");
    const events: string[] = [];
    const work = (name: string, fails = false) => async (): Promise<string> => {
      events.push(`${name} starts`);
      expect(holds(file)).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 5));
      events.push(`${name} ends`);
      if (fails) throw new Error("the work failed");
      return name;
    };
    const busy = (): Error => new Error("busy");
    const results = await Promise.allSettled([withFileLock(file, policy, work("a"), busy), withFileLock(file, policy, work("b", true), busy), withFileLock(file, policy, work("c"), busy)]);
    expect(events).toEqual(["a starts", "a ends", "b starts", "b ends", "c starts", "c ends"]);
    expect(results.map((result) => result.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
    expect(existsSync(file)).toBe(false);
  });

  it("throws the error of the caller when another process keeps the lock, and does no work", async () => {
    const file = join(temp(), "x.lock");
    // The record of another computer: only its age tells something.
    writeFileSync(file, lockText(owner({ host: "another-box" })));
    let worked = false;
    const done = withFileLock(file, policy, async () => void (worked = true), () => new Error("another process pushes"));
    await expect(done).rejects.toThrow("another process pushes");
    expect(worked).toBe(false);
  });
});

describe("shell.lock.read", () => {
  // The time of a file has parts of a ms, and the clock has none. So a new file can have a time after the clock.
  it("gives a lock with a file time after the clock the age 0, and asks for the start time of its owner", async () => {
    const file = join(temp(), "x.lock");
    writeFileSync(file, lockText(selfOwner()));
    age(file, -60_000);
    expect(readLock(file)).toMatchObject({ kind: "owner", ageMs: 0 });
    if (process.platform !== "win32" && process.platform !== "linux") return;
    const child = await sleeper();
    writeFileSync(file, lockText(owner({ pid: child.pid ?? 0, at: new Date(Date.now() - 3_600_000).toISOString() })));
    age(file, -60_000);
    expect(await shellLockRead({ path: file, staleMs: 120_000 })).toMatchObject({ state: "free", reason: "pid-reused", ageMs: 0 });
  }, 60_000);

  it("tells that there is no lock, that a waiter respects the lock, or why a waiter removes it, and it changes nothing", async () => {
    const file = join(temp(), "x.lock");
    expect(await shellLockRead({ path: file, staleMs: 120_000 })).toEqual({ state: "none" });
    const mine = selfOwner();
    writeFileSync(file, lockText(mine));
    expect(await shellLockRead({ path: file, staleMs: 120_000 })).toMatchObject({ state: "held", owner: mine });
    writeFileSync(file, lockText(owner({ pid: await stoppedPid() })));
    expect(await shellLockRead({ path: file, staleMs: 120_000 })).toMatchObject({ state: "free", reason: "owner-stopped" });
    writeFileSync(file, "another text\n");
    age(file, 60_000);
    expect(await shellLockRead({ path: file, staleMs: 120_000 })).toMatchObject({ state: "held" });
    expect(await shellLockRead({ path: file, staleMs: 1_000 })).toMatchObject({ state: "free", reason: "stale" });
    expect(readFileSync(file, "utf8")).toBe("another text\n");
    // A live process that started after the write of the lock is not its owner.
    if (process.platform !== "win32" && process.platform !== "linux") return;
    const child = await sleeper();
    writeFileSync(file, lockText(owner({ pid: child.pid ?? 0, at: new Date(Date.now() - 3_600_000).toISOString() })));
    expect(await shellLockRead({ path: file, staleMs: 120_000 })).toMatchObject({ state: "free", reason: "pid-reused" });
  }, 60_000);
});

describe("the telemetry of a lock", () => {
  const capture = captureTelemetry();
  const policy: WaitPolicy = { ...POLICY, pauseMs: 1, tries: 2 };
  const outcomes = async (): Promise<unknown[]> => (await capture.metricPoints()).filter((point) => point.name === FILE_LOCK_WAIT).map((point) => point.attributes[FILE_LOCK_ATTRIBUTES.outcome]);
  const spans = async (): Promise<Awaited<ReturnType<typeof capture.spans>>> => (await capture.spans()).filter((span) => span.instrumentationScope.name === FILE_LOCK_SCOPE);

  let unregister: () => void;

  beforeEach(() => {
    unregister = capture.register();
  });
  afterEach(async () => {
    unregister();
    await capture.reset();
  });
  afterAll(async () => {
    await capture.shutdown();
  });

  it("gives a point and no span for a free lock", async () => {
    const file = join(temp(), "free.lock");
    releaseLock(file, (await acquireLockAsync(file, policy)) ?? "");
    expect(await outcomes()).toEqual(["held"]);
    expect(await spans()).toEqual([]);
  });

  it("gives a span with the base name for a wait with a pause, and an error status at the end of the tries", async () => {
    const dir = temp();
    const file = join(dir, "busy.lock");
    writeFileSync(file, lockText(owner({ host: "another-box" })));
    expect(await acquireLockAsync(file, policy)).toBeNull();
    expect(await outcomes()).toEqual(["timeout"]);
    const [span, ...more] = await spans();
    expect(more).toEqual([]);
    expect(span?.name).toBe("file_lock.wait");
    expect(span?.attributes).toEqual({ [FILE_LOCK_ATTRIBUTES.outcome]: "timeout", [FILE_LOCK_ATTRIBUTES.name]: "busy.lock" });
    expect(span?.status).toEqual({ code: 2 });
  });

  it("gives a record for the removal of the lock of another holder, with no folder and no owner", async () => {
    const dir = temp();
    const file = join(dir, "old.lock");
    writeFileSync(file, lockText(owner({})));
    const text = await acquireLockAsync(file, policy, (pid) => pid !== 4_000_000);
    releaseLock(file, text ?? "");
    const records = (await capture.logRecords()).filter((record) => record.eventName === FILE_LOCK_FREED_EVENT);
    expect(records).toHaveLength(1);
    expect(records[0]?.attributes).toMatchObject({ [FILE_LOCK_ATTRIBUTES.name]: "old.lock", [FILE_LOCK_ATTRIBUTES.reason]: "owner-stopped" });
    expect(JSON.stringify([records[0]?.body, records[0]?.attributes])).not.toContain(dir);
  });

  it("gives the class of the error of a wait that fails, and the outcome of a wait with no more need", async () => {
    await expect(acquireLockAsync(join(temp(), "no-folder", "x.lock"), policy)).rejects.toMatchObject({ code: "ENOENT" });
    const points = (await capture.metricPoints()).filter((point) => point.name === FILE_LOCK_WAIT);
    expect(points.map((point) => point.attributes)).toEqual([{ [FILE_LOCK_ATTRIBUTES.outcome]: "error", [FILE_LOCK_ATTRIBUTES.errorType]: "ENOENT" }]);
    const file = join(temp(), "x.lock");
    writeFileSync(file, lockText(owner({ host: "another-box" })));
    await acquireLockUnless(file, policy, () => true);
    expect(await outcomes()).toContain("abandoned");
  });
});
