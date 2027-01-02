/**
 * The fault of one member of a join. The entries `join-check` and `join-branches` use it, so a wrong name of one member does not
 * stop the work on the others.
 */

import { GitError } from "./procedures/git/run.js";

/** A member that the function did not read, with the reason. */
export interface MemberFault {
  /** The name of the member. */
  name: string;
  /** The text of the fault, for example the error of git for an unknown ref. */
  reason: string;
}

/** The error of a head or a base that no command can take, for example a name that git reads as an option. */
class WrongName extends Error {}

/** This function does a check of the names of a member. Its errors are faults of the member. */
export function checkedNames<T>(check: () => T): T {
  try {
    return check();
  } catch (error) {
    throw new WrongName(error instanceof Error ? error.message : String(error), { cause: error });
  }
}

/** This function gives the fault of a member. An abort, a time limit and a git that did not start stop all members, so they go on as errors. */
export function memberFault(name: string, error: unknown): MemberFault {
  if (error instanceof GitError || error instanceof WrongName) return { name, reason: error.message };
  throw error;
}
