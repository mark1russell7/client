/**
 * A small client of the Chrome DevTools Protocol (CDP) over the pipe of the browser. The browser
 * starts with the flag `--remote-debugging-pipe`. It reads the messages on its file descriptor 3,
 * and writes the messages on its file descriptor 4. Each message is a JSON text, and a NUL byte
 * ends it. The pipe needs no port and no WebSocket, on Windows and on Linux.
 *
 * The transport is a parameter. The tests give a fake browser that answers the messages.
 */

import type { ChildProcess } from "node:child_process";
import type { Readable, Writable } from "node:stream";
import { errorMessage } from "@mark1russell7/text";
import { END_GRACE_MS, endCommand, lastWords, spawnProgram, startCommandSpan } from "@procedures/shell/command";
import { BrowserError, BrowserExitError } from "./errors.js";
import { warn } from "./signals.js";

export { BrowserExitError } from "./errors.js";

/** The connection to one browser process. Each message is one JSON text. */
export interface CdpTransport {
  /** This function sends one message to the browser. */
  send(message: string): void;
  /** This function sets the function that gets each message of the browser. */
  onMessage(listener: (message: string) => void): void;
  /** This function sets the function that gets the error when the connection ends. */
  onClose(listener: (reason: Error) => void): void;
  /**
   * This function stops the browser. It closes the pipe, and waits at most `grace` milliseconds for
   * the end of the browser. Then it stops the process tree. It does not throw.
   */
  close(grace: number): Promise<void>;
}

/**
 * The function that starts a browser program with argv, and gives its transport. The browser gets the environment of this process:
 * the option `env` of a search does not change it.
 */
export type BrowserLauncher = (program: string, args: readonly string[]) => CdpTransport;

/** The largest part of the error output that the transport keeps, in characters. An error shows its last lines. */
const STDERR_TAIL_CHARS = 8 * 1024;

/** The time that the output of the browser gets after its exit, in milliseconds. */
const EXIT_DRAIN_MS = 200;

const WINDOWS = process.platform === "win32";

function running(child: ChildProcess): boolean {
  return child.pid !== undefined && child.exitCode === null && child.signalCode === null;
}

/**
 * This function starts a browser with `--remote-debugging-pipe` in `args`, and gives its pipe as a
 * transport. The browser starts through `spawnProgram` of `@procedures/shell`, with argv and no
 * shell. On POSIX, the browser gets its own process group, so `endCommand` reaches its descendants. When the browser ends by
 * itself, its group gets the same end, so no child process of a crashed browser stays alive.
 *
 * The last lines of the error output come into the error of a browser that ended. `lastWords` of `@procedures/shell` removes the
 * known secrets from them.
 *
 * With an SDK of OpenTelemetry, the browser is one command span, from its start to its exit. The span
 * has the program name, the process id and the exit code, and no argument.
 */
export const pipeLauncher: BrowserLauncher = (program, args) => {
  const span = startCommandSpan(program);
  let child: ChildProcess;
  try {
    child = spawnProgram(program, args, {
      stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"],
      detached: !WINDOWS,
      span,
    });
  } catch (error) {
    span.end({ code: null, startError: error });
    throw error;
  }
  span.started(child.pid);
  // True when this transport stops the process tree. Then the span has the error type `aborted`
  let killed = false;
  const toBrowser = child.stdio[3] as Writable;
  const fromBrowser = child.stdio[4] as Readable;
  const errors = child.stderr!;
  let messageListener: ((message: string) => void) | undefined;
  let closeListener: ((reason: Error) => void) | undefined;
  let stderr = "";
  let ended = false;
  let pipeTimer: NodeJS.Timeout | undefined;
  const exited = new Promise<void>((resolve) => child.once("close", resolve));

  const end = (reason: string, toError: (message: string) => BrowserError): void => {
    if (ended) return;
    ended = true;
    const detail = lastWords(stderr, { command: program, args });
    closeListener?.(toError(detail === undefined ? reason : `${reason}: ${detail}`));
  };

  errors.setEncoding("utf8");
  errors.on("data", (chunk: string) => {
    stderr = (stderr + chunk).slice(-STDERR_TAIL_CHARS);
  });
  child.once("error", (error) => {
    span.end({ code: null, startError: error });
    end(`The browser did not start: ${error.message}`, (message) => new BrowserError("NOT_STARTED", message, { cause: error }));
  });
  child.once("exit", (code, signal) => {
    clearTimeout(pipeTimer);
    span.end({ code, signal, aborted: killed });
    // A browser that ended by itself can leave child processes in its group. A group with no process gets nothing
    if (!killed && !WINDOWS) endCommand(child);
    const reason = `The browser stopped (exit code ${code ?? signal})`;
    const finish = (): void => end(reason, (message) => new BrowserExitError(message, code));
    // The last output of the browser arrives before the close event. A descendant that keeps the pipes does not hold the end
    const timer = setTimeout(finish, EXIT_DRAIN_MS);
    child.once("close", () => {
      clearTimeout(timer);
      finish();
    });
  });
  // The end of the browser breaks its pipes, and that error can come before the exit. The exit tells more, so the error waits for it
  const broken = (error: Error): void => {
    pipeTimer ??= setTimeout(() => end(String(error), (message) => new BrowserError("CLOSED", message, { cause: error })), EXIT_DRAIN_MS);
  };
  toBrowser.on("error", broken);
  fromBrowser.on("error", broken);

  let pending: Buffer[] = [];
  fromBrowser.on("data", (chunk: Buffer) => {
    let start = 0;
    let index = chunk.indexOf(0);
    while (index !== -1) {
      pending.push(chunk.subarray(start, index));
      const message = Buffer.concat(pending).toString("utf8");
      pending = [];
      messageListener?.(message);
      start = index + 1;
      index = chunk.indexOf(0, start);
    }
    if (start < chunk.length) pending.push(chunk.subarray(start));
  });

  /** This function waits for the end of the browser, at most `grace` milliseconds. */
  const wait = async (grace: number): Promise<void> => {
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([exited, new Promise<void>((resolve) => (timer = setTimeout(resolve, grace)))]);
    clearTimeout(timer);
  };

  return {
    send(message) {
      if (!ended) toBrowser.write(`${message}\0`);
    },
    onMessage(listener) {
      messageListener = listener;
    },
    onClose(listener) {
      closeListener = listener;
    },
    async close(grace) {
      // A browser that got Browser.close, or that reads the end of its pipe, stops by itself. The process tree stops after the grace time
      toBrowser.end();
      if (running(child)) await wait(grace);
      if (running(child)) {
        killed = true;
        // A browser that ignores SIGTERM gets SIGKILL after the grace time. Its exit then comes soon, and later on a busy machine
        endCommand(child, { graceMs: grace });
        await wait(grace);
        if (running(child)) await wait(END_GRACE_MS);
      }
      toBrowser.destroy();
      fromBrowser.destroy();
      errors.destroy();
    },
  };
};

/** The error of a CDP call that the browser refused. */
export class CdpError extends Error {
  /** The method of the call. */
  readonly method: string;
  /** The error code of the protocol. */
  readonly code: number;

  constructor(method: string, code: number, message: string) {
    super(`${method}: ${message} (${code})`);
    this.name = "CdpError";
    this.method = method;
    this.code = code;
  }
}

interface PendingCall {
  readonly method: string;
  readonly sessionId: string | undefined;
  resolve(value: Record<string, unknown>): void;
  reject(error: Error): void;
}

/** This function tells a listener the end of the connection. An error of the listener is one record, so each other listener gets the end too. */
function tellEnd(listener: (reason: Error) => void, reason: Error): void {
  try {
    listener(reason);
  } catch (error) {
    warn("A listener of the end of a browser connection failed.", error);
  }
}

/** The function that gets the parameters of an event, and the id of the session of the event. */
export type CdpListener = (params: Record<string, unknown>, sessionId: string | undefined) => void;

/**
 * The calls and the events of one transport. Each call gets a number, and its answer has the same
 * number. With `sessionId`, a call goes to one target (the flat mode of `Target.attachToTarget`).
 *
 * An error of a listener of an event does not go to the pipe of the browser, where it ended the host process. The other listeners
 * get the event, then the connection ends with an error whose cause is the error of the listener. An error of a listener of the
 * end is one WARN record.
 *
 * The owner of a raw connection closes it in two steps: `await connection.send("Browser.close")`, then
 * `await connection.transport.close(5_000)`.
 */
export class CdpConnection {
  #next = 1;
  readonly #pending = new Map<number, PendingCall>();
  readonly #listeners = new Map<string, Set<CdpListener>>();
  readonly #closeListeners = new Set<(reason: Error) => void>();
  #closed: Error | undefined;

  /** The transport of the connection. */
  readonly transport: CdpTransport;

  constructor(transport: CdpTransport) {
    this.transport = transport;
    transport.onMessage((message) => this.#receive(message));
    transport.onClose((reason) => this.#fail(reason));
  }

  /** The error that ended the connection, or `undefined` while the connection is open. */
  get closed(): Error | undefined {
    return this.#closed;
  }

  /** This function sends a call, and gives the result. It throws when the browser refuses the call or the connection ends. */
  send(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<Record<string, unknown>> {
    if (this.#closed !== undefined) return Promise.reject(this.#closed);
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { method, sessionId, resolve, reject });
      try {
        this.transport.send(JSON.stringify(sessionId === undefined ? { id, method, params } : { id, method, params, sessionId }));
      } catch (error) {
        // A call that did not go out gets no answer, so it does not stay in the list
        this.#pending.delete(id);
        throw error;
      }
    });
  }

  /** This function adds a listener of an event, and gives the function that removes it. */
  on(method: string, listener: CdpListener): () => void {
    let set = this.#listeners.get(method);
    if (set === undefined) {
      set = new Set();
      this.#listeners.set(method, set);
    }
    set.add(listener);
    return () => set.delete(listener);
  }

  /**
   * This function adds a listener of the end of the connection, and gives the function that
   * removes it. When the connection ended before, the listener gets the error at once.
   */
  onClosed(listener: (reason: Error) => void): () => void {
    if (this.#closed !== undefined) {
      tellEnd(listener, this.#closed);
      return () => {};
    }
    this.#closeListeners.add(listener);
    return () => this.#closeListeners.delete(listener);
  }

  /** This function ends the connection, and each pending call gets `reason`. */
  fail(reason: Error): void {
    this.#fail(reason);
  }

  #fail(reason: Error): void {
    if (this.#closed !== undefined) return;
    this.#closed = reason;
    for (const call of this.#pending.values()) call.reject(reason);
    this.#pending.clear();
    for (const listener of this.#closeListeners) tellEnd(listener, reason);
    this.#closeListeners.clear();
  }

  #receive(text: string): void {
    let message: { id?: number; method?: string; params?: Record<string, unknown>; result?: Record<string, unknown>; error?: { code?: number; message?: string }; sessionId?: string };
    try {
      message = JSON.parse(text) as typeof message;
    } catch {
      return;
    }
    if (typeof message.id === "number") {
      const call = this.#pending.get(message.id);
      if (call === undefined) return;
      this.#pending.delete(message.id);
      if (message.error !== undefined) call.reject(new CdpError(call.method, message.error.code ?? 0, message.error.message ?? "unknown error"));
      else call.resolve(message.result ?? {});
      return;
    }
    if (typeof message.method !== "string") return;
    if (message.method === "Target.detachedFromTarget") {
      // The calls to a target that closed get no answer
      const gone = message.params?.["sessionId"];
      for (const [id, call] of this.#pending) {
        if (call.sessionId !== undefined && call.sessionId === gone) {
          this.#pending.delete(id);
          call.reject(new BrowserError("CLOSED", `${call.method}: the page closed`));
        }
      }
    }
    let fault: { readonly error: unknown } | undefined;
    for (const listener of this.#listeners.get(message.method) ?? []) {
      try {
        listener(message.params ?? {}, message.sessionId);
      } catch (error) {
        fault ??= { error };
      }
    }
    if (fault !== undefined) this.#fail(new BrowserError("CLOSED", `A listener of ${message.method} failed: ${errorMessage(fault.error)}`, { cause: fault.error }));
  }
}
