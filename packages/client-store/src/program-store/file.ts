/**
 * A program store in one JSON file.
 *
 * The file is `{ "schemaVersion": 1, "programs": { "<key>": <StoredProgram> } }`. Each operation
 * reads the file again, so two processes see the programs of each other. A write takes a lock
 * file (`<file>.lock`), reads, changes and writes the file through a temporary file and a rename,
 * so a reader never sees a part of a write and two writers do not lose each other's programs.
 * A file that is not valid JSON is an error: the store does not write over it.
 *
 * The version of a record is a counter of the file, in the optional field `counter`. Each put takes
 * the next number under the lock, and tests `expectedVersion` under the same lock. A file of an
 * older release has no counter: the highest version of its records starts the count.
 *
 * A record that is not a stored program, for example after an edit by hand, stops only the reads of
 * its own key. The file keeps it until a `put()` or a `delete()` of the key.
 */

import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { writeFileAtomic } from "@mark1russell7/files/atomic";
import { ownsLock, withFileLock, type WaitPolicy } from "@procedures/shell/lock";
import { ProcedureStoreError } from "../errors.js";
import { retryOnContention } from "./contention.js";
import { RecordSorter } from "./records.js";
import {
  checkProgramVersion,
  checkStoredProgram,
  nextCounterVersion,
  rawRecord,
  type BadProgramRecord,
  type ProgramStore,
  type ProgramWriteOptions,
  type StoredProgram,
} from "./types.js";

interface ProgramFile {
  schemaVersion: 1;
  /** The last version that a put gave. A file of an older release does not have it. */
  counter?: number;
  /** The records as the file has them. A record is not checked until a read asks for it. */
  programs: Record<string, unknown>;
}

/** The default age of a lock that its holder did not renew: a waiter then removes it. */
const DEFAULT_STALE_MS = 10_000;
/** The pause between two tries for the lock. */
const LOCK_PAUSE_MS = 20;

/** The options of `FileProgramStore`. */
export interface FileProgramStoreOptions {
  /**
   * The age in milliseconds of a lock that no process renews. A writer then takes the lock. The
   * default is 10 seconds. A writer that works for longer renews its lock. A writer that waits for three times this age gives up with `LOCKED`.
   */
  readonly staleMs?: number | undefined;
}

/** The raw record of a key, or undefined. A key such as "constructor" is not a field of the prototype. */
function ownRecord(file: ProgramFile, key: string): StoredProgram | undefined {
  return Object.hasOwn(file.programs, key) ? rawRecord(file.programs[key]) : undefined;
}

export class FileProgramStore implements ProgramStore {
  readonly path: string;

  readonly kind = "file";
  private readonly lockPath: string;
  private readonly staleMs: number;
  private readonly sorter = new RecordSorter(this.kind);
  /** The writes of this store, one at a time, in the order of the calls (the lock file orders the processes). */
  private queue: Promise<unknown> = Promise.resolve();

  /**
   * @param path - The JSON file. The store makes it, and its folder, at the first write.
   * @param options - The age of a stale lock.
   */
  constructor(path: string, options: FileProgramStoreOptions = {}) {
    this.path = path;
    this.lockPath = `${path}.lock`;
    this.staleMs = options.staleMs ?? DEFAULT_STALE_MS;
    if (!(this.staleMs > 0) || !Number.isFinite(this.staleMs)) throw new TypeError("FileProgramStore: staleMs must be a number above 0");
  }

  async get(key: string): Promise<StoredProgram | undefined> {
    const { programs } = await this.read();
    return Object.hasOwn(programs, key) ? checkStoredProgram(programs[key]) : undefined;
  }

  async list(prefix?: string): Promise<StoredProgram[]> {
    return this.sorter.sort(Object.entries((await this.read()).programs), prefix).programs;
  }

  async badRecords(prefix?: string): Promise<BadProgramRecord[]> {
    return this.sorter.sort(Object.entries((await this.read()).programs), prefix).bad;
  }

  async put(program: StoredProgram, options?: ProgramWriteOptions): Promise<StoredProgram> {
    let written = checkStoredProgram(structuredClone(program));
    const { key } = written;
    await this.change((file) => {
      checkProgramVersion(key, ownRecord(file, key), options);
      const version = nextCounterVersion(file.counter ?? 0, Object.values(file.programs));
      file.counter = version;
      written = { ...written, version };
      file.programs[key] = written;
      return true;
    });
    return written;
  }

  async delete(key: string, options?: ProgramWriteOptions): Promise<boolean> {
    let deleted = false;
    await this.change((file) => {
      checkProgramVersion(key, ownRecord(file, key), options);
      deleted = Object.hasOwn(file.programs, key);
      if (deleted) delete file.programs[key];
      return deleted;
    });
    return deleted;
  }

  /** The content of the file. A missing file is an empty store. */
  private async read(): Promise<ProgramFile> {
    let text: string;
    try {
      text = await retryOnContention(() => readFile(this.path, "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { schemaVersion: 1, programs: {} };
      throw error;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`The program store file is not valid JSON: ${this.path}. The store does not write over it.`);
    }
    const file = parsed as Partial<ProgramFile>;
    if (file?.schemaVersion !== 1 || typeof file.programs !== "object" || file.programs === null) {
      throw new Error(`The program store file has an unknown format (schemaVersion 1 expected): ${this.path}`);
    }
    // A null-prototype object: a key such as "__proto__" stays a plain key
    const programs: Record<string, unknown> = Object.assign(Object.create(null) as Record<string, unknown>, file.programs);
    const counter = typeof file.counter === "number" && Number.isSafeInteger(file.counter) && file.counter > 0 ? file.counter : undefined;
    return counter === undefined ? { schemaVersion: 1, programs } : { schemaVersion: 1, counter, programs };
  }

  /**
   * This method reads, changes and writes the file under the lock. `change` gives false when nothing
   * changed. The lock renews itself while the work runs. A writer that lost its lock writes nothing:
   * its copy of the file can be older than the file.
   */
  private change(change: (file: ProgramFile) => boolean): Promise<void> {
    const run = this.queue.then(async () => {
      // The folder of a new store does not exist yet, and the lock file is in it
      await mkdir(dirname(this.path), { recursive: true });
      const policy: WaitPolicy = {
        staleMs: this.staleMs,
        checkAfterMs: this.staleMs / 2,
        pauseMs: LOCK_PAUSE_MS,
        tries: Math.ceil((3 * this.staleMs) / LOCK_PAUSE_MS),
      };
      const busy = (): Error => new ProcedureStoreError("LOCKED", `Another process holds the lock of the program store: ${this.lockPath}`);
      await withFileLock(
        this.lockPath,
        policy,
        async (lost) => {
          const file = await this.read();
          if (change(file)) await this.write(file, lost);
        },
        busy,
      );
    });
    // A failed change does not stop the next one
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async write(file: ProgramFile, lost: AbortSignal): Promise<void> {
    if (lost.aborted || !ownsLock(this.lockPath)) {
      const error = new ProcedureStoreError("LOCKED", `The program store lost its lock before the write, and it stored nothing: ${this.lockPath}`);
      throw lost.aborted ? Object.assign(error, { cause: lost.reason as unknown }) : error;
    }
    await writeFileAtomic(this.path, `${JSON.stringify(file, null, 2)}\n`);
  }
}
