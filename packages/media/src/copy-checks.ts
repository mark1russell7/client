/**
 * The choice of the files that one round of the copy checks, when a round has a budget of bytes.
 *
 * The second store keeps the instant of the last good check of each file in one ref. A file with no such instant is always in
 * the next round: a new file, and a file with a problem. Then the files with the oldest checks come, up to the budget. Thus
 * each file gets its check again after some rounds, and a round does not read all bytes of the two stores.
 *
 * The package does not export this file, except the type of the option.
 */

import { wallClock, type WallClock } from "@mark1russell7/algebra/clock";
import type { BlobStore } from "@mark1russell7/backup";
import { isRecord } from "@mark1russell7/optional/read";
import { isMediaId } from "./document.js";
import { jsonBytes, parseJson, readStoredBytes } from "./records.js";

/** The option `checks` of a round of the copy. */
export interface MediaCopyChecks {
  /**
   * The budget of one round, in bytes of files that had a good check before. The round reads these files again in each copy, the
   * oldest check first, and its last file can go over the budget. New files and files with a problem are not in the budget.
   */
  readonly maxBytes: number;
  /** The clock of the instant of a check. The default is `wallClock()` of algebra. */
  readonly clock?: WallClock | undefined;
}

/** One file of the choice. `at` is the instant of its last good check. */
export interface CheckedFile {
  readonly id: string;
  readonly size: number;
  readonly at?: number | undefined;
}

/** The ref of the instants in the second store, and the format of its JSON. */
const CHECKS_REF = "media/checks";
const CHECKS_FORMAT = "media-checks/1";

/** This function gives the ids to check: each file with no good check, then the oldest checks until the budget has no bytes left. */
export function nextChecks(files: readonly CheckedFile[], maxBytes: number): string[] {
  const ids = files.filter(({ at }) => at === undefined).map(({ id }) => id);
  const old = files.filter((file): file is CheckedFile & { readonly at: number } => file.at !== undefined).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  let bytes = 0;
  for (const { id, size } of old) {
    if (bytes >= maxBytes) break;
    ids.push(id);
    bytes += size;
  }
  return ids;
}

/** This function reads the instants. A record that it cannot read gives no instant, so the round checks each file. */
async function readTimes(second: BlobStore): Promise<Map<string, number>> {
  const bytes = await second.refs.get(CHECKS_REF);
  if (bytes === undefined) return new Map();
  let value: unknown;
  try {
    value = parseJson(bytes);
  } catch {
    return new Map();
  }
  if (!isRecord(value) || value["format"] !== CHECKS_FORMAT || !isRecord(value["files"])) return new Map();
  return new Map(Object.entries(value["files"]).filter((entry): entry is [string, number] => isMediaId(entry[0]) && Number.isSafeInteger(entry[1])));
}

/** The checks of one round: the ids to check, and the write of the instants after the check. */
export interface RoundChecks {
  readonly ids: readonly string[];
  /** This function keeps the instant of each checked file. A file with a problem gets none, so the next round checks it again. */
  done(bad: ReadonlySet<string>): Promise<void>;
}

/** This function chooses the files of one round from the ids that the copy saw. */
export async function roundChecks(first: BlobStore, second: BlobStore, ids: readonly string[], { maxBytes, clock = wallClock() }: MediaCopyChecks): Promise<RoundChecks> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new RangeError(`checks.maxBytes is a safe integer of 1 or more, not ${String(maxBytes)}`);
  const times = await readTimes(second);
  const files: CheckedFile[] = [];
  for (const id of ids) {
    const record = await readStoredBytes(first, id);
    // A record that is not correct is a problem, so the file is in each round
    files.push(typeof record === "string" ? { id, size: 0 } : { id, size: record.size, at: times.get(id) });
  }
  const chosen = nextChecks(files, maxBytes);
  return {
    ids: chosen,
    async done(bad) {
      const at = clock.now();
      const checked = new Set(chosen);
      const next: Record<string, number> = {};
      for (const { id, at: before } of files) {
        const time = checked.has(id) ? (bad.has(id) ? undefined : at) : before;
        if (time !== undefined) next[id] = time;
      }
      await second.refs.put(CHECKS_REF, jsonBytes({ format: CHECKS_FORMAT, files: next }));
    },
  };
}
