/**
 * `@procedures/git/network`: the git commands that use the network, for example push and fetch, with a time limit. At the limit, the
 * whole process tree of git stops, not only git. The tree has `git-remote-https` and the credential helper.
 *
 * Reason: a push can hang on a credential helper that waits for a person in a window. The time limit of `spawnSync` stops
 * only git itself. The helper of git stays, and its window stays.
 *
 * Thus each push and fetch here:
 * - gets the credential helper of the GitHub CLI first (`GH_CREDENTIAL_ARGS`). No helper of the system starts, so no window
 *   waits for a person. The global configuration does not change.
 * - stops its whole tree at its time limit. The tree has no helper of the system, so the stop does not reach one.
 *
 * A synchronous caller cannot wait for a promise. `runNetworkGitSync` does the same command in a worker thread and blocks
 * with `Atomics.wait` until the worker gives the result. A worker is a thread of this process, so it starts no program.
 *
 * This entry point registers no procedures. The procedures of these commands are `git.push` and `git.fetch`.
 */

import { MessageChannel, receiveMessageOnPort, Worker } from "node:worker_threads";
import { didNotStart, runCommand, startCommandSpan, stopWords, type CommandOptions, type CommandResult } from "@procedures/shell/command";
import { gitSubcommand } from "./shared-tree.js";
import { startStep, type StepTimer } from "./step-duration.js";

export {
  /** @deprecated Import it from `@procedures/git/shared-tree`. A later version removes this name from this entry. */
  gitSubcommand,
} from "./shared-tree.js";

/**
 * The credential helper of the GitHub CLI, for one command. The first pair empties the list of helpers for the command, so
 * the helper of the system does not start. The GitHub CLI keeps its own login.
 */
export const GH_CREDENTIAL_ARGS: readonly string[] = Object.freeze(["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential"]);

/** The git commands that use the network. A command with a list uses it only for these words after the command. */
const NETWORK_COMMANDS: ReadonlyMap<string, readonly string[] | true> = new Map<string, readonly string[] | true>([
  ["push", true],
  ["fetch", true],
  ["pull", true],
  ["clone", true],
  ["ls-remote", true],
  ["remote", ["update", "show", "prune"]],
  ["submodule", ["update", "add"]],
]);

/** This function tells if a git command uses the network, for example a push, a fetch, a pull, a clone or `remote update`. */
export const isNetworkGit = (args: readonly string[]): boolean => {
  const rule = NETWORK_COMMANDS.get(gitSubcommand(args));
  if (rule === undefined || rule === true) return rule === true;
  const at = args.findIndex((_, index) => gitSubcommand(args.slice(0, index + 1)) !== "");
  const action = args.slice(at + 1).find((arg) => !arg.startsWith("-"));
  return action !== undefined && rule.includes(action);
};

/** The default time limit of a push or a fetch, in milliseconds. A usual push or fetch of a small change ends in some seconds. */
export const GIT_NETWORK_MS: number = 20_000;

/**
 * This function gives the time limit of a git command: `GIT_NETWORK_MS` for a push or a fetch, else none.
 *
 * @deprecated Use `isNetworkGit` and `GIT_NETWORK_MS`. A later version removes this name.
 */
export const gitTimeoutOf = (args: readonly string[]): number | undefined => (["push", "fetch"].includes(gitSubcommand(args)) ? GIT_NETWORK_MS : undefined);

/** The name of a credential helper in a `-c` pair, also the helper of one host: `credential.https://example.com.helper`. */
const HELPER_PAIR = /^credential\.(?:.*\.)?helper(?:=|$)/i;

/**
 * This function gives the arguments of a network command with `GH_CREDENTIAL_ARGS` first. A caller that names a credential helper
 * in its own `-c` pairs keeps its arguments as they are. Other pairs of the caller come after `GH_CREDENTIAL_ARGS`.
 */
export const networkArgs = (args: readonly string[]): readonly string[] =>
  args.some((arg, index) => args[index - 1] === "-c" && HELPER_PAIR.test(arg) && gitSubcommand(args.slice(0, index + 1)) === "") ? args : [...GH_CREDENTIAL_ARGS, ...args];

/** One network git command: the checkout, the arguments after `git -C <root>`, the added variables and the input. */
export interface NetworkGitCall {
  readonly root: string;
  readonly args: readonly string[];
  readonly env?: Readonly<Record<string, string>> | undefined;
  readonly input?: string | undefined;
}

/** The end of a network git command. `started` is false when git did not start: then `out` is the start error. */
export interface NetworkGitOutcome {
  readonly started: boolean;
  readonly ok: boolean;
  readonly out: string;
}

/** The text of a command that passed its time limit. */
const limitText = (args: readonly string[], ms: number): string => `git ${gitSubcommand(args)} passed its time limit of ${ms / 1000} s`;

/**
 * This function gives the outcome of a result of `runCommand`. When git did not end by itself, or when its output is not whole,
 * the last line of `out` tells it.
 */
export function outcomeOf(args: readonly string[], result: CommandResult, limitMs: number = GIT_NETWORK_MS): NetworkGitOutcome {
  if (didNotStart(result) && result.error !== undefined) return { started: false, ok: false, out: result.error };
  if (result.timedOut === true) return { started: true, ok: false, out: limitText(args, limitMs) };
  const stop = stopWords(result);
  const notes = [
    ...(stop === undefined ? [] : [`git ${gitSubcommand(args)} did not end by itself: ${stop}`]),
    ...(result.truncated === undefined ? [] : [`The output of git ${gitSubcommand(args)} is not whole: it passed its limit`]),
  ];
  return { started: true, ok: result.success, out: [`${result.stdout}${result.stderr}`.trim(), ...notes].filter((line) => line !== "").join("\n") };
}

/** The options of `runCommand` for a network command. They are plain data, so a worker can take them. */
function commandOf(call: NetworkGitCall, limitMs: number): NetworkGitCommand {
  // The blocked thread of the synchronous form cannot wait with no limit for a git that hangs
  if (!(limitMs > 0)) throw new RangeError(`The time limit of a network command is a count of milliseconds over 0, and not ${limitMs}`);
  return {
    args: ["-C", call.root, ...networkArgs(call.args)],
    env: { ...call.env },
    ...(call.input === undefined ? {} : { input: call.input }),
    timeout: limitMs,
    maxOutputBytes: 16 * 1024 * 1024,
  };
}

/**
 * The options of `runCommand` that a worker thread can take.
 *
 * Deprecated: each value of `env` is a text. In a later version, a value can be undefined, which removes the variable of the host.
 */
export type NetworkGitCommand = Pick<CommandOptions, "args" | "timeout" | "maxOutputBytes"> & { env: Record<string, string>; input?: string };

/** The options of `runNetworkGit`. */
export interface NetworkGitOptions {
  /** When the signal aborts, the whole tree of git stops. Then the outcome is not ok, and its text tells the abort. */
  readonly signal?: AbortSignal | undefined;
}

/** This function writes the point of a network command, and gives its outcome. */
function measured(timer: StepTimer, result: CommandResult, outcome: NetworkGitOutcome): NetworkGitOutcome {
  const end = result.timedOut === true ? "timeout" : result.aborted === true ? "aborted" : !outcome.started ? "no_start" : outcome.ok ? "ok" : "failed";
  timer.end(end, end === "ok" ? undefined : end);
  return outcome;
}

/** This function starts a network git command. At the time limit, the whole tree of git stops. It throws for a limit that is not over 0. */
export async function runNetworkGit(call: NetworkGitCall, limitMs: number = GIT_NETWORK_MS, options: NetworkGitOptions = {}): Promise<NetworkGitOutcome> {
  const command = commandOf(call, limitMs);
  const timer = startStep("git.network");
  const result = await runCommand("git", { ...command, signal: options.signal });
  return measured(timer, result, outcomeOf(call.args, result, limitMs));
}

/** The data that `runNetworkGitSync` gives to its worker. */
export interface NetworkGitWorkerData {
  readonly command: NetworkGitCommand;
  /** One Int32 cell: the worker sets it to 1 after it posts the result. */
  readonly done: SharedArrayBuffer;
}

/**
 * The time over the limit that the synchronous wait gives the worker, in milliseconds. The worker starts and stops the tree of
 * git in this time. After it, the call fails, and the worker stops.
 */
export const WORKER_MARGIN_MS: number = 10_000;

/** The time that the worker has for the stop of the tree of git after the margin, in milliseconds. */
const WORKER_STOP_MS = 6_000;

/** The file of the worker. The source of this module has a TypeScript worker, and the build has a JavaScript worker. */
const WORKER_FILE = import.meta.url.endsWith(".ts") ? "./network-worker.ts" : "./network-worker.js";

/**
 * This function starts a network git command and blocks until it ends, for a synchronous caller. The command starts in a
 * worker thread, so the time limit stops the whole tree of git here too. The span of the command is a span of this thread: a
 * worker has no SDK and no active span. The function throws for a limit that is not over 0.
 */
export function runNetworkGitSync(call: NetworkGitCall, limitMs: number = GIT_NETWORK_MS): NetworkGitOutcome {
  const command = commandOf(call, limitMs);
  const timer = startStep("git.network");
  const span = startCommandSpan("git", command);
  const done = new SharedArrayBuffer(4);
  const { port1, port2 } = new MessageChannel();
  const data: NetworkGitWorkerData = { command: { ...command, env: { ...span.env, ...command.env } }, done };
  const worker = new Worker(new URL(WORKER_FILE, import.meta.url), { workerData: { ...data, port: port2 }, transferList: [port2] });
  try {
    Atomics.wait(new Int32Array(done), 0, 0, limitMs + WORKER_MARGIN_MS);
    const message = receiveMessageOnPort(port1) as { message: CommandResult } | undefined;
    if (message === undefined) {
      // The end of a worker stops no program, so the worker must stop the tree of git first
      const open = Atomics.load(new Int32Array(done), 0);
      port1.postMessage("stop");
      Atomics.wait(new Int32Array(done), 0, open, WORKER_STOP_MS);
      span.end({ code: null, timedOut: true });
      timer.end("timeout", "timeout");
      return { started: true, ok: false, out: `${limitText(call.args, limitMs)}, and its worker gave no result` };
    }
    const result = message.message;
    span.stderr(result.error ?? result.stderr);
    const startError = result.error === undefined ? undefined : { code: result.errorCode };
    span.end({ code: result.signal === undefined ? result.exitCode : null, signal: result.signal, timedOut: result.timedOut, startError });
    return measured(timer, result, outcomeOf(call.args, result, limitMs));
  } finally {
    port1.close();
    void worker.terminate();
  }
}
