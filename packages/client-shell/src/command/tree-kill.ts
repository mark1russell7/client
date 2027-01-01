/**
 * End a child process and all the processes that it started (deep dive WRP-10).
 *
 * `child.kill()` reaches only the direct child. On Windows it calls `TerminateProcess`, so the
 * grandchildren keep running (a `pnpm` that starts `node`, a `vite` that starts `esbuild`).
 * - On Windows, `taskkill /T /F` ends the tree of the process id.
 * - Elsewhere, the child starts in its own process group (`detached`), and a signal to the
 *   negative pid reaches every process of the group. The group can outlive the child: a
 *   descendant keeps it. The signal then goes to the group while a process of the group lives.
 *
 * `endCommand()` is the one end of a command: a signal, then SIGKILL after a grace, then the close of the output pipes. Each
 * command form uses it, so a call always settles.
 *
 * The module also records each live child. When the host process ends (a normal exit, or
 * SIGINT, SIGTERM or SIGHUP), it ends each recorded tree, so no child keeps running alone. At a
 * signal, the trees first get that signal and a grace, so a program can remove its lock files. At a
 * normal exit there is no time to wait, and the trees get SIGKILL.
 *
 * A signal kills the trees only when no other handler owns the signal. A host under `run()` of
 * `@mark1russell7/service` owns its signals: the drain aborts each call, and the abort of a
 * procedure kills its tree, so its stream ends in band. The exit hook then kills each tree that
 * still runs at the exit.
 *
 * One process can have two copies of this module, for example of two versions of the package. Each copy has its own children
 * and its own handler. The copies know each other through `shared`, so a copy does not take the handler of another copy as
 * the owner of the signal. The package `signal-exit` leaves a signal to each other handler, so it is no owner too. Without
 * these two rules, no handler ended the host at a signal.
 */

import { execFile, spawnSync, type ChildProcess, type SpawnSyncOptions } from "node:child_process";
import { systemProgram } from "./program.js";
import { MAX_DELAY_MS } from "./time-limit.js";

const WINDOWS = process.platform === "win32";

/**
 * The full path of `taskkill.exe` in the system folder. A bare name started a `taskkill.exe` of
 * the working folder of the host first.
 */
const TASKKILL = WINDOWS ? systemProgram("taskkill.exe") : "taskkill";

/**
 * True when a child must start with `detached: true`. On POSIX, `detached` puts the child in a
 * new process group, which `killTree` needs. On Windows, `detached` opens a new console.
 */
export const OWN_PROCESS_GROUP: boolean = !WINDOWS;

function running(child: ChildProcess): boolean {
  return child.pid !== undefined && child.exitCode === null && child.signalCode === null;
}

/**
 * True when a process of the group of `pid` lives. The id of a group stays reserved while a
 * process of the group lives, so a signal to the group then reaches only that group.
 */
function groupLives(pid: number | undefined): boolean {
  if (WINDOWS || pid === undefined) return false;
  try {
    process.kill(-pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** True when a process with this id is in the process table, also a process of another user. */
function processLives(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/**
 * This function signals the group of a child that ended, while a process of the group lives. It
 * does nothing on Windows, where the tree of an ended process is not known.
 *
 * The system gives no new process the id of a group that lives. Node read the end of the child, so a process with the id of
 * the child is a new process, and the group of this id is the group of that process. It gets no signal.
 */
export function signalOrphans(child: ChildProcess, signal: NodeJS.Signals | number): void {
  const pid = child.pid;
  if (pid === undefined || !groupLives(pid) || processLives(pid)) return;
  try {
    process.kill(-pid, signal);
  } catch {
    // The group ended in the meantime
  }
}

/**
 * This function kills the process tree of `child`. When the child ended and a descendant keeps
 * its process group (POSIX), the function signals that group.
 */
export function killTree(child: ChildProcess, signal: NodeJS.Signals | number = "SIGTERM"): void {
  if (!running(child)) {
    signalOrphans(child, signal);
    return;
  }
  const pid = child.pid!;
  if (WINDOWS) {
    execFile(TASKKILL, ["/T", "/F", "/PID", String(pid)], { windowsHide: true }, (error) => {
      // taskkill fails when the process ended in the meantime, or when taskkill is missing
      if (error && running(child)) child.kill(signal);
    });
    return;
  }
  try {
    process.kill(-pid, signal);
  } catch {
    // The child is not a group leader (it did not start detached): kill only the child
    child.kill(signal);
  }
}

/** The time that `taskkill` gets at the end of the host, in milliseconds. */
const TASKKILL_LIMIT_MS = 5000;

/**
 * This function ends the tree of `child` with `taskkill` on Windows, and it waits. `spawnSync` does not throw: a program that is
 * missing, that failed or that passed its time is in the result. Then the function ends the child alone.
 */
export function taskkillSync(child: Pick<ChildProcess, "pid" | "kill">, run: (program: string, args: string[], options: SpawnSyncOptions) => { readonly error?: Error | undefined; readonly status: number | null } = spawnSync): void {
  const { error, status } = run(TASKKILL, ["/T", "/F", "/PID", String(child.pid)], { windowsHide: true, stdio: "ignore", timeout: TASKKILL_LIMIT_MS });
  if (error !== undefined || status !== 0) child.kill("SIGKILL");
}

/** The synchronous form, for the exit of the host, when callbacks do not run any more. */
function killTreeSync(child: ChildProcess): void {
  if (!running(child)) {
    signalOrphans(child, "SIGKILL");
    return;
  }
  const pid = child.pid!;
  try {
    if (WINDOWS) {
      taskkillSync(child);
    } else {
      process.kill(-pid, "SIGKILL");
    }
  } catch {
    try {
      child.kill("SIGKILL");
    } catch {
      // The process ended
    }
  }
}

// =============================================================================
// The end of a command
// =============================================================================

/**
 * The default time from the first signal to SIGKILL, in milliseconds. The end of a process after SIGKILL gets the same time.
 * It is the grace that the stop of the process registry always had.
 */
export const END_GRACE_MS = 5000;

/**
 * The time in milliseconds that the output pipes get after the end of the child, at a time limit,
 * an abort or a stop. The data in the pipes arrives in this time.
 */
const PIPE_DRAIN_MS = 250;

/** The time in milliseconds between two looks at a process group that outlives its child. */
const GROUP_LOOK_MS = 50;

/** The time in milliseconds that the host stays for a signal that it sent to itself. The signal usually ends it in the next turn. */
const SIGNAL_TURN_MS = 1000;

/** The options of `endCommand`. */
export interface EndCommandOptions {
  /** The first signal (default: `SIGTERM`). */
  readonly signal?: NodeJS.Signals | number | undefined;
  /** The time from the first signal to SIGKILL, in milliseconds (default: `END_GRACE_MS`). With 0, SIGKILL follows at once. */
  readonly graceMs?: number | undefined;
  /** The time that the output pipes get after the end of the child, in milliseconds (default: 250). */
  readonly drainMs?: number | undefined;
  /** This function runs when the child did not end after SIGKILL. No `close` event tells the end then, so the caller settles its call here. */
  readonly noEnd?: (() => void) | undefined;
}

/** The commands that got the signal of `endCommand`, with the `noEnd` functions of the callers. */
const endings = new Map<ChildProcess, Set<() => void>>();

/** The first signal of the end of each command that `endCommand` ended. */
const firstSignals = new WeakMap<ChildProcess, NodeJS.Signals>();

/**
 * This function gives the first signal that `endCommand` sent to a command, or `undefined`. The end of the host at a signal
 * uses `endCommand` too, and the command form does not know of it. A program can exit with 0 after such a signal, so
 * the form reads the stop here.
 */
export function stopSignal(child: ChildProcess): NodeJS.Signals | undefined {
  return firstSignals.get(child);
}

/**
 * This function ends a command at its time limit, its abort or its stop, in these steps:
 * 1. The process tree gets the first signal.
 * 2. After the grace, each process of the tree that is alive gets SIGKILL. This is also true for a descendant that ignored
 *    the signal while the child ended.
 * 3. After the end of the child, the output pipes get `drainMs`, then the function closes them. Thus a descendant that
 *    keeps the pipes (a process outside the group of the child) does not hold the command. The `close` event follows.
 * 4. When the child is alive after SIGKILL and one more grace, the function closes the pipes and calls `noEnd`. An example
 *    is a program of another user, which this process cannot signal.
 *
 * A second call for the same child sends its signal, and the first grace goes on.
 *
 * Windows has no process groups and no SIGTERM. There, `taskkill /T /F` ends the tree at once at step 1, and the program
 * cannot ignore it. Step 2 does the same again for a child that is alive. After the end of the child, its descendants
 * are not known, so only step 3 applies to them.
 */
export function endCommand(child: ChildProcess, options: EndCommandOptions = {}): void {
  const { signal = "SIGTERM", graceMs = END_GRACE_MS, drainMs = PIPE_DRAIN_MS, noEnd } = options;
  if (child.pid === undefined) return;
  if (typeof signal === "string" && !firstSignals.has(child)) firstSignals.set(child, signal);
  killTree(child, signal);
  const before = endings.get(child);
  if (before !== undefined) {
    if (noEnd !== undefined) before.add(noEnd);
    return;
  }
  const settle = new Set(noEnd === undefined ? [] : [noEnd]);
  endings.set(child, settle);
  // The caller can stop a child that ended with its pipes: then no `close` follows, and only its group can live
  let closed = !running(child) && child.stdio.every((stream) => stream?.closed !== false);
  let forced = false;
  let last: NodeJS.Timeout | undefined;
  let drain: NodeJS.Timeout | undefined;
  const closePipes = (): void => {
    child.stdout?.destroy();
    child.stderr?.destroy();
  };
  const done = (): void => {
    clearTimeout(kill);
    clearTimeout(last);
    clearTimeout(drain);
    endings.delete(child);
    if (closed) forget(child);
  };
  const kill = setTimeout(() => {
    forced = true;
    killTree(child, "SIGKILL");
    if (closed) {
      done();
      return;
    }
    last = setTimeout(() => {
      closePipes();
      // The host does not wait for a process that it cannot end
      child.unref();
      done();
      // No signal ends this process, so the end of the host does not wait for it
      forget(child);
      for (const call of settle) call();
    }, END_GRACE_MS);
  }, Math.min(graceMs, MAX_DELAY_MS));

  /** This function waits for the end of the group, at most until SIGKILL. The timers do not hold the host: its exit kills the group. */
  const look = (): void => {
    if (forced || !groupLives(child.pid)) done();
    else last = setTimeout(look, GROUP_LOOK_MS).unref();
  };
  const ended = (): void => {
    closed = true;
    clearTimeout(drain);
    clearTimeout(last);
    kill.unref();
    look();
  };
  if (closed) {
    ended();
    return;
  }
  const exited = (): void => {
    drain = setTimeout(closePipes, Math.min(drainMs, MAX_DELAY_MS));
  };
  if (running(child)) child.once("exit", exited);
  else exited();
  child.once("close", ended);
}

// =============================================================================
// The live children, and the hooks that end them when the host ends
// =============================================================================

const live = new Set<ChildProcess>();
const SIGNALS: readonly NodeJS.Signals[] = ["SIGINT", "SIGTERM", "SIGHUP"];
let hooked = false;
/** The state that all copies of this module in the process have together. */
interface SharedHooks {
  /** The signal handler of each copy that has live children. */
  readonly handlers: Set<(signal: NodeJS.Signals) => void>;
  /** The signal that ends the host now. */
  signal?: NodeJS.Signals | undefined;
}

const SHARED = Symbol.for("@procedures/shell host signal hooks");
const shared: SharedHooks = ((globalThis as { [SHARED]?: SharedHooks })[SHARED] ??= { handlers: new Set() });

/**
 * This function gives the count of the handlers of `signal-exit` for each signal. Each version adds one handler for each
 * signal, and it keeps the count in an emitter that all its copies have together.
 */
function signalExitHandlers(): number {
  const emitters = [
    (globalThis as { [key: symbol]: unknown })[Symbol.for("signal-exit emitter")],
    (process as unknown as { __signal_exit_emitter__?: unknown }).__signal_exit_emitter__,
  ];
  let count = 0;
  for (const emitter of emitters) {
    const own = (emitter as { count?: unknown } | null | undefined)?.count;
    if (typeof own === "number") count += own;
  }
  return count;
}

/** This function tells if a handler outside this package owns the signal. */
function ownedByOther(signal: NodeJS.Signals): boolean {
  const ours = process.listeners(signal).filter((listener) => shared.handlers.has(listener as (signal: NodeJS.Signals) => void)).length;
  return process.listenerCount(signal) - ours - signalExitHandlers() > 0;
}

/** The end of the host after a signal, while the trees have their grace. */
let ending: { readonly signal: NodeJS.Signals; readonly now: () => void } | undefined;

function killAll(): void {
  for (const child of live) killTreeSync(child);
  live.clear();
}

function onExit(): void {
  killAll();
}

/**
 * The handler of SIGINT, SIGTERM and SIGHUP. Another handler of the signal (the runner of the
 * service, or the interrupt of `mark`) owns the stop: this handler then does nothing. Before, it
 * killed each tree at the signal, before the drain, so a stream ended with `done` and not in band.
 *
 * As the only handler, it ends the host as Node does without a handler, but after the trees. Each
 * tree gets the signal, and the host ends when the last tree ends. After `graceMs`, or at a second
 * signal, the trees that are alive get SIGKILL. Before, each tree got SIGKILL at once, and a git
 * that ended in this way left its `index.lock`. When the process has more copies of this module, the last copy ends the host.
 */
export function onSignal(signal: NodeJS.Signals, graceMs: number = END_GRACE_MS): void {
  if (ownedByOther(signal)) return;
  if (ending !== undefined) {
    ending.now();
    return;
  }
  const now = (): void => {
    ending = undefined;
    clearTimeout(timer);
    killAll();
    unhook();
    if (shared.handlers.size > 0) return;
    shared.signal = undefined;
    process.kill(process.pid, signal);
    // A handler of `signal-exit` gets the signal in a later turn of the event loop. Without this timer, a host with no other
    // work exits with 0 before that turn.
    if (process.listenerCount(signal) > 0) setTimeout(() => undefined, SIGNAL_TURN_MS);
  };
  const timer = setTimeout(now, graceMs);
  ending = { signal, now };
  shared.signal = signal;
  for (const child of [...live]) endCommand(child, { signal, graceMs });
  if (live.size === 0) now();
}

/** The listener of the signals. Node gives it the number of the signal too, and that is no grace. */
const onHostSignal = (signal: NodeJS.Signals): void => onSignal(signal);

function hook(): void {
  if (hooked) return;
  hooked = true;
  process.on("exit", onExit);
  shared.handlers.add(onHostSignal);
  for (const signal of SIGNALS) process.on(signal, onHostSignal);
}

function unhook(): void {
  if (!hooked) return;
  hooked = false;
  process.off("exit", onExit);
  shared.handlers.delete(onHostSignal);
  for (const signal of SIGNALS) process.off(signal, onHostSignal);
}

/** This function removes the record of a child that ended. After the last one, the hooks go, or the host ends when a signal asked for it. */
function forget(child: ChildProcess): void {
  live.delete(child);
  if (live.size > 0) return;
  if (ending !== undefined) ending.now();
  else unhook();
}

/**
 * This function records a child until it and its output pipes end (`close`). A descendant can
 * keep the pipes after the end of the child. After `endCommand`, the record stays until the group of
 * the child ends too. While at least one child is recorded, the hooks end the recorded trees when
 * the host ends. With no recorded child, the host has no hooks.
 */
export function track(child: ChildProcess): void {
  if (!running(child)) return;
  live.add(child);
  hook();
  child.once("close", () => {
    if (!endings.has(child)) forget(child);
  });
  // The host ends: a command that starts now ends too, so it does not use the whole grace
  if (ending !== undefined) endCommand(child, { signal: ending.signal });
  else if (shared.signal !== undefined) onSignal(shared.signal);
}
