/**
 * The records of the wraps: the files that `scripts/wraps.ts` reads and writes in the folder of each
 * wrap package. Two branches that wrap two homes change the files of two packages, so they merge
 * with no conflict.
 *
 * - `wraps.coverage.json`: the ratchet of each entry of the wrap.
 * - `wraps.unwrapped.json`: the entry of each function with no procedure (`homes`).
 * - `wraps.entries.json`: the decision of each runtime entry of the home with no wrap (`homes`). The
 *   package that wraps the root entry of the home has the file. For a home with no wrap of its root
 *   entry, the first package of the home has it.
 * - `wraps.programs.json`: the programs whose root call is a procedure of the package.
 *
 * The file `wraps.kinds.json` at the root of the repository has the shared decisions: one for each
 * kind of function (`unwrapped`) and of entry (`entries`). A person writes it, and no script does.
 */

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The file of the ratchet of a wrap package. */
export const COVERAGE_FILE = "wraps.coverage.json";
/** The file of the programs of a pure wrap package. */
export const PROGRAMS_FILE = "wraps.programs.json";
/** The file of the functions with no procedure of a wrap package. */
export const UNWRAPPED_FILE = "wraps.unwrapped.json";
/** The file of the entries with no wrap of a home. */
export const ENTRIES_FILE = "wraps.entries.json";
/** The file of the shared decisions, at the root of the repository. */
export const KINDS_FILE = "wraps.kinds.json";

/** A record with one value for each key, for example the ratchet of each entry of a wrap. */
export type Keyed<T> = Readonly<Record<string, T>>;

/** The wraps of one package: its folder in `packages/`, its path, and the home and the entry of each wrap. */
export interface RecordOwner {
  readonly dir: string;
  readonly path: string;
  readonly wraps: readonly { readonly home: string; readonly entry: string }[];
}

/** The shared decisions of `wraps.kinds.json`: the kinds of the functions, and the kinds of the entries. */
export interface SharedKinds<Kind> {
  readonly unwrapped: Keyed<Kind>;
  readonly entries: Keyed<Kind>;
}

/** The path of a record of a package from the root of the repository, as the messages show it. */
export function recordName(dir: string, file: string): string {
  return `packages/${dir}/${file}`;
}

/** This function gives the JSON value of a file, or `undefined` when the file does not exist. */
export function readRecordFile(file: string): unknown {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as unknown) : undefined;
}

/** The object in a field of a record, or an empty object. */
function objectField<T>(record: unknown, field: string): Record<string, T> {
  const value = (record as Record<string, unknown> | undefined)?.[field];
  return value !== null && typeof value === "object" ? { ...(value as Record<string, T>) } : {};
}

/** This function gives the shared decisions of the repository in the folder `root`. */
export function readKinds<Kind>(root: string): SharedKinds<Kind> {
  const record = readRecordFile(join(root, KINDS_FILE));
  return { unwrapped: objectField<Kind>(record, "unwrapped"), entries: objectField<Kind>(record, "entries") };
}

/** This function gives the ratchet of a package: one count for each entry of its wrap. */
export function readCoverage<Count>(path: string): Record<string, Count> {
  return { ...((readRecordFile(join(path, COVERAGE_FILE)) as Record<string, Count> | undefined) ?? {}) };
}

/** This function gives the field `homes` of a list of a package. */
export function readHomes<Entry>(path: string, file: string): Record<string, Keyed<Entry>> {
  return objectField<Keyed<Entry>>(readRecordFile(join(path, file)), "homes");
}

/** This function gives the programs of a package. */
export function readPrograms<Program>(path: string): Program[] {
  const record = readRecordFile(join(path, PROGRAMS_FILE)) as { readonly programs?: readonly Program[] } | undefined;
  return [...(record?.programs ?? [])];
}

/** The object with its keys in order, so that a write does not depend on the order of the wraps. */
function sorted<T>(value: Keyed<T>): Record<string, T> {
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function write(file: string, value: unknown): void {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

/** This function writes the ratchet of a package. */
export function writeCoverage(path: string, ratchet: Keyed<unknown>): void {
  write(join(path, COVERAGE_FILE), sorted(ratchet));
}

/** This function writes the field `homes` of a list of a package. It removes the file of an empty list. */
export function writeHomes(path: string, file: string, homes: Keyed<Keyed<unknown>>): void {
  if (Object.keys(homes).length === 0) rmSync(join(path, file), { force: true });
  else write(join(path, file), { homes: sorted(homes) });
}

/** This function writes the programs of a package, in their order. */
export function writePrograms(path: string, programs: readonly unknown[]): void {
  write(join(path, PROGRAMS_FILE), { programs });
}

/**
 * This function gives the folder of the package that has the entry decisions of each home: the package
 * that wraps the root entry, or the first package of the home.
 */
export function entriesOwners(owners: readonly RecordOwner[]): Map<string, string> {
  const found = new Map<string, string>();
  const byRoot = new Set<string>();
  for (const { dir, wraps } of [...owners].sort((a, b) => (a.dir < b.dir ? -1 : a.dir > b.dir ? 1 : 0))) {
    for (const { home, entry } of wraps) {
      if (entry === "." && !byRoot.has(home)) {
        byRoot.add(home);
        found.set(home, dir);
      } else if (!found.has(home)) found.set(home, dir);
    }
  }
  return found;
}

/**
 * This function gives one problem for each key of a record that is not a key of its package. `keys` has the
 * keys that the package can have, and `what` names a key in the message.
 */
export function foreignKeyProblems(dir: string, file: string, record: Keyed<unknown>, keys: Iterable<string>, what: string): string[] {
  const own = new Set(keys);
  return Object.keys(record)
    .filter((key) => !own.has(key))
    .map((key) => `${recordName(dir, file)}: ${key} is not ${what} of the package. Move it to its package, or remove it and give the reason in the pull request`);
}

/**
 * This function gives the problems of the shared decisions: a kind that no package uses, and a kind with no
 * reason or with a bad item. `item` tells if a text is an item id.
 */
export function kindProblems(kinds: Keyed<{ readonly item?: unknown; readonly reason?: unknown }>, used: ReadonlySet<string>, item: RegExp): string[] {
  const problems: string[] = [];
  for (const [kind, decision] of Object.entries(kinds)) {
    if (!used.has(kind)) problems.push(`${KINDS_FILE}: no entry has the kind ${kind}. Remove the kind`);
    if (typeof decision.reason !== "string" || decision.reason.trim() === "") problems.push(`${KINDS_FILE}: the kind ${kind} has no reason`);
    if (typeof decision.item !== "string" || !item.test(decision.item)) {
      problems.push(`${KINDS_FILE}: the kind ${kind} has the item ${JSON.stringify(decision.item)}, which is not an item id`);
    }
  }
  return problems;
}

/** What has the procedure that covers a function: a manifest of the wraps, or the source of the wrap package. */
export type CoveredBy = "manifest" | "source";

/** The proofs of `coveringProblems()`: each tells if a procedure exists. */
export type CoveringProofs = Readonly<Record<CoveredBy, (procedure: string) => boolean>>;

/**
 * This function gives the problems of the entries that name a covering procedure. A kind with the field
 * `coveredBy` tells that another procedure covers its functions. Each entry of the kind then names that
 * procedure, and the proof of the kind finds it. An entry of another kind names no procedure.
 */
export function coveringProblems(
  file: string,
  homes: Keyed<Keyed<{ readonly kind?: string; readonly procedure?: string }>>,
  kinds: Keyed<{ readonly coveredBy?: CoveredBy }>,
  proofs: CoveringProofs,
): string[] {
  const problems: string[] = [];
  for (const [home, entries] of Object.entries(homes)) {
    for (const [name, { kind, procedure }] of Object.entries(entries)) {
      const by = kind === undefined ? undefined : kinds[kind]?.coveredBy;
      const at = `${file}: the entry ${home} ${name}`;
      if (by === undefined) {
        if (procedure !== undefined) problems.push(`${at} names the procedure ${procedure}, and no procedure covers a function of its kind. Remove the field procedure`);
      } else if (procedure === undefined) problems.push(`${at} has the kind ${kind} and names no procedure. Add the field procedure`);
      else if (!proofs[by](procedure)) {
        const where = by === "manifest" ? "no manifest of the wraps has it" : "the source of the package does not have it";
        problems.push(`${at} names the procedure ${procedure}, and ${where}`);
      }
    }
  }
  return problems;
}

/**
 * This function tells if a source text has a hand-written procedure: the last name of its path is a string
 * literal in it. A test of the package proves that the module has the procedure.
 */
export function namesProcedure(sources: readonly string[], procedure: string): boolean {
  const literal = JSON.stringify(procedure.slice(procedure.lastIndexOf(".") + 1));
  return sources.some((source) => source.includes(literal));
}

/** This function gives the kinds that the entries of the homes name. */
export function usedKindsOf(lists: Iterable<Keyed<Keyed<{ readonly kind?: string }>>>): Set<string> {
  const used = new Set<string>();
  for (const homes of lists) for (const entries of Object.values(homes)) for (const { kind } of Object.values(entries)) if (kind !== undefined) used.add(kind);
  return used;
}
