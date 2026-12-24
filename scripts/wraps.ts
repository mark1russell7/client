#!/usr/bin/env node
/**
 * The wraps of the homes. A wrap package has the procedures of one home: a general
 * package of the map of homes, from npm. Its file `wrap.json` names the home, the entry, the
 * namespace, the manifest file and the overlay. Its list `entries` names more entries of the same home,
 * each with its namespace and its manifest file. Each entry has its own ratchet and its own list entries.
 *
 * Each record file named below is in the folder of its wrap package. The shared decisions of the kinds are
 * in `wraps.kinds.json` at the root of the repository. `scripts/lib/wrap-records.ts` reads and writes the files.
 *
 * - `generate` writes the manifest of each wrap package from the types of its home. It also raises
 *   the ratchet of `wraps.coverage.json`, and it never lowers it. It removes the stale entries of
 *   `wraps.unwrapped.json`, but it adds no entry.
 * - `check` fails when a manifest is not the manifest that the generator gives now: then a function
 *   of the home has no procedure and no exemption. It also fails when the count of the functions
 *   with a procedure falls below the ratchet of its home. The share is only information.
 * - The ratchet also holds the count of the output fields with no description (`undescribed`). The
 *   count can only go down: `generate` keeps the lower count, and `check` fails when the count goes
 *   above the ratchet. The fix of a field is a doc comment in the home, not an overlay.
 *
 * Each function of a home with no procedure has an entry in `wraps.unwrapped.json`. The entry names
 * an item: the item that wraps the function, or the item that decides that it stays unwrapped. A
 * kind of `wraps.kinds.json` holds one decision for each function of the kind. The check fails for a function
 * with no entry, for an entry with no item or no reason, and for a stale entry: an entry of a
 * function that has a procedure now or that the home does not export.
 *
 * A kind with the field `coveredBy` tells that another procedure covers its functions. Each entry of the kind
 * then names that procedure in the field `procedure`. The check fails when the procedure does not exist: in no
 * manifest of the wraps (`manifest`), or not in the hand-written source of the package (`source`).
 *
 * A kind of the entries can have `coveredBy: "root"`. The root entry of the home then has each function of the entry.
 * The check compares the functions of the two entries, and it fails for a function that only the entry has.
 *
 * A wrap with `"pure": true` in its `wrap.json` has more checks (the gate of kind 1):
 *
 * - Each of its procedures has no effect: it reads nothing and writes nothing.
 * - The field `client.browser` of its package lists `.`, `./module` and `./register`.
 * - At least one program of `wraps.programs.json` calls one of its procedures.
 *
 * The check also lists each runtime entry of each wrapped home (`homeEntries`). An entry of the
 * `exports` map of a home that has a JavaScript file is a runtime entry. A runtime entry needs a wrap
 * package, or a decision in `wraps.entries.json` with an item (or a kind) and a reason.
 * The check fails for an entry with neither, and for a stale decision: an entry that has a wrap
 * package now or that the home does not export.
 *
 * The programs of `wraps.programs.json` call only the procedures of the pure wraps, also across
 * libraries. A program is in the package of its root call. The script starts each program two times, on the manifests of now. The two results
 * must be equal. `generate` records the result, and `check` fails when it changes.
 *
 * The checks of one home are the wraps gate of `@procedures/compiler/wraps`. Its bin
 * `procedures-wraps` runs the same gate in a package of another repository. This script adds the
 * ratchet, the pure wraps and the programs of the monorepo.
 *
 * To lower a ratchet, edit `wraps.coverage.json` and give the reason in the pull request.
 * The check also fails for a ratchet with no wrap: an entry that left its `wrap.json`.
 * Start the script after the build: it imports `packages/compiler/dist/wraps.js`.
 * With `--package`, the script does not start the programs.
 *
 * Run: node scripts/wraps.ts generate|check [--package <folder>]
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  coverageKey,
  coverageOf,
  countFell,
  entryFileOf,
  homeDirOf as homeDirOfWrap,
  ITEM_ID,
  manifestSource as wrapsManifestSource,
  prunedUnwrapped,
  raisedRatchet,
  undescribedOutputFields,
  undescribedRose,
  unwrappedProblems,
  wrapEntriesOf,
  wrapManifest,
  type Coverage,
  type ExemptFunction,
  type HomeExempt,
  type KindDecision,
  type UnwrappedEntry,
  type UnwrappedList,
  type WrapFile,
} from "../packages/compiler/dist/wraps.js";
import { readCommandLine } from "./lib/command-line.ts";
import { root, workspacePackages } from "./lib/workspace.ts";
import {
  COVERAGE_FILE,
  coveringProblems,
  ENTRIES_FILE,
  entriesOwners,
  foreignKeyProblems,
  kindProblems,
  namesProcedure,
  PROGRAMS_FILE,
  readCoverage,
  readHomes,
  readKinds,
  readPrograms,
  recordName,
  UNWRAPPED_FILE,
  usedKindsOf,
  writeCoverage,
  writeHomes,
  writePrograms,
  type CoveredBy,
  type RecordOwner,
} from "./lib/wrap-records.ts";

/** The command of this script that writes the manifests, as the header of each manifest names it. */
export const GENERATE_COMMAND = "node scripts/wraps.ts generate";

/** A program of `wraps.programs.json`: calls of the procedures of the pure wraps, as data. */
export interface WrapProgram {
  readonly name: string;
  /** The folder in `packages/` of the file of the program. The file does not hold this field. */
  readonly dir?: string;
  readonly description?: string;
  /** The root call. The calls in its input start first. */
  readonly program: { readonly $proc: readonly string[]; readonly input?: unknown };
  /** The result that `generate` recorded. */
  readonly result?: unknown;
}

/** The two results of a program, or its error. */
export type ProgramRun = { readonly first: unknown; readonly second: unknown } | { readonly error: string };

/** The fields of a procedure of a manifest that the script reads. */
interface ManifestProcedure {
  readonly name: string;
  readonly effects?: { readonly reads?: readonly string[]; readonly writes?: readonly string[] };
}

/** The manifest fields that the script reads. */
interface Manifest {
  readonly package: string;
  readonly version?: string;
  readonly procedures: readonly ManifestProcedure[];
  readonly exempt: readonly ExemptFunction[];
}

/** The entries of a package that runs in a browser. */
const BROWSER_ENTRIES = [".", "./module", "./register"];

/** The problems of a pure wrap: a procedure with an effect, and a browser entry that is not listed. */
export function pureProblems(dir: string, manifest: Pick<Manifest, "procedures">, packageJson: Record<string, unknown>): string[] {
  const problems: string[] = [];
  for (const procedure of manifest.procedures) {
    const effects = procedure.effects;
    if (effects === undefined || (effects.reads?.length ?? 0) > 0 || (effects.writes?.length ?? 0) > 0) {
      problems.push(`packages/${dir}: the procedure ${procedure.name} has an effect, but wrap.json says that the wrap is pure`);
    }
  }
  const client = packageJson["client"] as { browser?: unknown } | undefined;
  const browser = Array.isArray(client?.browser) ? (client.browser as unknown[]) : [];
  for (const entry of BROWSER_ENTRIES) {
    if (!browser.includes(entry)) problems.push(`packages/${dir}: client.browser of package.json does not list ${entry}. A pure wrap runs in a browser`);
  }
  return problems;
}

/** The path of each call in a value, in the order of a walk. The value of a `$literal` is data. */
export function callPaths(value: unknown): string[][] {
  const paths: string[][] = [];
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (node === null || typeof node !== "object") return;
    const object = node as Record<string, unknown>;
    if ("$literal" in object) return;
    const path = object["$proc"];
    if (Array.isArray(path) && path.every((segment) => typeof segment === "string")) paths.push(path as string[]);
    for (const [key, item] of Object.entries(object)) if (key !== "$proc") visit(item);
  };
  visit(value);
  return paths;
}

function startsWith(path: readonly string[], prefix: readonly string[]): boolean {
  return prefix.length <= path.length && prefix.every((segment, index) => path[index] === segment);
}

/**
 * The wrap of a call: the wrap with the longest namespace at the start of the path. The namespace
 * `optional.read` of an entry is longer than the namespace `optional` of the root of its home.
 */
export function wrapOfPath<W extends { readonly namespace: readonly string[] }>(path: readonly string[], wraps: readonly W[]): W | undefined {
  let found: W | undefined;
  for (const candidate of wraps) {
    if (startsWith(path, candidate.namespace) && (found === undefined || candidate.namespace.length > found.namespace.length)) found = candidate;
  }
  return found;
}

/** The file of a program in the messages. */
function programsFileOf(program: WrapProgram): string {
  return program.dir === undefined ? PROGRAMS_FILE : recordName(program.dir, PROGRAMS_FILE);
}

/**
 * The problems of the use of the pure wraps by the programs: a program with no name or the name
 * of another program, a call outside the pure wraps, a program in the folder of a package that does
 * not have its root call, and a pure wrap that no program uses.
 */
export function programUseProblems(programs: readonly WrapProgram[], wraps: readonly { readonly dir: string; readonly namespace: readonly string[] }[]): string[] {
  const problems: string[] = [];
  const names = new Set<string>();
  const used = new Set<string>();
  for (const program of programs) {
    const file = programsFileOf(program);
    if (typeof program.name !== "string" || program.name === "") problems.push(`${file}: a program has no name`);
    else if (names.has(program.name)) problems.push(`${file}: two programs have the name ${program.name}`);
    names.add(program.name);
    const paths = callPaths(program.program);
    if (paths.length === 0) problems.push(`${file}: the program ${program.name} has no call`);
    for (const path of paths) {
      const wrap = wrapOfPath(path, wraps);
      if (wrap === undefined) problems.push(`${file}: the program ${program.name} calls ${path.join(".")}, which is not a procedure of a pure wrap`);
      else used.add(wrap.dir);
    }
    const own = paths[0] === undefined ? undefined : wrapOfPath(paths[0], wraps);
    if (program.dir !== undefined && own !== undefined && own.dir !== program.dir) {
      problems.push(`${file}: the root call of the program ${program.name} is a procedure of packages/${own.dir}. Move the program to ${recordName(own.dir, PROGRAMS_FILE)}`);
    }
  }
  for (const dir of new Set(wraps.map((wrap) => wrap.dir))) {
    if (!used.has(dir)) problems.push(`packages/${dir}: no program of wraps.programs.json calls a procedure of the pure wrap`);
  }
  return problems;
}

/**
 * The problems of the run of a program: an error, two results that differ, and, with `recorded`,
 * a result that is not the recorded result.
 */
export function runProblems(program: WrapProgram, run: ProgramRun, recorded: boolean): string[] {
  const file = programsFileOf(program);
  if ("error" in run) return [`${file}: the program ${program.name} fails: ${run.error}`];
  if (!isDeepStrictEqual(run.first, run.second)) return [`${file}: the program ${program.name} gives two different results in two runs`];
  if (!recorded) return [];
  if (!("result" in program)) return [`${file}: the program ${program.name} has no recorded result. Start node scripts/wraps.ts generate`];
  if (!isDeepStrictEqual(run.first, program.result)) {
    return [`${file}: the program ${program.name} gives ${JSON.stringify(run.first)}, not the recorded result ${JSON.stringify(program.result)}`];
  }
  return [];
}

/**
 * The problem of a home whose count of output fields with no description is above its ratchet. It names each field,
 * because the new field is one of them.
 */
export function undescribedProblem(dir: string, key: string, fields: readonly string[], ratchet: number): string {
  return `${dir}: ${key} has ${fields.length} output fields with no description, above the ratchet of ${ratchet}. Add a doc comment to the field in the home: ${fields.join(", ")}`;
}

/**
 * This function gives a problem for each key of the ratchet of a package that is not a wrap of the package. A
 * ratchet with no wrap counts nothing, so a wrap that leaves `wrap.json` must also leave the ratchet.
 */
export function staleRatchetProblems(ratchet: Readonly<Record<string, unknown>>, keys: readonly string[], file: string = COVERAGE_FILE): string[] {
  const wrapped = new Set(keys);
  return Object.keys(ratchet)
    .filter((key) => !wrapped.has(key))
    .map((key) => `${file}: ${key} has a ratchet and no wrap. Remove the key and give the reason in the pull request`);
}

/** The source text of a manifest file, with the command of this script in its header. */
export function manifestSource(manifest: Manifest): string {
  return wrapsManifestSource(manifest, GENERATE_COMMAND);
}

/** The decisions of the entries: the same shape as the list of the functions, with an entry of a home in place of a function. */
export type EntryDecisions = UnwrappedList;

/** The runtime exports of an entry of a home, or `undefined` when the home has no such module. */
export type LoadEntry = (home: string, entry: string) => Promise<Readonly<Record<string, unknown>> | undefined>;

/**
 * This function gives the problems of the decisions with a kind that the root entry covers (`coveredBy` is
 * `"root"`). Each function of such an entry must be the same function in the root entry. A new function that only the
 * entry has thus fails the check, and it does not stay without a procedure.
 */
export async function rootEntryProblems(list: EntryDecisions, covers: (kind: string) => boolean, load: LoadEntry, fileOf: (home: string) => string = () => ENTRIES_FILE): Promise<string[]> {
  const problems: string[] = [];
  for (const [home, decided] of Object.entries(list.homes)) {
    const entries = Object.entries(decided).filter(([, { kind }]) => kind !== undefined && covers(kind));
    if (entries.length === 0) continue;
    const rootExports = (await load(home, ".")) ?? {};
    for (const [entry] of entries) {
      const own = await load(home, entry);
      // A stale entry is a problem of entryProblems
      if (own === undefined) continue;
      const missing = Object.keys(own).filter((name) => typeof own[name] === "function" && rootExports[name] !== own[name]).sort();
      if (missing.length > 0) problems.push(`${fileOf(home)}: the root entry of ${home} does not cover ${missing.join(", ")} of ${entry}. Wrap the entry, or change its decision`);
    }
  }
  return problems;
}

/** The entries of one wrapped home: all its runtime entries, and the entries that have a wrap package. */
export interface HomeEntries {
  /** The npm name of the home. */
  readonly home: string;
  /** Each runtime entry of the `exports` map of the home. */
  readonly runtime: readonly string[];
  /** The entries that a wrap package covers. */
  readonly wrapped: readonly string[];
}

/**
 * This function gives the runtime entries of a package, from its manifest. A runtime entry has a
 * JavaScript file. A pattern entry (`./dependencies/*`), a `.json` file, a stylesheet and
 * `./package.json` are not runtime entries: they have no function. A package with no `exports` map has the
 * entry `.` when it has a `main`.
 */
export function runtimeEntriesOf(manifest: Record<string, unknown>): string[] {
  const exportsMap = manifest["exports"];
  const keys =
    exportsMap !== null && typeof exportsMap === "object" && Object.keys(exportsMap).some((key) => key.startsWith("."))
      ? Object.keys(exportsMap as Record<string, unknown>).filter((key) => key.startsWith("."))
      : ["."];
  return keys
    .filter((key) => !key.includes("*") && key !== "./package.json")
    .filter((key) => {
      const file = entryFileOf(manifest, key);
      return file !== undefined && !file.endsWith(".json") && !file.endsWith(".css");
    })
    .sort();
}

/**
 * The problems of the entry decisions against the entries of the wrapped homes. `fileOf` gives the file of the
 * decisions of a home, for the messages.
 */
export function entryProblems(list: EntryDecisions, homes: readonly HomeEntries[], fileOf: (home: string) => string = () => ENTRIES_FILE): string[] {
  const problems: string[] = [];
  const usedKinds = new Set<string>();
  for (const { home, runtime, wrapped } of homes) {
    const decided = list.homes[home] ?? {};
    for (const entry of runtime) {
      if (wrapped.includes(entry) || decided[entry] !== undefined) continue;
      problems.push(
        `${fileOf(home)}: ${home} exports the entry ${entry} with no wrap package and no decision. Add a wrap package for it, or add a decision with the item that wraps it or keeps it unwrapped`,
      );
    }
    for (const [entry, decision] of Object.entries(decided)) {
      const at = `${fileOf(home)}: the decision ${home} ${entry}`;
      if (wrapped.includes(entry)) {
        problems.push(`${at} is stale: a wrap package covers the entry now. Remove the decision`);
        continue;
      }
      if (!runtime.includes(entry)) {
        problems.push(`${at} is stale: ${home} has no runtime entry ${entry}. Remove the decision`);
        continue;
      }
      if (typeof decision.reason !== "string" || decision.reason.trim() === "") problems.push(`${at} has no reason`);
      if (decision.item !== undefined && decision.kind !== undefined) problems.push(`${at} has an item and a kind. Give one of the two`);
      else if (decision.kind !== undefined) {
        usedKinds.add(decision.kind);
        if (list.kinds[decision.kind] === undefined) problems.push(`${at} has the kind ${decision.kind}, which is not in kinds`);
      } else if (decision.item === undefined) problems.push(`${at} has no item and no kind`);
      else if (!ITEM_ID.test(decision.item)) problems.push(`${at} has the item ${JSON.stringify(decision.item)}, which is not an item id`);
    }
  }
  const known = new Set(homes.map(({ home }) => home));
  for (const home of Object.keys(list.homes)) {
    if (!known.has(home)) problems.push(`${fileOf(home)}: the home ${home} has no wrap package. Remove its decisions`);
  }
  problems.push(...kindProblems(list.kinds, usedKinds, ITEM_ID));
  return problems;
}

/** The decisions of the homes after `generate`: with no stale decision and no unknown home. */
export function prunedEntries(list: Pick<EntryDecisions, "homes">, homes: readonly HomeEntries[]): { homes: EntryDecisions["homes"]; removed: string[] } {
  const removed: string[] = [];
  const byHome = new Map(homes.map((home) => [home.home, home]));
  const kept: Record<string, Record<string, UnwrappedList["homes"][string][string]>> = {};
  for (const home of Object.keys(list.homes).sort()) {
    const found = byHome.get(home);
    if (found === undefined) {
      removed.push(`${home} (the home has no wrap package)`);
      continue;
    }
    const decisions: Record<string, UnwrappedList["homes"][string][string]> = {};
    for (const entry of Object.keys(list.homes[home]!).sort()) {
      if (found.runtime.includes(entry) && !found.wrapped.includes(entry)) decisions[entry] = list.homes[home]![entry]!;
      else removed.push(`${home} ${entry}`);
    }
    if (Object.keys(decisions).length > 0) kept[home] = decisions;
  }
  return { homes: kept, removed };
}

/** One line for each wrapped home: the count of its runtime entries, and the entry of each state. */
export function entriesReport(list: EntryDecisions, homes: readonly HomeEntries[]): string[] {
  return homes.map(({ home, runtime, wrapped }) => {
    const decided = runtime.filter((entry) => !wrapped.includes(entry) && list.homes[home]?.[entry] !== undefined);
    const open = runtime.filter((entry) => !wrapped.includes(entry) && !decided.includes(entry));
    const part = (label: string, entries: readonly string[]): string => (entries.length === 0 ? "" : `; ${label} ${entries.join(" ")}`);
    return `${home}: ${runtime.length} runtime entries${part("wrapped", runtime.filter((entry) => wrapped.includes(entry)))}${part("decided", decided)}${part("OPEN", open)}`;
  });
}

/** The entries of each wrapped home, from the `exports` map of the home and the wrap packages. */
export function homeEntriesOf(wraps: readonly { readonly home: string; readonly entry: string; readonly homeManifest: Record<string, unknown> }[]): HomeEntries[] {
  const byHome = new Map<string, { runtime: Set<string>; wrapped: Set<string> }>();
  for (const { home, entry, homeManifest } of wraps) {
    const found = byHome.get(home) ?? { runtime: new Set<string>(), wrapped: new Set<string>() };
    for (const key of runtimeEntriesOf(homeManifest)) found.runtime.add(key);
    found.wrapped.add(entry);
    byHome.set(home, found);
  }
  return [...byHome.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([home, { runtime, wrapped }]) => ({ home, runtime: [...runtime].sort(), wrapped: [...wrapped].sort() }));
}

interface WrapPackage {
  readonly dir: string;
  readonly path: string;
  readonly wrap: WrapFile;
  readonly packageJson: Record<string, unknown>;
}

/** The wraps of the packages, one for each entry of a `wrap.json`. */
function wrapPackages(only: string | undefined): WrapPackage[] {
  return workspacePackages()
    .filter(({ dir, path }) => existsSync(join(path, "wrap.json")) && (only === undefined || dir === only))
    .flatMap(({ dir, path, manifest }) =>
      wrapEntriesOf(JSON.parse(readFileSync(join(path, "wrap.json"), "utf8")) as WrapFile).map((wrap) => ({
        dir,
        path,
        packageJson: manifest as Record<string, unknown>,
        wrap,
      })),
    );
}

/** The wrap package as the gate of the compiler reads it. */
function compilerWrapOf(pkg: WrapPackage): { readonly dir: string; readonly wrap: WrapFile; readonly packageJson: Record<string, unknown> } {
  return { dir: pkg.path, wrap: pkg.wrap, packageJson: pkg.packageJson };
}

function homeDirOf(pkg: WrapPackage): string {
  return homeDirOfWrap(compilerWrapOf(pkg));
}

/** The manifest of a wrap now: the fields that the script reads, and the schemas of the outputs. */
function manifestOf(pkg: WrapPackage): Manifest & Parameters<typeof undescribedOutputFields>[0] & { readonly procedures: readonly { readonly path: readonly string[] }[] } {
  return wrapManifest(compilerWrapOf(pkg)) as Manifest & ReturnType<typeof wrapManifest>;
}

/** The wraps of one package, for its records. */
function ownersOf(packages: readonly WrapPackage[]): RecordOwner[] {
  const byDir = new Map<string, { dir: string; path: string; wraps: { home: string; entry: string }[] }>();
  for (const { dir, path, wrap } of packages) {
    const owner = byDir.get(dir) ?? { dir, path, wraps: [] };
    owner.wraps.push({ home: wrap.home, entry: wrap.entry ?? "." });
    byDir.set(dir, owner);
  }
  return [...byDir.values()];
}

interface ClientApi {
  readonly ProcedureRegistry: new () => unknown;
  readonly registerModules: (registry: unknown, modules: readonly unknown[]) => void;
  readonly Client: new (options: { transport: unknown }) => {
    useRegistry(registry: unknown): { exec(path: readonly string[], input: unknown): Promise<unknown> };
  };
}

interface PureWrap {
  readonly pkg: WrapPackage;
  readonly manifest: Manifest;
}

/**
 * This function gives the two runs of each program on the pure wraps. Each module comes from a
 * manifest of now and the functions of its home, so the runs need no build of the wrap packages.
 */
async function runPrograms(wraps: readonly PureWrap[], programs: readonly WrapProgram[]): Promise<ProgramRun[]> {
  const api = (await import(pathToFileURL(join(root, "packages", "client", "dist", "index.js")).href)) as ClientApi;
  const { exportsModule } = (await import(pathToFileURL(join(root, "packages", "compiler", "dist", "index.js")).href)) as {
    exportsModule: (manifest: Manifest, functions: unknown, options: { name: string }) => unknown;
  };
  const modules: unknown[] = [];
  for (const { pkg, manifest } of wraps) {
    const homeDir = homeDirOf(pkg);
    const homeManifest = JSON.parse(readFileSync(join(homeDir, "package.json"), "utf8")) as Record<string, unknown>;
    const entryFile = entryFileOf(homeManifest, pkg.wrap.entry ?? ".");
    if (entryFile === undefined) throw new Error(`packages/${pkg.dir}: ${pkg.wrap.home} has no JavaScript file for the entry ${pkg.wrap.entry ?? "."}`);
    const functions = await import(pathToFileURL(join(homeDir, entryFile)).href);
    // A registry skips a second module with the same name, so the name has the entry
    modules.push(exportsModule(manifest, functions, { name: `${String(pkg.packageJson["name"])}${(pkg.wrap.entry ?? ".").slice(1)}` }));
  }
  const registry = new api.ProcedureRegistry();
  api.registerModules(registry, modules);
  // A program runs in this process: the client never uses the transport
  const transport = { name: "none", send: async function* () {}, close: async () => {} };
  const client = new api.Client({ transport }).useRegistry(registry);
  // A result goes through JSON, as the result of a call of a host does
  const once = async (program: WrapProgram): Promise<unknown> =>
    JSON.parse(JSON.stringify((await client.exec(program.program.$proc, program.program.input)) ?? null)) as unknown;
  const runs: ProgramRun[] = [];
  for (const program of programs) {
    try {
      runs.push({ first: await once(program), second: await once(program) });
    } catch (error) {
      runs.push({ error: error instanceof Error ? error.message : String(error) });
    }
  }
  return runs;
}

/** The texts of the hand-written source files of a package: no test and no manifest. */
function sourcesOf(path: string, manifests: readonly string[]): string[] {
  const generated = new Set(manifests.map((file) => join(path, file)));
  return readdirSync(join(path, "src"), { recursive: true, encoding: "utf8" })
    .map((file) => join(path, "src", file))
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts") && !generated.has(file))
    .map((file) => readFileSync(file, "utf8"));
}

async function main(argv: readonly string[]): Promise<number> {
  const usage = "node scripts/wraps.ts generate|check [--package <folder>]";
  const line = readCommandLine(argv, { values: ["package"], positionals: 1 }, usage);
  const [command] = line.positionals;
  const only = line.value("package");
  if (command !== "generate" && command !== "check") {
    console.error(`Usage: ${usage}`);
    return 2;
  }
  const packages = wrapPackages(only);
  if (packages.length === 0) {
    // Without this rule, a wrong folder name passes the check
    console.error(only === undefined ? "No package has a wrap." : `packages/${only}: the package does not exist, or it has no wrap.`);
    return 2;
  }
  const owners = ownersOf(packages);
  const ratchets = new Map(owners.map(({ dir, path }) => [dir, readCoverage<Coverage>(path)]));
  const kinds = readKinds<KindDecision & { readonly coveredBy?: CoveredBy }>(root);
  const problems: string[] = [];
  const pure: PureWrap[] = [];
  const homes: HomeExempt[] = [];
  const paths = new Set<string>();
  for (const pkg of packages) {
    const manifest = manifestOf(pkg);
    for (const { path } of manifest.procedures) paths.add(path.join("."));
    if (pkg.wrap.pure === true) pure.push({ pkg, manifest });
    const file = join(pkg.path, pkg.wrap.manifest);
    const source = manifestSource(manifest);
    const undescribed = undescribedOutputFields(manifest);
    const now = { ...coverageOf(manifest), undescribed: undescribed.length };
    const key = coverageKey(pkg.wrap);
    const ratchet = ratchets.get(pkg.dir)!;
    const before = ratchet[key];
    const share = `${now.procedures} of ${now.functions} functions have a procedure, ${now.undescribed} output fields have no description`;
    homes.push({ dir: `packages/${pkg.dir}`, key, exempt: manifest.exempt });
    if (command === "generate") {
      // The first entry of a package makes its folder of manifests
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, source);
      ratchet[key] = raisedRatchet(before, now);
      console.log(`packages/${pkg.dir}: ${key}, ${share}`);
      continue;
    }
    const current = existsSync(file) ? readFileSync(file, "utf8").replace(/\r\n/g, "\n") : "";
    if (current !== source) {
      problems.push(`packages/${pkg.dir}: ${pkg.wrap.manifest} is not the manifest of ${key} now. Start node scripts/wraps.ts generate`);
    }
    if (before === undefined) problems.push(`packages/${pkg.dir}: ${COVERAGE_FILE} has no ratchet for ${key}. Start node scripts/wraps.ts generate`);
    else if (countFell(now, before)) {
      problems.push(`packages/${pkg.dir}: ${key} has ${now.procedures} functions with a procedure, below the ratchet of ${before.procedures}`);
    } else if (before.undescribed === undefined) {
      problems.push(`packages/${pkg.dir}: ${COVERAGE_FILE} has no count of output fields with no description for ${key}. Start node scripts/wraps.ts generate`);
    } else if (undescribedRose(now, before)) {
      problems.push(undescribedProblem(`packages/${pkg.dir}`, key, undescribed, before.undescribed));
    } else console.log(`packages/${pkg.dir}: ${key}, ${share}`);
  }
  // The browser entries are a rule of the package, so the entries of one package are one check
  for (const dir of new Set(pure.map(({ pkg }) => pkg.dir))) {
    const own = pure.filter(({ pkg }) => pkg.dir === dir);
    problems.push(...pureProblems(dir, { procedures: own.flatMap(({ manifest }) => manifest.procedures) }, own[0]!.pkg.packageJson));
  }
  for (const { dir, path, wraps } of owners) {
    const ratchet = ratchets.get(dir)!;
    problems.push(...staleRatchetProblems(ratchet, wraps.map(coverageKey), recordName(dir, COVERAGE_FILE)));
    if (command === "generate") writeCoverage(path, ratchet);
  }
  const programs = only === undefined ? owners.flatMap(({ dir, path }) => readPrograms<WrapProgram>(path).map((program) => ({ ...program, dir }))) : [];
  if (only === undefined) {
    problems.push(...programUseProblems(programs, pure.map(({ pkg }) => ({ dir: pkg.dir, namespace: pkg.wrap.namespace }))));
    const runs = programs.length > 0 ? await runPrograms(pure, programs) : [];
    programs.forEach((program, index) => problems.push(...runProblems(program, runs[index]!, command === "check")));
    if (command === "generate") {
      for (const { dir, path } of owners) {
        const own = programs.flatMap(({ dir: at, ...program }, index) => {
          const run = runs[index]!;
          return at !== dir ? [] : ["error" in run ? program : { ...program, result: run.first }];
        });
        if (own.length > 0) writePrograms(path, own);
      }
    }
    console.log(`${programs.length} programs on ${pure.length} pure wraps`);
  }
  const homeEntries =
    only === undefined
      ? homeEntriesOf(
          packages.map((pkg) => ({
            home: pkg.wrap.home,
            entry: pkg.wrap.entry ?? ".",
            homeManifest: JSON.parse(readFileSync(join(homeDirOf(pkg), "package.json"), "utf8")) as Record<string, unknown>,
          })),
        )
      : [];
  if (only === undefined) {
    // The decisions of the entries of a home are in one package, also when more packages wrap the home
    const ownerOf = entriesOwners(owners);
    const decided: Record<string, EntryDecisions["homes"][string]> = {};
    for (const { dir, path } of owners) {
      const mine = homeEntries.filter(({ home }) => ownerOf.get(home) === dir);
      let own: EntryDecisions["homes"] = readHomes<UnwrappedEntry>(path, ENTRIES_FILE);
      problems.push(...foreignKeyProblems(dir, ENTRIES_FILE, own, mine.map(({ home }) => home), "a home with its entry decisions in the folder"));
      own = Object.fromEntries(Object.entries(own).filter(([home]) => ownerOf.get(home) === dir));
      if (command === "generate") {
        const pruned = prunedEntries({ homes: own }, mine);
        for (const entry of pruned.removed) console.log(`${recordName(dir, ENTRIES_FILE)}: removed the stale decision ${entry}`);
        if (pruned.removed.length > 0) writeHomes(path, ENTRIES_FILE, pruned.homes);
        own = pruned.homes;
      }
      Object.assign(decided, own);
    }
    const entries: EntryDecisions = { kinds: kinds.entries, homes: decided };
    problems.push(...entryProblems(entries, homeEntries, (home) => recordName(ownerOf.get(home) ?? home, ENTRIES_FILE)));
    const homeDirs = new Map(packages.map((pkg) => [pkg.wrap.home, homeDirOf(pkg)]));
    const load: LoadEntry = async (home, entry) => {
      const dir = homeDirs.get(home);
      const file = dir === undefined ? undefined : entryFileOf(JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as Record<string, unknown>, entry);
      return file === undefined ? undefined : ((await import(pathToFileURL(join(dir!, file)).href)) as Record<string, unknown>);
    };
    const rootCovers = (kind: string): boolean => (kinds.entries[kind] as { coveredBy?: string } | undefined)?.coveredBy === "root";
    problems.push(...(await rootEntryProblems(entries, rootCovers, load, (home) => recordName(ownerOf.get(home) ?? home, ENTRIES_FILE))));
    for (const line of entriesReport(entries, homeEntries)) console.log(line);
  }
  const lists: UnwrappedList["homes"][] = [];
  for (const { dir, path, wraps } of owners) {
    const own = homes.filter((home) => home.dir === `packages/${dir}`);
    let list: UnwrappedList["homes"] = readHomes<UnwrappedEntry>(path, UNWRAPPED_FILE);
    problems.push(...foreignKeyProblems(dir, UNWRAPPED_FILE, list, wraps.map(coverageKey), "a wrap"));
    if (command === "generate") {
      const pruned = prunedUnwrapped({ kinds: {}, homes: list }, own, false);
      for (const entry of pruned.removed) console.log(`${recordName(dir, UNWRAPPED_FILE)}: removed the stale entry ${entry}`);
      if (pruned.removed.length > 0) writeHomes(path, UNWRAPPED_FILE, pruned.list.homes);
      list = pruned.list.homes;
    }
    problems.push(...unwrappedProblems({ kinds: kinds.unwrapped, homes: list }, own, false, { file: recordName(dir, UNWRAPPED_FILE), command: GENERATE_COMMAND }));
    lists.push(list);
    const sources = sourcesOf(path, packages.filter((pkg) => pkg.dir === dir).map(({ wrap }) => wrap.manifest));
    problems.push(
      ...coveringProblems(recordName(dir, UNWRAPPED_FILE), list, kinds.unwrapped, {
        // The wrap of another package can have the procedure, so the check of one package does not look for it
        manifest: (procedure) => only !== undefined || paths.has(procedure),
        source: (procedure) => namesProcedure(sources, procedure),
      }),
    );
  }
  if (only === undefined) problems.push(...kindProblems(kinds.unwrapped, usedKindsOf(lists), ITEM_ID));
  for (const problem of problems) console.error(problem);
  if (problems.length === 0 && command === "check") {
    console.log(
      `The ${packages.length} wraps are current, no count of procedures fell, no count of output fields with no description rose, and each function with no procedure names an item. Each runtime entry of the wrapped homes has a wrap package or a decision.`,
    );
  }
  return problems.length === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await main(process.argv.slice(2));
}
