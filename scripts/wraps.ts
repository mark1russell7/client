#!/usr/bin/env node
/**
 * The wraps of the homes. A wrap package has the procedures of one home: a general
 * package of the map of homes, from npm. Its file `wrap.json` names the home, the entry, the
 * namespace, the manifest file and the overlay.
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
 * kind of `kinds` holds one decision for each function of the kind. The check fails for a function
 * with no entry, for an entry with no item or no reason, and for a stale entry: an entry of a
 * function that has a procedure now or that the home does not export.
 *
 * A wrap with `"pure": true` in its `wrap.json` has more checks (the gate of kind 1):
 *
 * - Each of its procedures has no effect: it reads nothing and writes nothing.
 * - The field `client.browser` of its package lists `.`, `./module` and `./register`.
 * - At least one program of `wraps.programs.json` calls one of its procedures.
 *
 * The programs of `wraps.programs.json` call only the procedures of the pure wraps, also across
 * libraries. The script starts each program two times, on the manifests of now. The two results
 * must be equal. `generate` records the result, and `check` fails when it changes.
 *
 * The checks of one home are the wraps gate of `@procedures/compiler/wraps`. Its bin
 * `procedures-wraps` runs the same gate in a package of another repository. This script adds the
 * ratchet, the pure wraps and the programs of the monorepo.
 *
 * To lower a ratchet, edit `wraps.coverage.json` and give the reason in the pull request.
 * Start the script after the build: it imports `packages/compiler/dist/wraps.js`.
 * With `--package`, the script does not start the programs.
 *
 * Run: node scripts/wraps.ts generate|check [--package <folder>]
 */

import { existsSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  coverageKey,
  coverageOf,
  countFell,
  entryFileOf,
  homeDirOf as homeDirOfWrap,
  manifestSource as wrapsManifestSource,
  parseUnwrapped,
  prunedUnwrapped,
  raisedRatchet,
  undescribedOutputFields,
  undescribedRose,
  unwrappedProblems,
  wrapManifest,
  type Coverage,
  type ExemptFunction,
  type HomeExempt,
  type UnwrappedList,
  type WrapFile,
} from "../packages/compiler/dist/wraps.js";
import { root, workspacePackages } from "./lib/workspace.ts";

/** The command of this script that writes the manifests, as the header of each manifest names it. */
export const GENERATE_COMMAND = "node scripts/wraps.ts generate";

/** A program of `wraps.programs.json`: calls of the procedures of the pure wraps, as data. */
export interface WrapProgram {
  readonly name: string;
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

const RATCHET = join(root, "wraps.coverage.json");
const PROGRAMS = join(root, "wraps.programs.json");
const UNWRAPPED = join(root, "wraps.unwrapped.json");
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

/**
 * The problems of the use of the pure wraps by the programs: a program with no name or the name
 * of another program, a call outside the pure wraps, and a pure wrap that no program uses.
 */
export function programUseProblems(programs: readonly WrapProgram[], wraps: readonly { readonly dir: string; readonly namespace: readonly string[] }[]): string[] {
  const problems: string[] = [];
  const names = new Set<string>();
  const used = new Set<string>();
  for (const program of programs) {
    if (typeof program.name !== "string" || program.name === "") problems.push("wraps.programs.json: a program has no name");
    else if (names.has(program.name)) problems.push(`wraps.programs.json: two programs have the name ${program.name}`);
    names.add(program.name);
    const paths = callPaths(program.program);
    if (paths.length === 0) problems.push(`wraps.programs.json: the program ${program.name} has no call`);
    for (const path of paths) {
      const wrap = wrapOfPath(path, wraps);
      if (wrap === undefined) problems.push(`wraps.programs.json: the program ${program.name} calls ${path.join(".")}, which is not a procedure of a pure wrap`);
      else used.add(wrap.dir);
    }
  }
  for (const wrap of wraps) {
    if (!used.has(wrap.dir)) problems.push(`packages/${wrap.dir}: no program of wraps.programs.json calls a procedure of the pure wrap`);
  }
  return problems;
}

/**
 * The problems of the run of a program: an error, two results that differ, and, with `recorded`,
 * a result that is not the recorded result.
 */
export function runProblems(program: WrapProgram, run: ProgramRun, recorded: boolean): string[] {
  if ("error" in run) return [`wraps.programs.json: the program ${program.name} fails: ${run.error}`];
  if (!isDeepStrictEqual(run.first, run.second)) return [`wraps.programs.json: the program ${program.name} gives two different results in two runs`];
  if (!recorded) return [];
  if (!("result" in program)) return [`wraps.programs.json: the program ${program.name} has no recorded result. Start node scripts/wraps.ts generate`];
  if (!isDeepStrictEqual(run.first, program.result)) {
    return [`wraps.programs.json: the program ${program.name} gives ${JSON.stringify(run.first)}, not the recorded result ${JSON.stringify(program.result)}`];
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

/** The source text of a manifest file, with the command of this script in its header. */
export function manifestSource(manifest: Manifest): string {
  return wrapsManifestSource(manifest, GENERATE_COMMAND);
}

interface WrapPackage {
  readonly dir: string;
  readonly path: string;
  readonly wrap: WrapFile;
  readonly packageJson: Record<string, unknown>;
}

function wrapPackages(only: string | undefined): WrapPackage[] {
  return workspacePackages()
    .filter(({ dir, path }) => existsSync(join(path, "wrap.json")) && (only === undefined || dir === only))
    .map(({ dir, path, manifest }) => ({
      dir,
      path,
      packageJson: manifest as Record<string, unknown>,
      wrap: JSON.parse(readFileSync(join(path, "wrap.json"), "utf8")) as WrapFile,
    }));
}

/** The wrap package as the gate of the compiler reads it. */
function compilerWrapOf(pkg: WrapPackage): { readonly dir: string; readonly wrap: WrapFile; readonly packageJson: Record<string, unknown> } {
  return { dir: pkg.path, wrap: pkg.wrap, packageJson: pkg.packageJson };
}

function homeDirOf(pkg: WrapPackage): string {
  return homeDirOfWrap(compilerWrapOf(pkg));
}

/** The manifest of a wrap now: the fields that the script reads, and the schemas of the outputs. */
function manifestOf(pkg: WrapPackage): Manifest & Parameters<typeof undescribedOutputFields>[0] {
  return wrapManifest(compilerWrapOf(pkg)) as Manifest & ReturnType<typeof wrapManifest>;
}

function readRatchet(): Record<string, Coverage> {
  return existsSync(RATCHET) ? (JSON.parse(readFileSync(RATCHET, "utf8")) as Record<string, Coverage>) : {};
}

function readUnwrapped(): UnwrappedList {
  return parseUnwrapped(existsSync(UNWRAPPED) ? readFileSync(UNWRAPPED, "utf8") : undefined);
}

function readPrograms(): WrapProgram[] {
  if (!existsSync(PROGRAMS)) return [];
  return (JSON.parse(readFileSync(PROGRAMS, "utf8")) as { programs: WrapProgram[] }).programs;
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
    modules.push(exportsModule(manifest, functions, { name: String(pkg.packageJson["name"]) }));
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

async function main(argv: readonly string[]): Promise<number> {
  const command = argv[0];
  const at = argv.indexOf("--package");
  const only = at >= 0 ? argv[at + 1] : undefined;
  if (command !== "generate" && command !== "check") {
    console.error("Usage: node scripts/wraps.ts generate|check [--package <folder>]");
    return 2;
  }
  const packages = wrapPackages(only);
  const ratchet = readRatchet();
  const unwrapped = readUnwrapped();
  const problems: string[] = [];
  const pure: PureWrap[] = [];
  const homes: HomeExempt[] = [];
  for (const pkg of packages) {
    const manifest = manifestOf(pkg);
    if (pkg.wrap.pure === true) {
      pure.push({ pkg, manifest });
      problems.push(...pureProblems(pkg.dir, manifest, pkg.packageJson));
    }
    const file = join(pkg.path, pkg.wrap.manifest);
    const source = manifestSource(manifest);
    const undescribed = undescribedOutputFields(manifest);
    const now = { ...coverageOf(manifest), undescribed: undescribed.length };
    const key = coverageKey(pkg.wrap);
    const before = ratchet[key];
    const share = `${now.procedures} of ${now.functions} functions have a procedure, ${now.undescribed} output fields have no description`;
    homes.push({ dir: `packages/${pkg.dir}`, key, exempt: manifest.exempt });
    if (command === "generate") {
      writeFileSync(file, source);
      ratchet[key] = raisedRatchet(before, now);
      console.log(`packages/${pkg.dir}: ${key}, ${share}`);
      continue;
    }
    const current = existsSync(file) ? readFileSync(file, "utf8").replace(/\r\n/g, "\n") : "";
    if (current !== source) {
      problems.push(`packages/${pkg.dir}: ${pkg.wrap.manifest} is not the manifest of ${key} now. Start node scripts/wraps.ts generate`);
    }
    if (before === undefined) problems.push(`packages/${pkg.dir}: wraps.coverage.json has no ratchet for ${key}. Start node scripts/wraps.ts generate`);
    else if (countFell(now, before)) {
      problems.push(`packages/${pkg.dir}: ${key} has ${now.procedures} functions with a procedure, below the ratchet of ${before.procedures}`);
    } else if (before.undescribed === undefined) {
      problems.push(`packages/${pkg.dir}: wraps.coverage.json has no count of output fields with no description for ${key}. Start node scripts/wraps.ts generate`);
    } else if (undescribedRose(now, before)) {
      problems.push(undescribedProblem(`packages/${pkg.dir}`, key, undescribed, before.undescribed));
    } else console.log(`packages/${pkg.dir}: ${key}, ${share}`);
  }
  const programs = only === undefined ? readPrograms() : [];
  if (only === undefined) {
    problems.push(...programUseProblems(programs, pure.map(({ pkg }) => ({ dir: pkg.dir, namespace: pkg.wrap.namespace }))));
    const runs = programs.length > 0 ? await runPrograms(pure, programs) : [];
    programs.forEach((program, index) => problems.push(...runProblems(program, runs[index]!, command === "check")));
    if (command === "generate" && programs.length > 0) {
      const recorded = programs.map((program, index) => {
        const run = runs[index]!;
        return "error" in run ? program : { ...program, result: run.first };
      });
      writeFileSync(PROGRAMS, `${JSON.stringify({ programs: recorded }, null, 2)}\n`);
    }
    console.log(`${programs.length} programs on ${pure.length} pure wraps`);
  }
  if (command === "generate") {
    const pruned = prunedUnwrapped(unwrapped, homes, only === undefined);
    for (const entry of pruned.removed) console.log(`wraps.unwrapped.json: removed the stale entry ${entry}`);
    if (pruned.removed.length > 0) writeFileSync(UNWRAPPED, `${JSON.stringify(pruned.list, null, 2)}\n`);
    problems.push(...unwrappedProblems(pruned.list, homes, only === undefined, { command: GENERATE_COMMAND }));
    const sorted = Object.fromEntries(Object.entries(ratchet).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    writeFileSync(RATCHET, `${JSON.stringify(sorted, null, 2)}\n`);
    for (const problem of problems) console.error(problem);
    return problems.length === 0 ? 0 : 1;
  }
  problems.push(...unwrappedProblems(unwrapped, homes, only === undefined, { command: GENERATE_COMMAND }));
  for (const problem of problems) console.error(problem);
  if (problems.length === 0) {
    console.log(
      `The ${packages.length} wrap packages are current, no count of procedures fell, no count of output fields with no description rose, and each function with no procedure names an item.`,
    );
  }
  return problems.length === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  process.exitCode = await main(process.argv.slice(2));
}
