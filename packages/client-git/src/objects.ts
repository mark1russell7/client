/**
 * `@procedures/git/objects`: the reader of git objects through `git cat-file --batch`. One start of git reads many objects.
 *
 * - The output has a head line for each name, then the bytes of each object that git finds and one line end.
 *   A name that git does not find has only its head line.
 * - `parseObjects` reads a whole output, and `catFileReader` reads the output in chunks. They have no I/O.
 * - `readObjects` is the async form. `readObjectsSync` is for a caller that must be synchronous.
 *
 * This entry point registers no procedures.
 */

import { StringDecoder } from "node:string_decoder";
import { gitTry, type GitRunOptions } from "./procedures/git/run.js";
import { runGitSync, type GitSyncRunner } from "./sync.js";

export { runGitSync, type GitSyncResult, type GitSyncRunner } from "./sync.js";

const LINE_END = 10;

/** The arguments of git for a read of many objects */
const BATCH_ARGS: readonly string[] = ["cat-file", "--batch"];

/** One object of git: its type, its id and its bytes. A missing object has the type `missing`, and null for the id and the bytes. */
export interface GitObject {
  readonly type: string;
  readonly oid: string | null;
  readonly body: Buffer | null;
}

/** This function gives the names of a read without repeats. A name with a line end is two names for git, so it goes. */
export const objectNames = (names: readonly string[]): string[] => [...new Set(names)].filter((name) => !/[\r\n]/.test(name));

/**
 * This function reads the whole output of `git cat-file --batch` for a list of names, in the order of the names. It gives
 * null when the output is not complete.
 */
export function parseObjects(bytes: Buffer, names: readonly string[]): Map<string, GitObject> | null {
  const found = new Map<string, GitObject>();
  let at = 0;
  for (const name of names) {
    // One record for each input line: `<name> missing`, or `<id> <type> <size>`, the bytes and a line end
    const end = bytes.indexOf(LINE_END, at);
    if (end < 0) return null;
    const head = bytes.subarray(at, end).toString("utf8");
    at = end + 1;
    if (head === `${name} missing`) {
      found.set(name, { type: "missing", oid: null, body: null });
      continue;
    }
    // path-check: the head line of an object has two spaces, and it holds no path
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
  const wanted = objectNames(names);
  if (wanted.length === 0) return new Map();
  const result = run(root, BATCH_ARGS, `${wanted.join("\n")}\n`);
  return result.exitCode === 0 ? parseObjects(result.stdout, wanted) : null;
}

/** This function does the same as `readObjectsSync`, and it does not block. The rules of a root and of a capability apply. */
export async function readObjects(names: readonly string[], options: Omit<GitRunOptions, "input" | "encoding"> = {}): Promise<Map<string, GitObject> | null> {
  const wanted = objectNames(names);
  if (wanted.length === 0) return new Map();
  // One character of latin1 is one byte, so the bytes of the objects stay as they are
  const result = await gitTry([...BATCH_ARGS], { ...options, input: `${wanted.join("\n")}\n`, encoding: "latin1" });
  return result.success ? parseObjects(Buffer.from(result.stdout, "latin1"), wanted) : null;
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
          // path-check: the head line of an object has two spaces, and it holds no path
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
