/**
 * The context of one call of a git procedure: its root (`root.ts`), its limits (`limits.ts`) and the stop of its command.
 *
 * This module loads no rule. Thus `gitTry()` loads the rules only for a call that has a root or limits, and a small program
 * that asks git one question starts fast.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { resolve } from "node:path";
import type { GitLimits } from "./limits.js";
import type { GitRoot } from "./root.js";

/** The roots of the calls. */
export const roots: AsyncLocalStorage<GitRoot> = new AsyncLocalStorage<GitRoot>();

/** The limits of the calls. */
export const limits: AsyncLocalStorage<GitLimits> = new AsyncLocalStorage<GitLimits>();

/** The signal and the time limit of the git command that starts now. An examination before the command has them too. */
export interface GitStop {
  readonly signal?: AbortSignal | undefined;
  readonly timeout?: number | undefined;
}

/** The stops of the commands. */
export const stops: AsyncLocalStorage<GitStop> = new AsyncLocalStorage<GitStop>();

/** This function gives the root of the current call, or undefined without a root. */
export function currentGitRoot(): GitRoot | undefined {
  return roots.getStore();
}

/** This function gives the limits of the current call, or undefined without limits. */
export function currentGitLimits(): GitLimits | undefined {
  return limits.getStore();
}

/**
 * This function gives the absolute path of a path that a git procedure makes from its input, for
 * example the folder of a clone. Under a root, a path outside the root is refused.
 */
export async function pathInGitRoot(path: string): Promise<string> {
  const current = currentGitRoot();
  if (current === undefined) return resolve(path);
  const { inRoot } = await import("@procedures/fs/root");
  return inRoot(current.root, path, current.procedure);
}
