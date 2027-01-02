/**
 * The records of a program store that the package cannot read.
 *
 * A file that a person edits, or a database of an older version, can hold a bad record. It stops
 * only the operations on its own key. `list()` leaves it out, and `badRecords()` names it. `put()`
 * replaces it, and `delete()` removes it.
 */

import { diagnostics } from "@mark1russell7/otel-ts/log";
import { BadProgramRecordError, checkStoredProgram, keyMatches, byKey, type BadProgramRecord, type StoredProgram } from "./types.js";

const log = diagnostics("@procedures/store");

/** The name of the log attribute with the kind of the store. */
const KIND = "procedure.program_store.kind";
/** The name of the log attribute with the number of the bad records. */
const COUNT = "procedure.program_store.bad_records";

/** The good and the bad records of a store. */
export interface SortedRecords {
  readonly programs: StoredProgram[];
  readonly bad: BadProgramRecord[];
}

/**
 * This class sorts the records of one store into good and bad ones. It writes one log record when
 * the bad records change. The log record has their number and not their keys: a key is a name of the caller.
 */
export class RecordSorter {
  private readonly kind: string;
  /** The bad records of the last log record, as text. */
  private logged = "[]";

  constructor(kind: string) {
    this.kind = kind;
  }

  /** This method sorts all the records of the store, and gives those of a prefix. */
  sort(records: Iterable<readonly [key: string, record: unknown]>, prefix?: string): SortedRecords {
    const programs: StoredProgram[] = [];
    const bad: BadProgramRecord[] = [];
    for (const [key, record] of records) {
      try {
        programs.push(checkStoredProgram(record));
      } catch (error) {
        if (!(error instanceof BadProgramRecordError)) throw error;
        bad.push({ key, reason: error.message });
      }
    }
    const text = JSON.stringify(bad);
    if (text !== this.logged && bad.length > 0) {
      log.warn("The program store leaves out the records that it cannot read", { [KIND]: this.kind, [COUNT]: bad.length });
    }
    this.logged = text;
    return {
      programs: byKey(programs.filter((program) => keyMatches(program.key, prefix))),
      bad: bad.filter((record) => keyMatches(record.key, prefix)),
    };
  }
}
