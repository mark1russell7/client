/**
 * The files of a bundle package. One function finds the folder of the package in the
 * `node_modules` folders, from a folder upward. One function gives the file of an entry of its
 * `exports` map. Each loader of a bundle uses them, so the loaders have one rule.
 *
 * Node.js gives no function for it: `import.meta.resolve()` starts from its own file, and
 * `require.resolve()` does not read the `import` condition.
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/** The conditions of an `import` in Node.js. */
const CONDITIONS: ReadonlySet<string> = new Set(["node-addons", "node", "import", "module-sync", "default"]);

/** A package that was found has none of the entries, or the package was not found. */
export class BundleFileError extends Error {
  override readonly name = "BundleFileError";
  /** True when the package is there and its entry is not. */
  readonly found: boolean;

  constructor(message: string, found: boolean, options?: ErrorOptions) {
    super(message, options);
    this.found = found;
  }
}

/** The code of an error, or undefined. */
const codeOf = (error: unknown): unknown => (error as { code?: unknown } | null | undefined)?.code;

/** True for the error of an import of an entry that the `exports` map of a package does not have. */
export function isNotExported(error: unknown): boolean {
  return codeOf(error) === "ERR_PACKAGE_PATH_NOT_EXPORTED";
}

/** True for the error of an import that did not find a package, a file or an entry. */
export function isNotFound(error: unknown): boolean {
  return isNotExported(error) || codeOf(error) === "ERR_MODULE_NOT_FOUND" || codeOf(error) === "MODULE_NOT_FOUND";
}

/** The target of one value of an `exports` map: a text, a list, or conditions at each depth. */
function targetOf(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const target = targetOf(item);
      if (target !== undefined) return target;
    }
    return undefined;
  }
  if (value === null || typeof value !== "object") return undefined;
  // The first condition of the map that applies and gives a file counts, as in Node.js
  for (const [condition, inner] of Object.entries(value)) {
    const target = CONDITIONS.has(condition) ? targetOf(inner) : undefined;
    if (target !== undefined) return target;
  }
  return undefined;
}

/**
 * This function gives the target of an entry (`./module`) in an `exports` map. An entry with its own
 * key wins over a pattern (`./*`), and the longest pattern wins over a shorter one.
 */
export function exportTarget(exports: unknown, entry: string): string | undefined {
  if (exports === null || typeof exports !== "object" || Array.isArray(exports)) return undefined;
  const map = exports as Readonly<Record<string, unknown>>;
  if (Object.hasOwn(map, entry)) return targetOf(map[entry]);
  const patterns = Object.keys(map).filter((key) => key.includes("*")).sort((a, b) => b.indexOf("*") - a.indexOf("*"));
  for (const key of patterns) {
    const [start = "", end = ""] = key.split("*");
    if (entry.length <= start.length + end.length || !entry.startsWith(start) || !entry.endsWith(end)) continue;
    return targetOf(map[key])?.replaceAll("*", entry.slice(start.length, entry.length - end.length));
  }
  return undefined;
}

/** What the search reads of a `package.json`. */
interface Manifest {
  readonly name?: unknown;
  readonly exports?: unknown;
}

const manifestOf = (folder: string): Manifest => JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as Manifest;

/** The folder of the package that holds `from`, when it has the name of the bundle and an `exports` map, as in Node.js. */
function ownFolder(bundle: string, from: string): string | undefined {
  for (let dir = resolve(from); ; dir = dirname(dir)) {
    if (existsSync(join(dir, "package.json"))) {
      const { name, exports } = manifestOf(dir);
      return name === bundle && exports !== undefined && exports !== null ? dir : undefined;
    }
    if (dirname(dir) === dir) return undefined;
  }
}

/** The folder of a package: the package of `from` itself, else one in the `node_modules` folders upward. */
function packageFolder(bundle: string, from: string): string | undefined {
  const own = ownFolder(bundle, from);
  if (own !== undefined) return own;
  for (let dir = resolve(from); ; dir = dirname(dir)) {
    const folder = join(dir, "node_modules", ...bundle.split("/"));
    if (existsSync(join(folder, "package.json"))) return folder;
    if (dirname(dir) === dir) return undefined;
  }
}

/**
 * This function gives the file URL of the first of some entries that a bundle has. A package
 * without the entries in its `exports` map can have a file of `files` in place of them. An error
 * names the bundle and each entry.
 */
export function bundleFile(bundle: string, entries: readonly string[], from: string, files: readonly string[] = []): string {
  const folder = packageFolder(bundle, from);
  if (folder === undefined) throw new BundleFileError(`Cannot find ${bundle} from ${from}`, false);
  const { exports } = manifestOf(folder);
  for (const entry of entries) {
    const target = exportTarget(exports, entry);
    if (target !== undefined) return pathToFileURL(join(folder, target)).href;
  }
  const file = files.map((name) => join(folder, name)).find((path) => existsSync(path));
  if (file !== undefined) return pathToFileURL(file).href;
  throw new BundleFileError(`${bundle} in ${folder} has no export ${entries.map((entry) => `"${entry}"`).join(" or ")} for an import`, true);
}
