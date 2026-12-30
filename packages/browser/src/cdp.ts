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
import { END_GRACE_MS, endCommand, spawnProgram, startCommandSpan } from "@procedures/shell/command";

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

/** The function that starts a browser program with argv, and gives its transport. */
export type BrowserLauncher = (program: string, args: readonly string[]) => CdpTransport;

/** The largest part of the output of the browser that an error shows, in bytes. */
const STDERR_TAIL_BYTES = 8 * 1024;

/** The time that the output of the browser gets after its exit, in milliseconds. */
const EXIT_DRAIN_MS = 200;

const WINDOWS = process.platform === "win32";

function running(child: ChildProcess): boolean {
  return child.pid !== undefined && child.exitCode === null && child.signalCode === null;
}

/**
 * This function starts a browser with `--remote-debugging-pipe` in `args`, and gives its pipe as a
 * transport. The browser starts through `spawnProgram` of `@procedures/shell`, with argv and no
 * shell. On POSIX, the browser gets its own process group, so `endCommand` reaches its descendants.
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
      env: { ...process.env, ...span.env },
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

  // An error of a pipe comes as an Error, and its text is for example "Error: write EPIPE". The other ends come as a text
  const end = (reason: string | Error, exitCode?: number | null): void => {
    if (ended) return;
    ended = true;
    const text = String(reason);
    const detail = stderr.trim().split(/\r?\n/).slice(-5).join("\n");
    const message = detail.length > 0 ? `${text}: ${detail}` : text;
    closeListener?.(exitCode === undefined ? new Error(message) : new BrowserExitError(message, exitCode));
  };

  errors.setEncoding("utf8");
  errors.on("data", (chunk: string) => {
    stderr = (stderr + chunk).slice(-STDERR_TAIL_BYTES);
  });
  child.once("error", (error) => {
    span.end({ code: null, startError: error });
    end(`The browser did not start: ${error.message}`);
  });
  child.once("exit", (code, signal) => {
    clearTimeout(pipeTimer);
    span.end({ code, signal, aborted: killed });
    const reason = `The browser stopped (exit code ${code ?? signal})`;
    // The last output of the browser arrives before the close event. A descendant that keeps the pipes does not hold the end
    const timer = setTimeout(end, EXIT_DRAIN_MS, reason, code);
    child.once("close", () => {
      clearTimeout(timer);
      end(reason, code);
    });
  });
  // The end of the browser breaks its pipes, and that error can come before the exit. The exit tells more, so the error waits for it
  const broken = (error: Error): void => {
    pipeTimer ??= setTimeout(end, EXIT_DRAIN_MS, error);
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

/** The error of a connection whose browser ended by itself. */
export class BrowserExitError extends Error {
  /** The exit code of the browser, or `null` after a signal. */
  readonly exitCode: number | null;

  constructor(message: string, exitCode: number | null) {
    super(message);
    this.name = "BrowserExitError";
    this.exitCode = exitCode;
  }
}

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

/** The function that gets the parameters of an event, and the id of the session of the event. */
export type CdpListener = (params: Record<string, unknown>, sessionId: string | undefined) => void;

/**
 * The calls and the events of one transport. Each call gets a number, and its answer has the same
 * number. With `sessionId`, a call goes to one target (the flat mode of `Target.attachToTarget`).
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
      this.transport.send(JSON.stringify(sessionId === undefined ? { id, method, params } : { id, method, params, sessionId }));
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
      listener(this.#closed);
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
    for (const listener of this.#closeListeners) listener(reason);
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
          call.reject(new Error(`${call.method}: the page closed`));
        }
      }
    }
    for (const listener of this.#listeners.get(message.method) ?? []) listener(message.params ?? {}, message.sessionId);
  }
}
