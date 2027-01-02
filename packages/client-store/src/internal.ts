/**
 * Small functions that several modules of the package use. No entry exports them. The file imports
 * nothing, so each browser entry can load it.
 */

/** True for a whole number of 0 or more. */
export function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

/** A random text of 8 letters and digits. It is a name that no other writer has, and not a secret. */
export function randomText(): string {
  return Math.random().toString(36).slice(2, 10).padEnd(8, "0");
}
