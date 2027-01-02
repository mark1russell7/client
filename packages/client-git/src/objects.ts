/**
 * `@procedures/git/objects`: the reader of git objects through `git cat-file --batch`. One start of git reads many objects.
 *
 * - The output has a head line for each name, then the bytes of each object that git finds and one line end.
 *   A name that git does not find has only its head line.
 * - `parseObjects` reads a whole output, and `catFileReader` reads the output in chunks. They have no I/O.
 * - `readObjects` is the async form. `readObjectsSync` is for a caller that must be synchronous. They give null for a failure.
 * - `readObjectsOrThrow` and `readObjectsOrThrowSync` throw the error of git, so the caller learns the reason.
 *
 * This entry point registers no procedures.
 */

import { StringDecoder } from "node:string_decoder";
import { GitError, gitFailure, gitTry, type GitRunOptions } from "./procedures/git/run.js";
import { runGitSync, type GitSyncRunner } from "./sync.js";

export { runGitSync, type GitSyncResult, type GitSyncRunner } from "./sync.js";

const LINE_END = 10;

/** The arguments of git for a read of many objects */
const BATCH_ARGS: readonly string[] = ["cat-file", "--batch"];

/** The arguments for names that hold a line end. Git reads them from 2.38. */
const BATCH_ARGS_NUL: readonly string[] = [...BATCH_ARGS, "-z"];

/**
 * One object of git: its type, its id and its bytes. A missing object has the type `missing`, and a short hash of more than one
 * object has the type `ambiguous`. The two have null for the id and the bytes.
 */
export interface GitObject {
  readonly type: string;
  readonly oid: string | null;
  readonly body: Buffer | null;
}

/** This function gives the names of a read without repeats. A name with a line end is two names for git, so it goes. */
export const objectNames = (names: readonly string[]): string[] => [...new Set(names)].filter((name) => !/[\r\n]/.test(name));

/** The answers of git for a name that gives no object. */
const NO_OBJECT = ["missing", "ambiguous"] as const;

/** This function tells if a text is at a place of the bytes. A name can hold a line end, so the text can have more than one line. */
const startsAt = (bytes: Buffer, at: number, text: string): boolean => bytes.subarray(at, at + Buffer.byteLength(text)).equals(Buffer.from(text));

/**
 * This function reads the whole output of `git cat-file --batch` for a list of names, in the order of the names. It gives
 * null when the output is not complete.
 */
export function parseObjects(bytes: Buffer, names: readonly string[]): Map<string, GitObject> | null {
  const found = new Map<string, GitObject>();
  let at = 0;
  for (const name of names) {
    // One record for each name: `<name> missing`, `<name> ambiguous`, or `<id> <type> <size>`, the bytes and a line end
    const state = NO_OBJECT.find((word) => startsAt(bytes, at, `${name} ${word}\n`));
    if (state !== undefined) {
      found.set(name, { type: state, oid: null, body: null });
      at += Buffer.byteLength(name) + state.length + 2;
      continue;
    }
    const end = bytes.indexOf(LINE_END, at);
    if (end < 0) return null;
    const head = bytes.subarray(at, end).toString("utf8");
    at = end + 1;
    const [oid = "", type = "", size = ""] = head.split(" ");
    const length = size === "" ? Number.NaN : Number(size);
    if (!Number.isInteger(length) || length < 0 || at + length >= bytes.length) return null;
    found.set(name, { type, oid, body: bytes.subarray(at, at + length) });
    at += length + 1;
  }
  return found;
}

/**
 * This function reads some objects with one start of git, and blocks until git ends. A name is for example `HEAD:<path>` or
 * the id of a blob. It gives null when git fails or when its output is not complete.
 */
export function readObjectsSync(root: string, names: readonly string[], run: GitSyncRunner = runGitSync): Map<string, GitObject> | null {
  const objects = readBatchSync(root, objectNames(names), run);
  return objects instanceof Error ? null : objects;
}

/**
 * This function does the same as `readObjectsSync`, and it throws the `GitError` with the text of git for a failure. It reads each
 * name, also a name with a line end. Git 2.38 or later reads such a name.
 */
export function readObjectsOrThrowSync(root: string, names: readonly string[], run: GitSyncRunner = runGitSync): Map<string, GitObject> {
  const objects = readBatchSync(root, [...new Set(names)], run);
  if (objects instanceof Error) throw objects;
  return objects;
}

/** The arguments and the input of one read. */
function batchOf(names: readonly string[]): { args: readonly string[]; input: string } {
  return names.some((name) => name.includes("\n")) ? { args: BATCH_ARGS_NUL, input: `${names.join("\0")}\0` } : { args: BATCH_ARGS, input: `${names.join("\n")}\n` };
}

/** This function gives the objects of a whole output, or the error that tells that it is not complete. */
const parsedOrError = (args: readonly string[], bytes: Buffer, names: readonly string[]): Map<string, GitObject> | GitError =>
  parseObjects(bytes, names) ?? new GitError(args, 0, "", "the output of git is not complete");

function readBatchSync(root: string, names: readonly string[], run: GitSyncRunner): Map<string, GitObject> | GitError {
  if (names.length === 0) return new Map();
  const { args, input } = batchOf(names);
  const result = run(root, args, input);
  return result.exitCode === 0 ? parsedOrError(args, result.stdout, names) : new GitError(args, result.exitCode ?? 1, "", result.stderr);
}

/** This function does the same as `readObjectsSync`, and it does not block. The rules of a root and of a capability apply. */
export async function readObjects(names: readonly string[], options: Omit<GitRunOptions, "input" | "encoding"> = {}): Promise<Map<string, GitObject> | null> {
  const objects = await readBatch(objectNames(names), options);
  return objects instanceof Error ? null : objects;
}

/** This function does the same as `readObjectsOrThrowSync`, and it does not block. A cancel gives an `AbortError`. */
export async function readObjectsOrThrow(names: readonly string[], options: Omit<GitRunOptions, "input" | "encoding"> = {}): Promise<Map<string, GitObject>> {
  const objects = await readBatch([...new Set(names)], options);
  if (objects instanceof Error) throw objects;
  return objects;
}

async function readBatch(names: readonly string[], options: Omit<GitRunOptions, "input" | "encoding">): Promise<Map<string, GitObject> | Error> {
  if (names.length === 0) return new Map();
  const { args, input } = batchOf(names);
  // One character of latin1 is one byte, so the bytes of the objects stay as they are
  const result = await gitTry([...args], { ...options, input, encoding: "latin1" });
  return result.success ? parsedOrError(args, Buffer.from(result.stdout, "latin1"), names) : gitFailure(args, result, options.timeout);
}

/** The reader of the chunks of one `git cat-file --batch` */
export interface CatFileReader {
  /** This method takes one chunk, and gives the text of each object that ends in it. A name that git does not find gives null. */
  push(chunk: Buffer): (string | null)[];
  /** This method tells if the output can end here: no head line and no object is open. */
  atEnd(): boolean;
}

/**
 * This function makes a reader of the chunks of `git cat-file --batch`. The reader takes a chunk of any size, and it holds
 * the text of one object only. Thus the output has no buffer limit. A chunk can end inside a head line, inside an object or
 * inside a character.
 */
export function catFileReader(): CatFileReader {
  let decoder = new StringDecoder("utf8");
  let text = "";
  // The count of the bytes of the open object that are to come, with the line end after it. Null in a head line.
  let left: number | null = null;
  const take = (): string => {
    const out = text + decoder.end();
    decoder = new StringDecoder("utf8");
    text = "";
    return out;
  };
  return {
    push(chunk) {
      const out: (string | null)[] = [];
      let at = 0;
      while (at < chunk.length) {
        if (left === null) {
          const end = chunk.indexOf(LINE_END, at);
          text += decoder.write(chunk.subarray(at, end < 0 ? chunk.length : end));
          if (end < 0) break;
          at = end + 1;
          const head = take().split(" ");
          const size = Number(head[2]);
          if (head.length !== 3 || !Number.isInteger(size) || size < 0) out.push(null);
          else left = size + 1;
          continue;
        }
        const part = chunk.subarray(at, at + left);
        at += part.length;
        left -= part.length;
        // The last byte of the count is the line end after the object. It is not a part of the text.
        text += decoder.write(left === 0 ? part.subarray(0, -1) : part);
        if (left > 0) continue;
        left = null;
        out.push(take());
      }
      return out;
    },
    atEnd: () => left === null && text === "",
  };
}
