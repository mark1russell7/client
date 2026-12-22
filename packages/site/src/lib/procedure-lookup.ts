/**
 * The procedures that the Composer knows. It starts with the procedures that run in the browser.
 * A program can also name another procedure of the catalog, for example `git.status`. The lookup
 * loads the data of such a key on demand. Thus the page does not load the whole catalog, which
 * grows with each library that becomes procedures.
 *
 * The lookup is a store with no React: `subscribe` and `version` fit `useSyncExternalStore`.
 */

import type { ProcedureSummary } from "../data/index";

/** A procedure with the npm name of its package. */
export interface FoundProcedure {
  readonly procedure: ProcedureSummary;
  readonly packageName: string | undefined;
}

/**
 * What the lookup knows of a key. "known": it has the procedure. "absent": the catalog has no
 * procedure with the key. "failed": the last load failed. "pending": no load of the key ended.
 */
export type LookupState = "known" | "absent" | "failed" | "pending";

/** This function loads the procedures of some keys. It gives no entry for a key that no procedure has. */
export type LoadProcedures = (keys: readonly string[]) => Promise<readonly FoundProcedure[]>;

export interface ProcedureLookup {
  /** This function gives the procedure at a key, or undefined when the lookup does not have it. */
  get(key: string): ProcedureSummary | undefined;
  /** This function gives the npm name of the package of a key, or undefined when the lookup does not have it. */
  packageName(key: string): string | undefined;
  state(key: string): LookupState;
  /**
   * This function loads the keys that the lookup does not know. It never rejects: a failed load
   * gives the keys the state "failed", and the next call loads them again.
   */
  load(keys: Iterable<string>): Promise<void>;
  /** This function calls the listener after each change. It returns the function that stops the calls. */
  subscribe(listener: () => void): () => void;
  /** The count of the changes. */
  version(): number;
}

/** This function makes a lookup from the procedures that the page has at the start and a loader for the others. */
export function createProcedureLookup(start: Iterable<FoundProcedure>, loadProcedures: LoadProcedures): ProcedureLookup {
  const found = new Map<string, FoundProcedure>();
  for (const entry of start) found.set(entry.procedure.key, entry);
  const absent = new Set<string>();
  const failed = new Set<string>();
  const listeners = new Set<() => void>();
  let version = 0;

  return {
    get: (key) => found.get(key)?.procedure,
    packageName: (key) => found.get(key)?.packageName,
    state: (key) => (found.has(key) ? "known" : absent.has(key) ? "absent" : failed.has(key) ? "failed" : "pending"),
    async load(keys) {
      const wanted = [...new Set(keys)].filter((key) => !found.has(key) && !absent.has(key));
      if (wanted.length === 0) return;
      try {
        for (const entry of await loadProcedures(wanted)) found.set(entry.procedure.key, entry);
        for (const key of wanted) {
          failed.delete(key);
          if (!found.has(key)) absent.add(key);
        }
      } catch {
        // Another load of the same key can end first
        for (const key of wanted) if (!found.has(key) && !absent.has(key)) failed.add(key);
      }
      version++;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    version: () => version,
  };
}
