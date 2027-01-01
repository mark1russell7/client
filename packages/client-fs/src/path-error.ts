/**
 * The path in the error of a file operation. An error of an open file has no path, and an error of an atomic
 * write names the temporary file. The caller knows only the path that it gave.
 */

import { getSystemErrorMap } from "node:util";

/** This function tells if the error is the error of a path with no entry. */
export function isNoEntry(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
}

/**
 * This function gives an error of the system with `path` as its path, in the form of Node.js. The code, the
 * number and the system call stay, and the first error is the `cause`. It gives each other error unchanged.
 */
export function withCallPath(error: unknown, path: string): unknown {
  const { code, errno, syscall, path: named } = (error ?? {}) as NodeJS.ErrnoException;
  if (code === undefined || errno === undefined || named === path) return error;
  const reason = getSystemErrorMap().get(errno)?.[1] ?? "the operation failed";
  const message = `${code}: ${reason}, ${syscall ?? "open"} '${path}'`;
  return Object.assign(new Error(message, { cause: error }), { code, errno, syscall, path });
}
