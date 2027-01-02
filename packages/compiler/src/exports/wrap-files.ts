/**
 * The wraps gate of one package, with its files: `wrap.json`, the manifest file and the list
 * `wraps.unwrapped.json` in the folder of the package. The reads and the writes go through the system
 * of TypeScript, as the generator does, so the package needs no types of Node.js.
 */

import { findUp, toPosix } from "@mark1russell7/files";
import { withEndSlash } from "@mark1russell7/files/url-path";
import ts from "typescript-api";
import { generateExportsManifest } from "./generate.js";
import type { ExportsManifest } from "./types.js";
import {
  coverageKey,
  coverageOf,
  manifestSource,
  parseJsonRecord,
  prunedUnwrapped,
  typesFileOf,
  unwrappedIn,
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
  /** The list file. The messages name it with this path. The default is `wraps.unwrapped.json` in the folder of the package. */
  readonly list?: string;
  /** The command that writes the files again, in the messages and in the header of the manifest. */
  readonly command?: string;
}

/** The part of an `AbortSignal` that the gate reads. */
export interface WrapSignal {
  readonly aborted: boolean;
  readonly reason?: unknown;
}

/** The options of `checkWrapInTurns()` and `writeWrapInTurns()`. */
export interface WrapTurnsOptions extends WrapFilesOptions {
  /** The signal that stops the run between two entries of the wrap. */
  readonly signal?: WrapSignal | undefined;
}

/** The state of one entry of a wrap: the manifest that the generator gives, and its file. */
export interface WrapEntryState {
  /** The key of the home and the entry, from `coverageKey()`. */
  readonly key: string;
  /** The manifest that the generator gives. */
  readonly manifest: ExportsManifest;
  /** The counts of the functions with a procedure and of all the functions. */
  readonly coverage: Coverage;
  /** The path of the manifest file. */
  readonly file: string;
  /** The text that the file needs. */
  readonly source: string;
  /** The problem of a file that does not have this text. CRLF and LF are the same line end. */
  readonly problem: string | undefined;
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

/** The path of a file in a folder. The home reads `/` as the only separator, because a `\` is a part of a name on Linux. */
function fileIn(folder: string, file: string): string {
  return withEndSlash(folder) + file;
}

function readJson(file: string): Record<string, unknown> {
  const text = ts.sys.readFile(file);
  if (text === undefined) throw new Error(`The file ${file} is not readable`);
  return parseJsonRecord(text, file);
}

/** This function reads the files `wrap.json` and `package.json` of the package in a folder. */
export function readWrapPackage(dir: string): WrapPackage {
  const wrap = readJson(fileIn(dir, "wrap.json")) as unknown as WrapFile;
  if (typeof wrap.home !== "string" || !Array.isArray(wrap.namespace) || typeof wrap.manifest !== "string") {
    throw new Error(`${fileIn(dir, "wrap.json")} needs the fields home, namespace and manifest`);
  }
  return { dir, wrap, packageJson: readJson(fileIn(dir, "package.json")) };
}

/** True when the package wraps its own source: its home is its own name. */
export function wrapsItself(pkg: WrapPackage): boolean {
  return pkg.packageJson["name"] === pkg.wrap.home;
}

/**
 * The folder of the home of a wrap: the package itself, or the home in a `node_modules` folder. The search starts in the
 * folder of the package and goes up, as the search of Node.js does. Thus it finds a home that a workspace
 * installs at its root. For a home that is not there, the result is its place in the package.
 */
export function homeDirOf(pkg: WrapPackage): string {
  if (wrapsItself(pkg)) return pkg.dir;
  const home = `node_modules/${pkg.wrap.home}`;
  const manifest = "/package.json";
  const found = findUp(home + manifest, pkg.dir);
  return found === null ? fileIn(pkg.dir, home) : toPosix(found).slice(0, -manifest.length);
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
  const homeJson = self ? pkg.packageJson : readJson(fileIn(homeDir, "package.json"));
  const entry = pkg.wrap.entry ?? ".";
  const types = typesFileOf(homeJson, entry);
  if (types === undefined) throw new Error(`${pkg.dir}: ${pkg.wrap.home} has no file of types for the entry ${entry}`);
  const version = homeJson["version"];
  return generateExportsManifest({
    declarations: fileIn(homeDir, types.replace(/^\.\//, "")),
    package: pkg.wrap.home,
    ...(!self && typeof version === "string" ? { version } : {}),
    entry,
    namespace: pkg.wrap.namespace,
    ...(pkg.wrap.overlay !== undefined ? { overlay: pkg.wrap.overlay } : {}),
  });
}

/** The list of a wrap: its path, its name in the messages and its content. A list of `options.list` has its path as its name. */
function listOf(pkg: WrapPackage, options: WrapFilesOptions): { file: string; name: string; list: UnwrappedList } {
  const file = options.list ?? fileIn(pkg.dir, UNWRAPPED_FILE);
  return { file, name: options.list ?? UNWRAPPED_FILE, list: unwrappedIn(ts.sys.readFile(file), file) };
}

/**
 * This function gives the state of one entry of a wrap. It writes nothing. As `wrapManifest()`, it reads only the first
 * entry of the wrap.
 *
 * @throws Error when the home has no file of types for the entry
 */
export function wrapEntryState(pkg: WrapPackage, options: Pick<WrapFilesOptions, "label" | "command"> = {}): WrapEntryState {
  const command = options.command ?? WRAPS_GENERATE_COMMAND;
  const manifest = wrapManifest(pkg);
  const key = coverageKey(pkg.wrap);
  const file = fileIn(pkg.dir, pkg.wrap.manifest);
  const source = manifestSource(manifest, command);
  const current = ts.sys.readFile(file)?.replace(/\r\n/g, "\n") === source;
  return {
    key,
    manifest,
    coverage: coverageOf(manifest),
    file,
    source,
    problem: current ? undefined : `${options.label ?? pkg.dir}: ${pkg.wrap.manifest} is not the manifest of ${key} now. Start ${command}`,
  };
}

/** This function writes the manifest file of an entry, and the folder of the file when it does not exist. */
export function writeWrapEntry({ file, source }: WrapEntryState): void {
  const folder = ts.sys.resolvePath(`${file}/..`);
  if (!ts.sys.directoryExists(folder)) makeFolder(folder);
  ts.sys.writeFile(file, source);
}

/** This function makes a folder and each folder above it that does not exist. */
function makeFolder(folder: string): void {
  const parent = ts.sys.resolvePath(`${folder}/..`);
  if (!ts.sys.directoryExists(parent)) makeFolder(parent);
  ts.sys.createDirectory(folder);
}

/** This function gives the event loop a turn, and then it stops a run whose signal aborted. */
async function turn(signal: WrapSignal | undefined): Promise<void> {
  await new Promise<void>((resolve) => {
    if (ts.sys.setTimeout === undefined) resolve();
    else ts.sys.setTimeout(resolve, 0);
  });
  if (signal?.aborted === true) throw signal.reason;
}

/** The states of the entries of a wrap, with a turn of the event loop before each entry and after the last one. */
async function statesInTurns(pkg: WrapPackage, options: WrapTurnsOptions): Promise<WrapEntryState[]> {
  const states: WrapEntryState[] = [];
  for (const each of entryPackagesOf(pkg)) {
    await turn(options.signal);
    states.push(wrapEntryState(each, options));
  }
  await turn(options.signal);
  return states;
}

function homesOf(states: readonly WrapEntryState[], label: string): HomeExempt[] {
  return states.map(({ key, manifest }) => ({ dir: label, key, exempt: manifest.exempt }));
}

/** The problems of the manifest files and of the list of a wrap, from the states of its entries. */
function problemsOf(pkg: WrapPackage, states: readonly WrapEntryState[], options: WrapFilesOptions): string[] {
  const { name, list } = listOf(pkg, options);
  const command = options.command ?? WRAPS_GENERATE_COMMAND;
  return [
    ...states.flatMap(({ problem }) => (problem === undefined ? [] : [problem])),
    ...unwrappedProblems(list, homesOf(states, options.label ?? pkg.dir), true, { file: name, command }),
  ];
}

/** This function writes the manifest files and the list of a wrap, from the states of all its entries. */
function writeStates(pkg: WrapPackage, states: readonly WrapEntryState[], options: WrapFilesOptions): WrapWrite {
  const { file, name, list } = listOf(pkg, options);
  const homes = homesOf(states, options.label ?? pkg.dir);
  const pruned = prunedUnwrapped(list, homes, true);
  for (const state of states) writeWrapEntry(state);
  if (pruned.removed.length > 0) ts.sys.writeFile(file, `${JSON.stringify(pruned.list, null, 2)}\n`);
  const sum = (count: (coverage: Coverage) => number): number => states.reduce((total, { coverage }) => total + count(coverage), 0);
  return {
    problems: unwrappedProblems(pruned.list, homes, true, { file: name, command: options.command ?? WRAPS_GENERATE_COMMAND }),
    removed: pruned.removed,
    coverage: { procedures: sum(({ procedures }) => procedures), functions: sum(({ functions }) => functions) },
  };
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
  return problemsOf(pkg, entryPackagesOf(pkg).map((each) => wrapEntryState(each, options)), options);
}

/**
 * This function gives the problems of `checkWrap()`, with a turn of the event loop between two entries. The
 * generator blocks the loop while it reads the types of one entry.
 */
export async function checkWrapInTurns(dir: string, options: WrapTurnsOptions = {}): Promise<string[]> {
  const pkg = readWrapPackage(dir);
  return problemsOf(pkg, await statesInTurns(pkg, options), options);
}

/**
 * This function writes the manifest file of each entry of the wrap in a folder, and it removes the stale
 * entries of its list. It adds no list entry: the problems name each function with no procedure and no entry.
 * The first write comes after the read of each entry and of the list. Thus an error of one entry changes no file.
 */
export function writeWrap(dir: string, options: WrapFilesOptions = {}): WrapWrite {
  const pkg = readWrapPackage(dir);
  return writeStates(pkg, entryPackagesOf(pkg).map((each) => wrapEntryState(each, options)), options);
}

/**
 * This function writes the files as `writeWrap()` does, with a turn of the event loop between the reads of two
 * entries. A signal that aborts stops the run before its first write.
 */
export async function writeWrapInTurns(dir: string, options: WrapTurnsOptions = {}): Promise<WrapWrite> {
  const pkg = readWrapPackage(dir);
  return writeStates(pkg, await statesInTurns(pkg, options), options);
}
