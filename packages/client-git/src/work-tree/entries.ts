/** One file of a work tree as data: its bytes, or the target of a symbolic link. No function here follows a link. */

import { chmodSync, lstatSync, mkdirSync, readFileSync, readlinkSync, rmSync, symlinkSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { writeFileAtomicSync } from "@procedures/fs/files";

/** A file with its bytes, or a symbolic link with its target as the bytes, as a blob of git has them. */
export interface WorkEntry {
  readonly kind: "file" | "link";
  readonly bytes: Buffer;
  /** True and false set the execute bits of the file. Undefined keeps the mode of the file on the disk. */
  readonly executable?: boolean | undefined;
}

/** The execute bits, and the read bits of a mode */
const EXECUTE = 0o111;
const READ = 0o444;

const isGone = (error: unknown): boolean => ["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "");

/** This function reads the kind of a path, with no step through a link at its end. Undefined is no file. */
function statOf(file: string): ReturnType<typeof lstatSync> | undefined {
  try {
    return lstatSync(file);
  } catch (error) {
    if (isGone(error)) return undefined;
    throw error;
  }
}

/**
 * This function reads one path of a work tree. Null is no file. Undefined is a path that is no file of this tree: a folder, a path
 * out of the root, or a path behind a linked folder or behind a file. A write there changes a file of a different place.
 */
export function readEntry(root: string, path: string): WorkEntry | null | undefined {
  const parts = path.split("/");
  if (parts.includes("..")) return undefined;
  for (let i = 1; i < parts.length; i++) {
    const folder = statOf(resolve(root, ...parts.slice(0, i)));
    if (folder === undefined) return null;
    if (!folder.isDirectory()) return undefined;
  }
  const file = resolve(root, path);
  const stat = statOf(file);
  if (stat === undefined) return null;
  if (stat.isSymbolicLink()) return { kind: "link", bytes: readlinkSync(file, { encoding: "buffer" }) };
  return stat.isFile() ? { kind: "file", bytes: readFileSync(file), executable: (Number(stat.mode) & EXECUTE) !== 0 } : undefined;
}

/** This function tells if two entries have the same kind and the same bytes. */
export const sameEntry = (a: WorkEntry | null, b: WorkEntry | null): boolean => (a === null || b === null ? a === b : a.kind === b.kind && a.bytes.equals(b.bytes));

/** This function gives a path an entry, or removes the file for null. It replaces a link, and does not write through it. */
export function putEntry(file: string, entry: WorkEntry | null): void {
  if (entry === null) {
    rmSync(file, { force: true });
    return;
  }
  mkdirSync(dirname(file), { recursive: true });
  if (statOf(file)?.isSymbolicLink() || entry.kind === "link") rmSync(file, { force: true });
  if (entry.kind === "link") {
    try {
      symlinkSync(entry.bytes, file);
      return;
    } catch (error) {
      // Windows without the right to make a link: git writes a plain file with the target too
      if (process.platform !== "win32" || (error as NodeJS.ErrnoException).code !== "EPERM") throw error;
    }
  }
  writeFileAtomicSync(file, entry.bytes);
  if (entry.executable === undefined || process.platform === "win32") return;
  const mode = Number(lstatSync(file).mode);
  const next = entry.executable ? mode | ((mode & READ) >> 2) : mode & ~EXECUTE;
  if (next !== mode) chmodSync(file, next & 0o7777);
}
