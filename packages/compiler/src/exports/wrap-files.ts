/**
 * The wraps gate of one package, with its files: `wrap.json`, the manifest file and the list
 * `wraps.unwrapped.json` in the folder of the package. The reads and the writes go through the system
 * of TypeScript, as the generator does, so the package needs no types of Node.js.
 */

import ts from "typescript-api";
import { generateExportsManifest } from "./generate.js";
import type { ExportsManifest } from "./types.js";
import {
  coverageKey,
  coverageOf,
  manifestSource,
  parseUnwrapped,
  prunedUnwrapped,
  typesFileOf,
  unwrappedProblems,
  UNWRAPPED_FILE,
  wrapEntriesOf,
  WRAPS_GENERATE_COMMAND,
  type Coverage,
  type HomeExempt,
  type UnwrappedList,
  type WrapFile,
} from "./wraps.js";

/** A wrap package: its folder, its `wrap.json` and its `package.json`. */
export interface WrapPackage {
  /** The folder of the package. */
  readonly dir: string;
  readonly wrap: WrapFile;
  readonly packageJson: Readonly<Record<string, unknown>>;
}

/** The options of `checkWrap()` and `writeWrap()`. */
export interface WrapFilesOptions {
  /** The folder of the package in the messages. The default is the folder. */
  readonly label?: string;
  /** The list file. The default is `wraps.unwrapped.json` in the folder of the package. */
  readonly list?: string;
  /** The command that writes the files again, in the messages and in the header of the manifest. */
  readonly command?: string;
}

/** The result of `writeWrap()`. */
export interface WrapWrite {
  /** The problems that stay after the write: the functions with no procedure and no list entry. */
  readonly problems: readonly string[];
  /** The stale list entries that the write removed. */
  readonly removed: readonly string[];
  /** The counts of the functions with a procedure and of all the functions, over each entry of the wrap. */
  readonly coverage: Coverage;
}

/** The folder with no end slash. A loop, not a regular expression: a trimmed `+$` pattern is slow on a long run of slashes. */
function joinPath(folder: string, file: string): string {
  let end = folder.length;
  while (end > 0 && (folder[end - 1] === "/" || folder[end - 1] === "\\")) end -= 1;
  return `${folder.slice(0, end)}/${file}`;
}

function baseName(file: string): string {
  return file.slice(Math.max(file.lastIndexOf("/"), file.lastIndexOf("\\")) + 1);
}

function readJson(file: string): Record<string, unknown> {
  const text = ts.sys.readFile(file);
  if (text === undefined) throw new Error(`The file ${file} is not readable`);
  return JSON.parse(text) as Record<string, unknown>;
}

/** This function reads the files `wrap.json` and `package.json` of the package in a folder. */
export function readWrapPackage(dir: string): WrapPackage {
  const wrap = readJson(joinPath(dir, "wrap.json")) as unknown as WrapFile;
  if (typeof wrap.home !== "string" || !Array.isArray(wrap.namespace) || typeof wrap.manifest !== "string") {
    throw new Error(`${joinPath(dir, "wrap.json")} needs the fields home, namespace and manifest`);
  }
  return { dir, wrap, packageJson: readJson(joinPath(dir, "package.json")) };
}

/** True when the package wraps its own source: its home is its own name. */
export function wrapsItself(pkg: WrapPackage): boolean {
  return pkg.packageJson["name"] === pkg.wrap.home;
}

/** The folder of the home of a wrap: the package itself, or the home in its `node_modules`. */
export function homeDirOf(pkg: WrapPackage): string {
  return wrapsItself(pkg) ? pkg.dir : joinPath(pkg.dir, ["node_modules", ...pkg.wrap.home.split("/")].join("/"));
}

/** The wraps of a package, one for each entry of its `wrap.json`. They come from `wrapEntriesOf()`. */
function entryPackagesOf(pkg: WrapPackage): WrapPackage[] {
  return wrapEntriesOf(pkg.wrap).map((wrap) => ({ ...pkg, wrap }));
}

/**
 * This function gives the current manifest of a wrap, from the types of its home. The manifest of a
 * package that wraps itself has no version, so a new version of the package changes no manifest. It
 * reads only the first entry of the wrap. For the others, give it each wrap of `wrapEntriesOf()`.
 *
 * @throws Error when the home has no file of types for the entry
 */
export function wrapManifest(pkg: WrapPackage): ExportsManifest {
  const self = wrapsItself(pkg);
  const homeDir = homeDirOf(pkg);
  const homeJson = self ? pkg.packageJson : readJson(joinPath(homeDir, "package.json"));
  const entry = pkg.wrap.entry ?? ".";
  const types = typesFileOf(homeJson, entry);
  if (types === undefined) throw new Error(`${pkg.dir}: ${pkg.wrap.home} has no file of types for the entry ${entry}`);
  const version = homeJson["version"];
  return generateExportsManifest({
    declarations: joinPath(homeDir, types.replace(/^\.\//, "")),
    package: pkg.wrap.home,
    ...(!self && typeof version === "string" ? { version } : {}),
    entry,
    namespace: pkg.wrap.namespace,
    ...(pkg.wrap.overlay !== undefined ? { overlay: pkg.wrap.overlay } : {}),
  });
}

function listOf(pkg: WrapPackage, options: WrapFilesOptions): { file: string; list: UnwrappedList } {
  const file = options.list ?? joinPath(pkg.dir, UNWRAPPED_FILE);
  return { file, list: parseUnwrapped(ts.sys.readFile(file)) };
}

function homeOf(pkg: WrapPackage, manifest: ExportsManifest, label: string): HomeExempt {
  return { dir: label, key: coverageKey(pkg.wrap), exempt: manifest.exempt };
}

/**
 * The problems of the wrap in a folder:
 *
 * - The manifest file of an entry is not the current manifest from the generator.
 * - A function with no procedure has no entry in its list, or an entry has no item or no reason.
 * - An entry is stale, or names another home.
 *
 * An empty result is a pass. A package that has no list file has an empty list.
 */
export function checkWrap(dir: string, options: WrapFilesOptions = {}): string[] {
  const pkg = readWrapPackage(dir);
  const label = options.label ?? dir;
  const command = options.command ?? WRAPS_GENERATE_COMMAND;
  const problems: string[] = [];
  const homes: HomeExempt[] = [];
  for (const each of entryPackagesOf(pkg)) {
    const manifest = wrapManifest(each);
    const current = ts.sys.readFile(joinPath(dir, each.wrap.manifest))?.replace(/\r\n/g, "\n");
    if (current !== manifestSource(manifest, command)) {
      problems.push(`${label}: ${each.wrap.manifest} is not the manifest of ${coverageKey(each.wrap)} now. Start ${command}`);
    }
    homes.push(homeOf(each, manifest, label));
  }
  const { file, list } = listOf(pkg, options);
  problems.push(...unwrappedProblems(list, homes, true, { file: baseName(file), command }));
  return problems;
}

/**
 * This function writes the manifest file of each entry of the wrap in a folder, and it removes the stale
 * entries of its list. It adds no list entry: the problems name each function with no procedure and no entry.
 */
export function writeWrap(dir: string, options: WrapFilesOptions = {}): WrapWrite {
  const pkg = readWrapPackage(dir);
  const label = options.label ?? dir;
  const command = options.command ?? WRAPS_GENERATE_COMMAND;
  const homes: HomeExempt[] = [];
  const coverage = { procedures: 0, functions: 0 };
  for (const each of entryPackagesOf(pkg)) {
    const manifest = wrapManifest(each);
    ts.sys.writeFile(joinPath(dir, each.wrap.manifest), manifestSource(manifest, command));
    homes.push(homeOf(each, manifest, label));
    const now = coverageOf(manifest);
    coverage.procedures += now.procedures;
    coverage.functions += now.functions;
  }
  const { file, list } = listOf(pkg, options);
  const pruned = prunedUnwrapped(list, homes, true);
  if (pruned.removed.length > 0) ts.sys.writeFile(file, `${JSON.stringify(pruned.list, null, 2)}\n`);
  return {
    problems: unwrappedProblems(pruned.list, homes, true, { file: baseName(file), command }),
    removed: pruned.removed,
    coverage,
  };
}
