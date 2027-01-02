/**
 * A queue store in a JSON Lines file, for Node (roadmap R28).
 *
 * This module is the entry `@procedures/store/file-queue`. It uses `node:fs`, so the root of the
 * package does not import it.
 *
 * - Each line of the file is one `QueuedOperation`, the oldest first.
 * - `append` adds a line. `replace` and `clear` write a temporary file and rename it, so a reader
 *   never sees a part of a replace.
 * - A process that stops during an append can leave a part of a line at the end. `load` drops
 *   that part and writes the file again. Its write was not acknowledged.
 * - An append that failed can leave such a part too. The next append cuts the file after its last
 *   full line first, so its own line does not join that part.
 * - One storage uses one file. Two processes must not use the same file.
 */

import { appendFile, mkdir, readFile, truncate } from "node:fs/promises";
import { dirname } from "node:path";
import { writeFileAtomic } from "@mark1russell7/files/atomic";
import { retryOnContention } from "../program-store/file.js";
import { isQueuedOperation, type QueuedOperation, type QueueStore } from "./queue.js";

export type { QueuedOperation, QueueStore } from "./queue.js";

/** A queue store in a JSON Lines file. */
export class FileQueueStore implements QueueStore {
  readonly path: string;

  /** The calls of this instance, one at a time */
  private chain: Promise<unknown> = Promise.resolve();
  /** True after a failed append: the file can end with a part of its line */
  private torn = false;

  /** @param path - The file. The store makes it, and its folder, at the first write. */
  constructor(path: string) {
    this.path = path;
  }

  load(): Promise<QueuedOperation[]> {
    return this.serial(async () => {
      let text: string;
      try {
        text = await retryOnContention(() => readFile(this.path, "utf8"));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw error;
      }
      const lines = text.split("\n");
      // The text after the last newline is a part of a line, or empty
      const tail = lines.pop() ?? "";
      // Each line keeps its number in the file, so an error names the right line after blank lines
      const operations = lines.flatMap((line, index) => (line.trim() === "" ? [] : [this.parse(line, index + 1)]));
      if (tail.trim() !== "") {
        let last: QueuedOperation | undefined;
        try {
          last = this.parse(tail, lines.length + 1);
        } catch {
          // An append that did not finish: drop it
        }
        if (last) operations.push(last);
        await this.write(operations);
      }
      return operations;
    });
  }

  append(operation: QueuedOperation): Promise<void> {
    return this.serial(async () => {
      await mkdir(dirname(this.path), { recursive: true });
      const line = `${JSON.stringify(operation)}\n`;
      await retryOnContention(async () => {
        if (this.torn) await this.cutTail();
        try {
          await appendFile(this.path, line, "utf8");
        } catch (error) {
          this.torn = true;
          throw error;
        }
      });
    });
  }

  replace(operations: QueuedOperation[]): Promise<void> {
    return this.serial(() => this.write(operations));
  }

  clear(): Promise<void> {
    return this.serial(() => this.write([]));
  }

  private parse(line: string, number: number): QueuedOperation {
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error(`The queue file ${this.path} has a line that is not JSON (line ${number}). The store does not write over it.`);
    }
    if (!isQueuedOperation(value)) {
      throw new Error(`The queue file ${this.path} has a line that is not a queued operation (line ${number})`);
    }
    return value;
  }

  /** This method removes the bytes after the last newline of the file. */
  private async cutTail(): Promise<void> {
    try {
      const bytes = await readFile(this.path);
      const end = bytes.lastIndexOf(0x0a) + 1;
      if (end < bytes.length) await truncate(this.path, end);
    } catch (error) {
      // The failed append did not make the file
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    this.torn = false;
  }

  /** Write the file through a temporary file and a rename. */
  private async write(operations: QueuedOperation[]): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true });
    // An append does not wait for the disk, so a replace does not wait for it either.
    await writeFileAtomic(this.path, operations.map((operation) => `${JSON.stringify(operation)}\n`).join(""), { fsync: false });
    this.torn = false;
  }

  private serial<R>(run: () => Promise<R>): Promise<R> {
    const next = this.chain.then(run, run);
    this.chain = next.catch(() => undefined);
    return next;
  }
}
