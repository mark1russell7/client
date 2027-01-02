/**
 * `@procedures/git/network`: the git commands that use the network, push and fetch, with a time limit. At the limit, the
 * whole process tree of git stops, not only git. The tree has `git-remote-https` and the credential helper.
 *
 * Reason: a push can hang on a credential helper that waits for a person in a window. The time limit of `spawnSync` stops
 * only git itself. The helper of git stays, and its window stays.
 *
 * Thus each push and fetch here:
 * - gets the credential helper of the GitHub CLI first (`GH_CREDENTIAL_ARGS`). No helper of the system starts, so no window
 *   waits for a person. The global configuration does not change.
 * - asks nothing (`NO_PROMPT_ENV`, `NO_ASK_ARGS`), so no program of the system asks for a password in a window.
 * - stops its whole tree at its time limit. The tree has no helper of the system, so the stop does not reach one.
 *
 * A synchronous caller cannot wait for a promise. `runNetworkGitSync` does the same command in a worker thread and blocks
 * with `Atomics.wait` until the worker gives the result. A worker is a thread of this process, so it starts no program.
 *
 * This entry point registers no procedures. The procedures of these commands are `git.push` and `git.fetch`.
 */

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MessageChannel, receiveMessageOnPort, Worker } from "node:worker_threads";
import { runCommand, startCommandSpan, type CommandOptions, type CommandResult } from "@procedures/shell/command";
import { gitCommand, type GitCommand } from "./command.js";
import { gitSubcommand } from "./shared-tree.js";
import { urlRedactor } from "./url-credentials.js";

export { gitSubcommand } from "./shared-tree.js";

/**
 * The credential helper of the GitHub CLI, for one command. The first pair empties the list of helpers for the command, so
 * the helper of the system does not start. The GitHub CLI keeps its own login.
 */
export const GH_CREDENTIAL_ARGS: readonly string[] = Object.freeze(["-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential"]);

/**
 * The variables that stop each question to a person: of git on a terminal, of Git Credential Manager, and of the programs that ask
 * for a password. An empty `GIT_ASKPASS` is stronger than `core.askPass` and `SSH_ASKPASS`, and it starts no program.
 */
export const NO_PROMPT_ENV: Readonly<Record<string, string>> = Object.freeze({
  GIT_TERMINAL_PROMPT: "0",
  GCM_INTERACTIVE: "never",
  GIT_ASKPASS: "",
  SSH_ASKPASS: "",
  SSH_ASKPASS_REQUIRE: "never",
});

/** The `-c` option that turns off the program for passwords of the configuration. */
export const NO_ASK_ARGS: readonly string[] = Object.freeze(["-c", "core.askPass="]);

/** This function tells if a git command uses the network: a push or a fetch. */
export const isNetworkGit = (args: readonly string[]): boolean => {
  const command = gitSubcommand(args);
  return command === "push" || command === "fetch";
};

/** The default time limit of a push or a fetch, in milliseconds. A usual push or fetch of a small change ends in some seconds. */
export const GIT_NETWORK_MS: number = 20_000;

/** This function gives the time limit of a git command: `GIT_NETWORK_MS` for a command that uses the network, else none. */
export const gitTimeoutOf = (args: readonly string[]): number | undefined => (isNetworkGit(args) ? GIT_NETWORK_MS : undefined);

/**
 * This function gives the arguments of a network command with `GH_CREDENTIAL_ARGS` first. A caller that gives its own
 * `-c` pairs first keeps them as they are.
 */
export const networkArgs = (args: readonly string[]): readonly string[] => (args[0] === "-c" ? args : [...GH_CREDENTIAL_ARGS, ...args]);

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

/** This function gives the outcome of a result of `runCommand`. The text of a command that failed has a mark in place of each credential of a URL. */
export function outcomeOf(args: readonly string[], result: CommandResult, limitMs: number = GIT_NETWORK_MS): NetworkGitOutcome {
  if (result.error !== undefined) return { started: false, ok: false, out: urlRedactor(args)(result.error) };
  if (result.timedOut === true) return { started: true, ok: false, out: limitText(args, limitMs) };
  const out = `${result.stdout}${result.stderr}`.trim();
  return { started: true, ok: result.success, out: result.success ? out : urlRedactor(args)(out) };
}

/** The options of `runCommand` for a network command. They are plain data, so a worker can take them. */
function commandOf(call: NetworkGitCall, limitMs: number): GitCommand & { input?: string } {
  const facts = { root: call.root, env: { ...NO_PROMPT_ENV, ...call.env }, timeout: limitMs, maxOutputBytes: 16 * 1024 * 1024 };
  return { ...gitCommand([...NO_ASK_ARGS, ...networkArgs(call.args)], facts), ...(call.input === undefined ? {} : { input: call.input }) };
}

/**
 * The options of `runCommand` that a worker thread can take.
 *
 * Deprecated: each value of `env` is a text. In a later version, a value can be undefined, which removes the variable of the host.
 */
export type NetworkGitCommand = Pick<CommandOptions, "args" | "timeout" | "maxOutputBytes"> & { env: Record<string, string>; input?: string };

/** This function starts a network git command. At the time limit, the whole tree of git stops. */
export async function runNetworkGit(call: NetworkGitCall, limitMs: number = GIT_NETWORK_MS): Promise<NetworkGitOutcome> {
  return outcomeOf(call.args, await runCommand("git", commandOf(call, limitMs)), limitMs);
}

/** The data that `runNetworkGitSync` gives to its worker. */
export interface NetworkGitWorkerData {
  readonly command: NetworkGitCommand;
  /** One Int32 cell: the worker sets it to 2 when its code starts, and to 1 after it posts the result. The thread sets it to 3 when it waits no more. */
  readonly done: SharedArrayBuffer;
}

/**
 * The time over the limit that the synchronous wait gives the worker, in milliseconds: for the start of the worker and the
 * stop of the tree. After it, the call fails, and the worker stops.
 */
export const WORKER_MARGIN_MS: number = 10_000;

/** The time that the synchronous form waits for the first line of its worker, in milliseconds. */
export const WORKER_START_MS: number = 10_000;

/** The options of the worker of `runNetworkGitSync`. */
export interface NetworkGitSyncOptions {
  /** The file of the worker. A program in one file, made by a bundler, gives the place of its copy of `network-worker.js`. */
  readonly workerFile?: URL | undefined;
  /** The time for the start of the worker, in milliseconds. The default is `WORKER_START_MS`. */
  readonly startMs?: number | undefined;
}

/** The file of the worker. The source of this module has a TypeScript worker, and the build has a JavaScript worker. */
const WORKER_FILE = import.meta.url.endsWith(".ts") ? "./network-worker.ts" : "./network-worker.js";

/**
 * This function starts a network git command and blocks until it ends, for a synchronous caller. The command starts in a
 * worker thread, so the time limit stops the whole tree of git here too. The span of the command is a span of this thread,
 * because a worker does not have the SDK or the active span of this thread.
 *
 * A worker that does not start is no fault of the network. Then `started` is false, and `out` names the file of the worker.
 */
export function runNetworkGitSync(call: NetworkGitCall, limitMs: number = GIT_NETWORK_MS, options: NetworkGitSyncOptions = {}): NetworkGitOutcome {
  const { workerFile = new URL(WORKER_FILE, import.meta.url), startMs = WORKER_START_MS } = options;
  const command = commandOf(call, limitMs);
  const span = startCommandSpan("git", command);
  const noStart = (code: string, out: string): NetworkGitOutcome => {
    span.end({ code: null, startError: { code } });
    return { started: false, ok: false, out };
  };
  if (workerFile.protocol === "file:" && !existsSync(workerFile)) {
    return noStart("ENOENT", `git did not start: the file of its worker is missing: ${fileURLToPath(workerFile)}`);
  }
  const done = new SharedArrayBuffer(4);
  const { port1, port2 } = new MessageChannel();
  const cell = new Int32Array(done);
  const worker = new Worker(workerFile, { workerData: { command: { ...command, env: { ...span.env, ...command.env } }, done, port: port2 }, transferList: [port2] });
  // The event comes after the end of this function. Without a listener, it stops the process
  worker.on("error", () => {});
  try {
    if (Atomics.wait(cell, 0, 0, startMs) === "timed-out" && Atomics.compareExchange(cell, 0, 0, 3) === 0) {
      return noStart("ERR_WORKER_START", `git did not start: its worker gave no sign of a start in ${startMs / 1000} s: ${workerFile.href}`);
    }
    Atomics.wait(cell, 0, 2, limitMs + WORKER_MARGIN_MS);
    const message = receiveMessageOnPort(port1) as { message: CommandResult } | undefined;
    if (message === undefined) {
      span.end({ code: null, timedOut: true });
      return { started: true, ok: false, out: `${limitText(call.args, limitMs)}, and its worker gave no result` };
    }
    const result = message.message;
    span.stderr(result.error ?? result.stderr);
    const startError = result.error === undefined ? undefined : { code: result.errorCode };
    span.end({ code: result.signal === undefined ? result.exitCode : null, signal: result.signal, timedOut: result.timedOut, startError });
    return outcomeOf(call.args, result, limitMs);
  } finally {
    port1.close();
    void worker.terminate();
  }
}
