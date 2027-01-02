/** The files of a render: the temporary folder, the first bytes of a file, and the placement of a checked file. */

import { closeSync, createReadStream, openSync, readSync } from "node:fs";
import { mkdir, mkdtemp, open, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { writeFileAtomic } from "@mark1russell7/files/atomic";
import { BrowserError } from "./errors.js";
import { warn } from "./signals.js";

/** The count of the first bytes that tell the kind of a file. The header of a PDF file is in the first 1024 bytes. */
export const HEAD_BYTES = 1024;

/** This function gives the first bytes of a file, at most `HEAD_BYTES`. */
export function readHead(path: string): Buffer {
  const fd = openSync(path, "r");
  try {
    const head = Buffer.alloc(HEAD_BYTES);
    return head.subarray(0, readSync(fd, head, 0, HEAD_BYTES, 0));
  } finally {
    closeSync(fd);
  }
}

/**
 * This function removes a folder and its content. It tries again 3 times, 100 ms apart, because Windows can hold a file for a
 * short time after the browser stops. A removal that fails leaves the folder, writes one WARN record and does not throw. Thus it
 * does not hide the result or the error of the caller.
 */
export async function removeFolder(path: string): Promise<void> {
  try {
    await rm(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch (error) {
    warn("The temporary folder of a render stays, because the system did not let it go.", error);
  }
}

/** This function makes a new folder in `folder`, else in the temporary folder of the system. Its name starts with `prefix`. */
export function temporaryFolder(prefix: string, folder: string | undefined): Promise<string> {
  return mkdtemp(join(folder ?? tmpdir(), prefix));
}

/**
 * This function makes a new temporary folder, gives its path to `use`, and then removes the folder, also when `use` throws. The
 * folder is in `folder`, else in the temporary folder of the system. The name of the folder starts with `prefix`.
 */
export async function withTemporaryFolder<T>(prefix: string, folder: string | undefined, use: (path: string) => Promise<T>): Promise<T> {
  const path = await temporaryFolder(prefix, folder);
  try {
    return await use(path);
  } finally {
    await removeFolder(path);
  }
}

/** The file that a browser wrote, and the place that gets it. */
export interface WrittenFile {
  /** The temporary file of the browser. */
  readonly written: string;
  /** The output file of the caller. */
  readonly output: string;
  /** The kind of the file in an error, for example `PDF file`. */
  readonly noun: string;
  /** This function tells from the first bytes of the file if it is of the kind. */
  isValid(head: Buffer): boolean;
}

/** This function gives the size of the file of the browser. It throws when the file is missing or empty. `detail` is the end of that error. */
export async function writtenSize(written: string, noun: string, detail = ""): Promise<number> {
  const size = await stat(written).then(
    (file) => file.size,
    () => 0,
  );
  if (size === 0) throw new BrowserError("NO_FILE", `The browser made no ${noun}${detail}`);
  return size;
}

/**
 * This function checks the file of the browser, and puts it at `output` in one step. A reader sees the old file or the whole new
 * file. A file of a different kind gives an error, and the output does not change.
 */
export async function placeFile({ written, output, noun, isValid }: WrittenFile): Promise<void> {
  const file = await open(written, "r");
  let head: Buffer;
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(HEAD_BYTES), 0, HEAD_BYTES, 0);
    head = buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
  if (!isValid(head)) throw new BrowserError("BAD_FILE", `The browser wrote a file that is not a ${noun}. The file ${output} did not change.`);
  await mkdir(dirname(output), { recursive: true });
  // The caller can render the page again, so the write does not wait for the disk
  await writeFileAtomic(output, createReadStream(written), { fsync: false });
}
