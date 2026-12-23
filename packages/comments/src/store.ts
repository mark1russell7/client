/**
 * The store of the comments, and the other functions of the host, as parameters. This package keeps no comment.
 *
 * - The store gives plain data. `records.ts` checks each record before a procedure uses it.
 * - A write names the revision that it read. The store refuses the write when the record has a different revision.
 *   Thus two writers do not lose the change of each other.
 * - Each call of the host has a time budget, a span and a point of the host histogram. A call that fails, or that gives
 *   no answer in its budget, is a `CommentsHostError` for the caller.
 */

import { within } from "@mark1russell7/service/channel";
import { realClock, type Clock } from "@mark1russell7/service/clock";
import type { CommentDoc, ReadMarksDoc, TargetRef } from "./records.js";
import { observedHost } from "./telemetry.js";

/** One write of the store. */
export interface CommentWrite {
  /** The record after the write: a comment, or the read marks of a person. */
  readonly doc: CommentDoc | ReadMarksDoc;
  /** The revision that the stored record must have. Null: the store must have no record with the id. */
  readonly before: number | null;
}

/** The store of the comments of a host. Each function can give a promise. */
export interface CommentStore {
  /**
   * This function gives the comments of a target, in any order. With `thread`, it gives the first comment with that id
   * and its replies. A store can give more comments of the target, because the procedures take only the thread.
   */
  readonly comments: (target: TargetRef, thread?: string) => readonly unknown[] | Promise<readonly unknown[]>;
  /** This function gives the comment of a target with the id, or `undefined`. */
  readonly comment: (target: TargetRef, id: string) => unknown;
  /** This function gives the read marks of a person on a target (`ReadMarksDoc`), or `undefined`. */
  readonly marks: (target: TargetRef, reader: string) => unknown;
  /**
   * This function writes one record. It gives true after the write. It gives false, and writes nothing, when the stored
   * record does not have the revision `before`. The id of a comment is unique in the whole store. The read marks have
   * one record for each target and reader.
   */
  readonly commit: (write: CommentWrite) => boolean | Promise<boolean>;
}

/** A function of the host. */
export type CommentsHostOperation = keyof CommentStore | "target" | "workspaces" | "notify" | "onEvent";

/** The default time budget of each call of the host, in milliseconds. */
const HOST_BUDGET_MS = 5_000;

/** This function gives the time budget of each call of the host. A budget that is not a positive finite number is an error. */
export function hostBudget(given: number = HOST_BUDGET_MS): number {
  if (!Number.isFinite(given) || given <= 0) throw new RangeError(`The time budget hostBudgetMs must be a positive finite number, found ${String(given)}`);
  return given;
}

/** The words of a failed call of the host, for each code. */
const CALL_WORDS = { HOST_TIMEOUT: "gave no answer in its time budget", HOST_FAILED: "failed" } as const;

/**
 * The error of a call of the host that failed, or that passed its time budget.
 *
 * - The message holds no text of the host, because that text can be private. The field `cause` has the first error for
 *   the code of the host, and no face sends it to a caller.
 * - A failed read is retryable. A failed `commit` is not, because the store can have the write and lose only its answer.
 */
export class CommentsHostError extends Error {
  override readonly name = "CommentsHostError";
  /** The code: `HOST_TIMEOUT` after the time budget, and `HOST_FAILED` for an error of the host. */
  readonly code: keyof typeof CALL_WORDS;
  /** The function of the host. */
  readonly operation: CommentsHostOperation;
  /** True when the caller can do the same call again. */
  readonly retryable: boolean;
  constructor(operation: CommentsHostOperation, code: keyof typeof CALL_WORDS, cause?: unknown) {
    const write = operation === "commit";
    super(`The host of the comments ${CALL_WORDS[code]} (${operation})${write ? ". It is not known if the store has the write: read the comments again" : ""}`, { cause });
    this.code = code;
    this.operation = operation;
    this.retryable = !write;
  }
}

/** The caller of the functions of the host. */
export type HostCall = <T>(operation: CommentsHostOperation, run: () => T | Promise<T>) => Promise<T>;

/**
 * This function gives the caller of the functions of the host, with a time budget for each call. An answer that comes
 * after the budget is lost.
 */
export function hostCaller(budgetMs: number, clock: Clock = realClock): HostCall {
  return async (operation, run) => {
    try {
      return await observedHost(operation, async () => {
        const result = await within(async () => run(), budgetMs, clock);
        if (result.ok) return result.value;
        throw result.late ? new CommentsHostError(operation, "HOST_TIMEOUT") : result.error;
      });
    } catch (error) {
      throw error instanceof CommentsHostError ? error : new CommentsHostError(operation, "HOST_FAILED", error);
    }
  };
}
