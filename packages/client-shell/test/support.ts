/** The helpers that the tests of this package share: a temporary folder, a process that runs, and waits for a condition. */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onTestFinished } from "vitest";

/** The arguments of Node for a host process that loads the source of this package, with no build. */
export const SOURCE_HOST: readonly string[] = ["--import", new URL("./source-host.mjs", import.meta.url).href, "--input-type=module", "-e"];

/** This function makes a temporary folder. The end of the test removes it. */
export function tempFolder(prefix: string): string {
  const folder = mkdtempSync(join(tmpdir(), prefix));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));
  return folder;
}

/** This function tells if a process with this id is in the process table. */
export function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** This function waits until the condition is true, at most `ms` milliseconds. It gives the last answer. */
export async function until(check: () => boolean, ms = 5000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return true;
    await pause(20);
  }
  return check();
}

/** This function waits until a count is above 0 and stays the same for 300 ms, at most `ms` milliseconds. It gives the count. */
export async function settled(count: () => number, ms = 10_000): Promise<number> {
  const end = Date.now() + ms;
  let last = count();
  let since = Date.now();
  while (Date.now() < end && (last === 0 || Date.now() - since < 300)) {
    await pause(20);
    const now = count();
    if (now !== last) since = Date.now();
    last = now;
  }
  return last;
}
