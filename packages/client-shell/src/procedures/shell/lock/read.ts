/**
 * shell.lock.read procedure
 *
 * Read a lock file of `@procedures/shell/lock`: its owner, and whether a waiter can remove it. It changes nothing.
 */

import { judgeLock, processStartAsync, readLock } from "../../../lock.js";
import type { ShellLockReadInput, ShellLockReadOutput } from "../../../types.js";

/** This function reads the lock file of `input` and tells what a waiter with the given limits does with it. */
export async function shellLockRead(input: ShellLockReadInput): Promise<ShellLockReadOutput> {
  const found = readLock(input.path);
  if (found.kind === "none") return { state: "none" };
  const policy = { staleMs: input.staleMs, checkAfterMs: 0 };
  let verdict = judgeLock(found, policy);
  if (verdict.kind === "start") verdict = judgeLock(found, policy, undefined, await processStartAsync(verdict.pid));
  const owner = found.kind === "owner" ? { owner: found.owner } : {};
  return verdict.kind === "free"
    ? { state: "free", ageMs: found.ageMs, ...owner, reason: verdict.reason, why: verdict.why }
    : { state: "held", ageMs: found.ageMs, ...owner };
}
