/**
 * The errors of the engine. A refusal tells the caller what to change. A store error tells the caller nothing of the store.
 */

import { ServerError } from "@procedures/client/browser";

/**
 * The class of a refusal:
 *
 * - `caller`: the call has no person of the model.
 * - `unknown`: the thing does not exist, or the caller does not read it. The answer is the same for both.
 * - `right`: the caller reads the thing, but has no right to change it.
 * - `rule`: a rule of the records refuses the change.
 * - `input`: the input is not in a good form.
 * - `stale`: other writes came first each time. The caller can send the call again.
 */
export type PeopleRefusal = "caller" | "unknown" | "right" | "rule" | "input" | "stale";

/** The wire code of each refusal. */
const WIRE_CODES: Readonly<Record<PeopleRefusal, string>> = {
  caller: "UNAUTHORIZED",
  unknown: "NOT_FOUND",
  right: "FORBIDDEN",
  rule: "CONFLICT",
  input: "VALIDATION_ERROR",
  stale: "VERSION_CONFLICT",
};

/** The error of a call that the engine refuses. The store has no change of the call. */
export class PeopleRefusedError extends ServerError {
  readonly refusal: PeopleRefusal;

  constructor(refusal: PeopleRefusal, why: string) {
    super(why, WIRE_CODES[refusal], refusal === "stale");
    this.name = "PeopleRefusedError";
    this.refusal = refusal;
  }
}

/** One function of a host that the engine calls. */
export type HostOperation = "caller" | "proof" | "placed" | "workspaces.read" | "workspaces.commit" | "projects.read" | "projects.commit" | "projects.ledger" | "member.facts";

/**
 * The error of a function of the host that failed, or that gave bad data.
 *
 * - The message holds no text of the host, because that text can be private. The field `cause` has the first error, and no face sends it to a caller.
 * - A failed read is retryable. A failed commit is not, because the store can have the write and lose only its answer.
 */
export class PeopleHostError extends ServerError {
  readonly operation: HostOperation;

  constructor(operation: HostOperation, code: "STORE_FAILED" | "BAD_STORE", cause?: unknown) {
    const commit = operation.endsWith(".commit");
    super(
      `The host ${code === "BAD_STORE" ? "gave bad data" : "failed"} (${operation}).${commit ? " It is not known if the store has the write. Read the records again." : ""}`,
      code,
      code === "STORE_FAILED" && !commit,
    );
    this.name = "PeopleHostError";
    this.operation = operation;
    if (cause !== undefined) this.cause = cause;
  }
}
