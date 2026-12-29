// The archive of a package (.tgz), as npm gives it to a user: its files, and what must not be in them.
//
// npm keeps each version for good, so a wrong file in a first publish stays. The rules here are the
// ones that publint and attw do not have: they read the entries, and not the other files.

import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { gunzipSync } from "node:zlib";
import type { Manifest } from "./workspace.ts";

/** The text of each file, by its path in the package (without the folder `package/` of the archive). */
export type ArchiveFiles = ReadonlyMap<string, string>;

/**
 * This function reads the files of a .tgz. The tar of Git for Windows reads "C:" in a path as a host
 * name, so the scripts read the archive themselves: gzip, then ustar headers of 512 bytes.
 */
export function readArchive(tgz: string): ArchiveFiles {
  const data = gunzipSync(readFileSync(tgz));
  const files = new Map<string, string>();
  for (let at = 0; at + 512 <= data.length; ) {
    const header = data.subarray(at, at + 512);
    if (header.every((byte) => byte === 0)) break;
    const field = (start: number, length: number): string => header.subarray(start, start + length).toString("utf8").replace(/\0.*$/s, "");
    const prefix = field(345, 155);
    const name = prefix ? `${prefix}/${field(0, 100)}` : field(0, 100);
    const size = parseInt(field(124, 12).trim() || "0", 8);
    // Only an entry of the type "file": a folder or a header of attributes is not a file of the package
    if (/^0?$/.test(field(156, 1))) files.set(name.replace(/^package\//, ""), data.subarray(at + 512, at + 512 + size).toString("utf8"));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

/** A file that only a test uses: a test, its folder or its settings. */
const TEST_FILE = /(^|\/)(tests?|__tests__|__snapshots__|fixtures|coverage)\/|\.(test|spec)\.[a-z.]+$|(^|\/)(vitest|stryker)\.config\./;

/** The home folder of a person or of a CI runner in a path, on Linux, macOS and Windows, and an address of a file. */
const LOCAL_PATH = /(?:\/home\/|\/Users\/|\/root\/|[A-Za-z]:\\+Users\\+)[\w.-]+[\\/]|file:\/\/\/(?!\s)/;

/** This function gives the targets of an `exports` field: each path that it names. */
function targetsOf(exports: unknown): string[] {
  if (typeof exports === "string") return [exports];
  if (typeof exports !== "object" || exports === null) return [];
  return Object.values(exports).flatMap(targetsOf);
}

/** This function gives what an archive does not have: the license, the README and each built file that package.json names. */
export function missingFiles(files: ArchiveFiles): string[] {
  const problems: string[] = [];
  const manifest = JSON.parse(files.get("package.json") ?? "{}") as Manifest & { readonly main?: string; readonly types?: string };
  for (const required of ["LICENSE", "README.md"]) if ((files.get(required) ?? "").trim() === "") problems.push(`the archive has no ${required}`);

  // The built files. A package that nobody built packs without an error, and each import of it fails.
  const bins = typeof manifest.bin === "string" ? [manifest.bin] : Object.values(manifest.bin ?? {});
  const targets = new Set([manifest.main, manifest.types, ...targetsOf(manifest.exports), ...bins].filter((path) => path !== undefined).map((path) => posix.normalize(path)));
  if (targets.size === 0) problems.push("package.json names no entry");
  for (const target of targets) if (!target.includes("*") && !files.has(target)) problems.push(`the archive has no ${target}, which package.json names: start pnpm build`);
  return problems;
}

/** This function gives what an archive must not have: a test file, and a local path in a source map. */
export function strayFiles(files: ArchiveFiles): string[] {
  const problems: string[] = [];
  for (const [path, text] of files) {
    if (TEST_FILE.test(path)) problems.push(`the archive has the test file ${path}`);
    if (!path.endsWith(".map")) continue;
    // A source map names its sources with paths from its own folder
    let map: { readonly sources?: readonly string[]; readonly sourceRoot?: string };
    try {
      map = JSON.parse(text) as typeof map;
    } catch {
      problems.push(`the source map ${path} is not JSON`);
      continue;
    }
    const { sources = [], sourceRoot = "" } = map;
    const local = [sourceRoot, ...sources].filter((source) => /^(\/|[A-Za-z]:|file:)/.test(source));
    if (local.length > 0) problems.push(`the source map ${path} has a local path: ${local[0]}`);
    else if (LOCAL_PATH.test(text)) problems.push(`the source map ${path} has a local path: ${LOCAL_PATH.exec(text)?.[0]}`);
  }
  return problems;
}

/** What stops the publish of an archive, and what only gets a warning. */
export interface ArchiveVerdict {
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

/**
 * This function gives the verdict on an archive. A first publish starts clean, so each problem is an error. A
 * package that npm has already had stray files before this check, so they are warnings there.
 */
export function archiveVerdict(files: ArchiveFiles, firstPublish: boolean): ArchiveVerdict {
  const [missing, stray] = [missingFiles(files), strayFiles(files)];
  return firstPublish ? { errors: [...missing, ...stray], warnings: [] } : { errors: missing, warnings: stray };
}
