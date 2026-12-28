/**
 * One TCP connection to a broker. It opens at its first use, and it opens again at the first use after a cut.
 *
 * - Each use has a time limit. At the limit the connection closes, because the state of a half-open connection is unknown.
 * - A cut ends each use that waits with a `BrokerError`. A publish of the log is safe to send again.
 * - No error holds a user, a password or data.
 */

import { createConnection, type Socket } from "node:net";

/**
 * The code of an error of a broker.
 *
 * - `DISCONNECTED`: the connection did not open, or a cut ended it. The caller can call again.
 * - `TIMEOUT`: the broker gave no answer in the time limit. The caller can call again.
 * - `REFUSED`: the broker refused the call, the login or the size of a record.
 * - `PROTOCOL`: the answer is not in the format of the broker.
 */
export type BrokerErrorCode = "DISCONNECTED" | "TIMEOUT" | "REFUSED" | "PROTOCOL";

/** An error of a broker. */
export class BrokerError extends Error {
  override readonly name = "BrokerError";
  readonly code: BrokerErrorCode;

  constructor(code: BrokerErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** The protocol of one connection. */
export interface WireSession {
  /** This function reads the bytes of the broker. An error closes the connection. */
  receive(chunk: Buffer): void;
  /** This function does the login. The connection is ready when it resolves. */
  start(): Promise<void>;
  /** The connection closed. This function rejects each answer that waits. */
  end(error: BrokerError): void;
}

/** The address of a broker and its time limit. */
export interface WireOptions<S extends WireSession> {
  readonly host: string;
  readonly port: number;
  /** The time limit of one use, in ms. The default is `DEFAULT_TIMEOUT_MS`. */
  readonly timeoutMs?: number | undefined;
  /** This function makes the protocol of a new connection. */
  readonly session: (write: (data: string | Uint8Array) => void) => S;
}

/** An open wire. */
export interface Wire<S extends WireSession> {
  /** This function does work on the connection of this moment. */
  use<T>(work: (session: S) => Promise<T>): Promise<T>;
  /** This function closes the connection. A later use is an error. */
  close(): void;
}

/** The time limit of one use when the caller gives none. */
export const DEFAULT_TIMEOUT_MS: number = 5_000;

/** This function makes the wire of a broker. It does not connect. */
export function openWire<S extends WireSession>(options: WireOptions<S>): Wire<S> {
  const { host, port, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  let live: { readonly socket: Socket; readonly ready: Promise<S> } | undefined;
  let closed = false;

  const connect = (): { readonly socket: Socket; readonly ready: Promise<S> } => {
    const socket = createConnection({ host, port, noDelay: true });
    const session = options.session((data) => void socket.write(data));
    let failure = new BrokerError("DISCONNECTED", "The connection to the broker closed.");
    socket.on("data", (chunk: Buffer) => {
      try {
        session.receive(chunk);
      } catch (error) {
        socket.destroy(error instanceof BrokerError ? error : new BrokerError("PROTOCOL", "The broker gave bytes that are not in its format."));
      }
    });
    socket.on("error", (error: Error & { readonly code?: string }) => {
      failure = error instanceof BrokerError ? error : new BrokerError("DISCONNECTED", `The connection to the broker failed: ${String(error.code)}.`);
    });
    const opened = {
      socket,
      ready: session.start().then(
        () => session,
        (error: unknown) => {
          socket.destroy();
          throw error;
        },
      ),
    };
    socket.on("close", () => {
      live = undefined;
      session.end(failure);
    });
    live = opened;
    return opened;
  };

  return {
    async use(work) {
      if (closed) throw new BrokerError("DISCONNECTED", "The broker is closed.");
      const { socket, ready } = live ?? connect();
      const timer = setTimeout(() => socket.destroy(new BrokerError("TIMEOUT", `The broker gave no answer in ${String(timeoutMs)} ms.`)), timeoutMs);
      try {
        return await work(await ready);
      } finally {
        clearTimeout(timer);
      }
    },
    close() {
      closed = true;
      live?.socket.destroy();
    },
  };
}

/** The pattern of the name of a log in a broker. Each broker can hold such a name in its subjects and its keys. */
const LOG_NAME: RegExp = /^[A-Za-z0-9_-]{1,64}$/u;

/** This function gives the name of a log, or throws for a name that a broker cannot hold. */
export function logName(name: string): string {
  if (!LOG_NAME.test(name)) throw new BrokerError("REFUSED", 'The name of the log is not 1 to 64 letters, digits, "_" and "-".');
  return name;
}

/** The address, the login and the log of a broker. */
export interface BrokerAddress {
  readonly host: string;
  readonly port?: number | undefined;
  readonly user?: string | undefined;
  readonly password?: string | undefined;
  /** The name of the log. Two logs on one broker have different names. */
  readonly log: string;
  readonly timeoutMs?: number | undefined;
}
