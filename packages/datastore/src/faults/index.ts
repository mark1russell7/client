/**
 * The entry `@procedures/datastore/faults`: the reasons for which a store does not answer, in words for a person. A page shows
 * the words, and a host puts them in the error of a call.
 *
 * - A reason is one word of a short list, so it is safe in telemetry. The words hold no path, no secret and no text of an error.
 * - Two reasons go away by themselves: a lock and a store that does not answer. A call with such a reason can be done again.
 * - The functions are plain and operate in a browser. They load no schema, no adapter and no driver.
 */

import { storeFaultCode, type StoreFaultCode } from "../contract/faults.js";

/** The words of each reason. The key is the reason. Each text tells what occurred and what to do. */
export const STORE_REASONS = {
  ok: "The store answers, and the host has the rights that it needs.",
  "file-missing": "The file of the store is not there. Put the file back, or make the store again.",
  "not-a-file": "The address of the store is a folder or a link, and not a file. Give the address of a file.",
  "not-a-database": "The file is there, but it is not a database of this kind. Put a correct file in its place.",
  "cannot-open": "The host cannot open the file of the store. The file or its folder is not there, or the host has no access to it. Look for the file first, and then give the host access to it.",
  "no-access": "The host cannot read the store. Give the host access to it.",
  "read-only": "The host can read the store, but it cannot write it. Give the host access to write, or use the store to read only.",
  busy: "Another program locks the store now. Try again in a moment.",
  broken: "The file of the store is broken. Put a good copy in its place.",
  full: "The disk of the store is full. Make room on it.",
  "secret-missing": "The secret that the store names is not there. Save the secret again, or choose another one.",
  "no-adapter": "The host has no adapter for a store of this kind, so it did not open a connection.",
  "no-answer": "The program of the store does not answer now. Try again in some minutes. If it still does not answer, start it.",
  other: "The host cannot open the store, and the cause is not known. The log of the host has the fault.",
} as const;

/** One reason for which a store answers or does not answer. */
export type StoreReason = keyof typeof STORE_REASONS;

/** This function tells if a value is a reason of the list. */
export const isStoreReason = (value: unknown): value is StoreReason => typeof value === "string" && Object.hasOwn(STORE_REASONS, value);

/** The cause of each reason that goes away by itself. The refusal of a call adds its own next step. */
const PASSING: Readonly<Partial<Record<StoreReason, string>>> = {
  busy: "Another program locks the store now.",
  "no-answer": "The program of the store does not answer now.",
};

/** This function tells if a reason goes away by itself, so the same call can succeed later. */
export const isPassing = (reason: StoreReason): boolean => PASSING[reason] !== undefined;

/** The reason of each code of a fault of a connection. */
const BY_CODE: Readonly<Record<StoreFaultCode, StoreReason>> = { STORE_BUSY: "busy", STORE_UNREACHABLE: "no-answer", STORE_CUT: "no-answer", STORE_TIMEOUT: "no-answer" };

/** The reason of each kind of a fault of a database file. The names are the kinds of `sqliteFault` of `@mark1russell7/sqlite`. */
const BY_KIND: ReadonlyMap<string | undefined, StoreReason> = new Map([
  ["not-a-database", "not-a-database"],
  ["corrupt", "broken"],
  ["busy", "busy"],
  ["locked", "busy"],
  ["full", "full"],
  ["permission", "no-access"],
  // SQLite gives one error for a file that is not there, for a folder and for a file with no access
  ["cannot-open", "cannot-open"],
  ["read-only", "read-only"],
]);

/** The reason of each code of a file system. */
const BY_FILE: ReadonlyMap<unknown, StoreReason> = new Map([
  ["EACCES", "no-access"],
  ["EPERM", "no-access"],
  ["ENOENT", "file-missing"],
  ["EISDIR", "not-a-file"],
  ["EROFS", "read-only"],
  ["ENOSPC", "full"],
]);

/**
 * This function gives the reason of an error of a store. An error that no list knows has the reason `other`.
 *
 * @param kind - The kind of the fault of a database file, for example `sqliteFault(error)?.kind` of `@mark1russell7/sqlite`.
 */
export function storeReasonOf(error: unknown, kind?: string): StoreReason {
  const code = storeFaultCode(error);
  return BY_KIND.get(kind) ?? (code === undefined ? BY_FILE.get((error as { readonly code?: unknown } | null | undefined)?.code) : BY_CODE[code]) ?? "other";
}

/**
 * What a failed call did in the store. The field `changed` of a `StoreFault` is also an effect.
 *
 * - `read`: the call only reads.
 * - `nothing`: the call writes, and it changed nothing.
 * - `unknown`: the connection closed before the answer, so the store can have the change.
 * - `{ done }`: the call stopped in the middle. The text tells what the store has.
 */
export type FaultEffect = "read" | "nothing" | "unknown" | { readonly done: string };

/** The words of a failed call, and if the same call can be done again. */
export interface StoreFaultText {
  readonly message: string;
  readonly retryable: boolean;
}

/**
 * This function gives the words of a call that got no answer from its store.
 *
 * - The words tell the cause, if something changed, and the next step.
 * - Only a call that changed nothing is retryable, and only for a reason that goes away by itself.
 */
export function storeFaultText(reason: StoreReason, effect: FaultEffect): StoreFaultText {
  const cause = PASSING[reason] ?? STORE_REASONS[reason];
  if (typeof effect === "object") return { message: `${effect.done} The reason: ${cause}`, retryable: false };
  if (effect === "unknown") return { message: `The store gave no answer. ${cause} It is not known if the store has the change. Read the data again.`, retryable: false };
  const retryable = isPassing(reason);
  return { message: `The store does not answer. ${cause}${effect === "nothing" ? " Nothing changed." : ""}${retryable ? " Try again in a moment." : ""}`, retryable };
}

/**
 * The error of a call whose store does not answer. Its code is `UNAVAILABLE`, so it is a fault and not a refusal of a rule. A
 * client can send a call with `retryable` again by itself.
 */
export class StoreUnavailable extends Error {
  override readonly name = "StoreUnavailable";
  readonly code = "UNAVAILABLE";
  readonly reason: StoreReason;
  readonly retryable: boolean;

  constructor(reason: StoreReason, effect: FaultEffect, options?: ErrorOptions) {
    const { message, retryable } = storeFaultText(reason, effect);
    super(message, options);
    this.reason = reason;
    this.retryable = retryable;
  }
}
