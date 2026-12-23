/**
 * The faults of the connection to a store. There are four: a store that does not answer, a cut connection, a passed time
 * limit and a lock of a different program. Each product has its own errors. This file gives them one form with one reason.
 *
 * - A fault is not a refusal. No rule gave it, so the same call can succeed later.
 * - The message tells a person what occurred, if the data changed, and what to do next. It has no text of the store,
 *   because that text can hold a password or a name. The field `cause` has the first error.
 * - An error that no line of this file knows goes to the caller as it is.
 */

import { isDatastoreRefusal } from "./refusal.js";

/**
 * The codes of a fault.
 *
 * - `STORE_UNREACHABLE`: no connection opens. A driver that tries again by itself can have sent the call before.
 * - `STORE_CUT`: the connection closed before the answer.
 * - `STORE_TIMEOUT`: the store gave no answer before the time limit of its driver.
 * - `STORE_BUSY`: a different program holds a lock, so the store did not do the call.
 */
export const STORE_FAULT_CODES = ["STORE_UNREACHABLE", "STORE_CUT", "STORE_TIMEOUT", "STORE_BUSY"] as const;

/** One code of a fault. */
export type StoreFaultCode = (typeof STORE_FAULT_CODES)[number];

/** The work of a call to the store: a read, a write of rows, keys or files, or a change of the definitions. */
export type StoreWork = "read" | "write" | "definitions";

/** The reason of each fault, in words for a person. */
const REASONS: Readonly<Record<StoreFaultCode, string>> = {
  STORE_UNREACHABLE: "The store does not answer, and no connection to it opens",
  STORE_CUT: "The connection to the store closed before its answer",
  STORE_TIMEOUT: "The store gave no answer in time",
  STORE_BUSY: "A different program holds a lock of the store",
};

/** The error of a call to a store that has a fault. */
export class StoreFault extends Error {
  override readonly name = "StoreFault";
  readonly code: StoreFaultCode;
  /** The work of the call. */
  readonly work: StoreWork;
  /** The effect of the call: `nothing` when the data did not change, and `unknown` when the store can have the change. */
  readonly changed: "nothing" | "unknown";
  /**
   * This field is `true` when the same call is safe to do again. A write with an unknown effect is not safe, because a
   * different program can have a later write. A change of the definitions is safe: a second start does only the rest.
   */
  readonly retryable: boolean;

  constructor(code: StoreFaultCode, work: StoreWork, cause?: unknown) {
    // A change of the definitions has more than one step, so the first steps can be in the store.
    const changed = work === "read" || (work === "write" && (code === "STORE_UNREACHABLE" || code === "STORE_BUSY") && !canHaveWritten(cause)) ? "nothing" : "unknown";
    const next =
      changed === "nothing"
        ? "Nothing changed. Try again"
        : work === "write"
          ? "It is not known if the store has the change. Read the data again, and do the change again only if it is not there"
          : "The store can have a part of the change. Do the same change again: the store then does only the rest";
    super(`${REASONS[code]}. ${next}.`, { cause });
    this.code = code;
    this.work = work;
    this.changed = changed;
    this.retryable = changed === "nothing" || work === "definitions";
  }
}

/** The text codes and the names of the errors of Node.js, `fetch` and the drivers, by the code of the fault. */
const NAMES: ReadonlyMap<string, StoreFaultCode> = new Map(
  (
    [
      ["STORE_UNREACHABLE", ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "EHOSTDOWN", "ENETUNREACH", "ENETDOWN", "UND_ERR_CONNECT_TIMEOUT", "MongoServerSelectionError", "ER_CON_COUNT_ERROR", "08001", "08004", "53300", "57P03"]],
      ["STORE_CUT", ["ECONNRESET", "ECONNABORTED", "EPIPE", "UND_ERR_SOCKET", "MongoNetworkError", "MongoPoolClearedError", "MongoPoolClosedError", "PROTOCOL_CONNECTION_LOST", "ER_SERVER_SHUTDOWN", "SocketClosedUnexpectedlyError", "MaxRetriesPerRequestError", "08000", "08003", "08006", "08007", "57P01", "57P02"]],
      ["STORE_TIMEOUT", ["ETIMEDOUT", "ESOCKETTIMEDOUT", "TimeoutError", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT", "MongoNetworkTimeoutError", "MongoOperationTimeoutError", "PROTOCOL_SEQUENCE_TIMEOUT", "ER_QUERY_TIMEOUT", "ER_STATEMENT_TIMEOUT", "57014"]],
      ["STORE_BUSY", ["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT", "40001", "40P01", "55P03"]],
    ] as const
  ).flatMap(([code, names]) => names.map((name) => [name, code] as const)),
);

/**
 * The texts of the errors that have no code of their own, each at the start of its message. The first six lines are texts of the
 * package `pg` and its pool. The next line is a text of `mysql2`, and the rest are texts of the clients of Redis and of its server.
 */
const TEXTS: readonly (readonly [text: string, code: StoreFaultCode])[] = [
  // The pool sends no statement before it has a connection.
  ["timeout exceeded when trying to connect", "STORE_UNREACHABLE"],
  ["Connection terminated due to connection timeout", "STORE_UNREACHABLE"],
  ["Connection terminated", "STORE_CUT"],
  ["Client has encountered a connection error", "STORE_CUT"],
  ["Query read timeout", "STORE_TIMEOUT"],
  ["timeout expired", "STORE_TIMEOUT"],
  ["Can't add new command when connection is in closed state", "STORE_CUT"],
  ["Socket closed unexpectedly", "STORE_CUT"],
  ["The client is closed", "STORE_CUT"],
  ["Connection is closed.", "STORE_CUT"],
  ["Command timed out", "STORE_TIMEOUT"],
  // The server refuses the command before it does it: it reads its file, or a script runs too long.
  ["LOADING ", "STORE_UNREACHABLE"],
  ["BUSY ", "STORE_BUSY"],
];

/** The number codes of MongoDB: a server that stops or gives its role away, a passed time limit, and a lock. */
const MONGO_CODES: ReadonlyMap<unknown, StoreFaultCode> = new Map([
  ...[91, 189, 10107, 11600, 11602, 13435, 13436].map((code) => [code, "STORE_CUT"] as const),
  ...[50, 262].map((code) => [code, "STORE_TIMEOUT"] as const),
  ...[24, 112].map((code) => [code, "STORE_BUSY"] as const),
]);

/** The primary codes of SQLite for a lock of a different connection: `SQLITE_BUSY` and `SQLITE_LOCKED`. */
const SQLITE_LOCKS: ReadonlySet<number> = new Set([5, 6]);

/** The fields of an error of a driver that this file reads. */
interface DriverError {
  readonly name?: unknown;
  readonly code?: unknown;
  readonly errcode?: unknown;
  readonly syscall?: unknown;
  readonly message?: unknown;
  readonly errorLabels?: unknown;
  readonly cause?: unknown;
  readonly errorResponse?: unknown;
}

/** This function gives an error and its causes. A chain of causes with a circle must end. */
function* chainOf(error: unknown): Generator<DriverError> {
  for (let next = error, depth = 0; typeof next === "object" && next !== null && depth < 5; depth++) {
    const own: DriverError = next;
    yield own;
    // A driver can put the error of the socket in its own error. The error of a bulk write of MongoDB has it in `errorResponse`.
    next = own.cause ?? own.errorResponse;
  }
}

/** The labels of an error of MongoDB that tell that no write is in the store. */
const NO_WRITE_LABELS: ReadonlySet<unknown> = new Set(["NoWritesPerformed", "TransientTransactionError"]);

/**
 * This function tells if an earlier try of the driver can have put the write in the store. The driver of MongoDB sends a cut
 * write again. When the second try finds no server, the error tells nothing of the first one.
 */
function canHaveWritten(cause: unknown): boolean {
  const own = [...chainOf(cause)].filter(({ name }) => typeof name === "string" && name.startsWith("Mongo"));
  return own.length > 0 && !own.some(({ errorLabels }) => Array.isArray(errorLabels) && errorLabels.some((label) => NO_WRITE_LABELS.has(label)));
}

/** This function gives the code of one error of a driver, without its causes. */
function ownCode({ name, code, errcode, syscall, message, errorLabels }: DriverError): StoreFaultCode | undefined {
  // An adapter that makes its own error gives the code of the fault.
  const stated = STORE_FAULT_CODES.find((one) => one === code);
  if (stated !== undefined) return stated;
  // The driver does not know if the server did the commit of the transaction.
  if (Array.isArray(errorLabels) && errorLabels.includes("UnknownTransactionCommitResult")) return "STORE_CUT";
  if (code === "ERR_SQLITE_ERROR") return SQLITE_LOCKS.has(Number(errcode) & 0xff) ? "STORE_BUSY" : undefined;
  const known = NAMES.get(String(code)) ?? NAMES.get(String(name));
  // A connection that did not open sent nothing, whatever the reason.
  if (known !== undefined) return syscall === "connect" ? "STORE_UNREACHABLE" : known;
  if (typeof name === "string" && name.startsWith("Mongo")) return MONGO_CODES.get(code);
  return typeof message === "string" ? TEXTS.find(([text]) => message.startsWith(text))?.[1] : undefined;
}

/** This function gives the code of the fault of an error, or nothing for an error of a different kind. It also reads the causes. */
export function storeFaultCode(error: unknown): StoreFaultCode | undefined {
  for (const one of chainOf(error)) {
    const code = ownCode(one);
    if (code !== undefined) return code;
  }
  return undefined;
}

/** This function does one call to a store. A fault of the connection becomes a `StoreFault`, and each other error stays as it is. */
export async function withFaults<T>(work: StoreWork, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof StoreFault || isDatastoreRefusal(error)) throw error;
    const code = storeFaultCode(error);
    throw code === undefined ? error : new StoreFault(code, work, error);
  }
}
