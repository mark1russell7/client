// The lock of a package on npm: "Require two-factor authentication and disallow tokens".
//
// npm has no command that reads this setting: `npm access get status` gives only `public` or `private`.
// So `scripts/npm-bootstrap.ts --lock` writes the day of each lock into .changeset/npm-locks.json,
// and it does not ask for a package of the record again.
//
// Each lock costs one confirmation of the owner. npm documents a window of 5 minutes with no new
// question only for `npm trust` (https://docs.npmjs.com/cli/v11/commands/npm-trust, "Bulk Usage"),
// and `npm access set` takes one package (https://docs.npmjs.com/cli/v12/commands/npm-access).
// Thus the smallest count of confirmations is the count of the packages with no lock.

import { existsSync, readFileSync } from "node:fs";
import type { HeldPackages } from "./held-packages.ts";

/** The path of the record, from the root of the repository. */
export const LOCK_FILE = ".changeset/npm-locks.json";

/** The days of the locks by the names of the packages, as `YYYY-MM-DD`. */
export type Locks = Readonly<Record<string, string>>;

const ABOUT =
  "The packages that require the second factor for each publish and refuse tokens, with the day of the lock. scripts/npm-bootstrap.ts --lock writes this file, because npm has no command that reads the setting. A package with no line has no known lock. Its form is \"<name>\": \"YYYY-MM-DD\" in locked.";

/** This function reads the record. An absent file has no lock. */
export function readLocks(file: string): Locks {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as { locked: Locks }).locked : {};
}

/** This function gives the text of the record with the lock of one more package. The names are in their order, so two branches join with few conflicts. */
export function lockTextWith(locks: Locks, name: string, day: string): string {
  const locked = Object.fromEntries(Object.entries({ ...locks, [name]: day }).sort(([a], [b]) => (a < b ? -1 : 1)));
  return `${JSON.stringify({ about: ABOUT, locked }, null, 2)}\n`;
}

/** What the lock step does with each package. */
export interface LockPlan {
  /** The packages with no lock in the record. Each one costs one confirmation. */
  readonly open: readonly string[];
  /** The packages with a lock in the record. */
  readonly locked: readonly string[];
  /** The packages that npm does not have yet. npm cannot lock them. */
  readonly absent: readonly string[];
}

/** This function divides the packages by the record of the locks and by the list of the held packages. It asks npm nothing. */
export function lockPlan(names: readonly string[], locks: Locks, held: HeldPackages): LockPlan {
  const locked = names.filter((name) => Object.hasOwn(locks, name));
  const absent = names.filter((name) => !locked.includes(name) && Object.hasOwn(held, name) && held[name]?.reason === "first-publish");
  return { open: names.filter((name) => !locked.includes(name) && !absent.includes(name)), locked, absent };
}
