/**
 * The records of the key family in one table of a SQLite file. The keys of the SQLite adapter and the index of a folder
 * of files use it.
 *
 * - Each write is one transaction that takes the write lock at its start. Thus a test of a version and its write are one
 *   step, also with a second process.
 * - The number of a row is the version of its value. A write gives a new number, and SQLite gives no number two times.
 * - A deleted key stays for one day as a row with no value, so the feed of a different process gets the delete.
 * - Each write removes the rows whose time ended. No read gives such a row before that.
 */

import { loop, pollSchedule, type Loop } from "@mark1russell7/service/loop";
import { transaction, type openDatabase } from "@mark1russell7/sqlite";
import { StorageListeners } from "@procedures/collections";
import type { CapabilityId, CapabilityLine } from "../contract/capabilities.js";
import type { EntryChange } from "../contract/key-space.js";
import type { KeyRecords, NamedText, StoredText } from "../key/family.js";
import type { Clock } from "../key/memory.js";
import { contractLine } from "../sql/capabilities.js";
import { quotedName } from "../sql/dialect.js";
import { SQLITE_DIALECT } from "./dialect.js";

/** This function gives a name in the quotes of SQLite. */
const quoted = (name: string): string => quotedName(SQLITE_DIALECT, name);

/** The table of the keys of all containers. */
export const KEYS_TABLE = "_datastore_keys";

/** The lines of the key family in the capability list of SQLite. */
export const KEY_LINES: Readonly<Record<Extract<CapabilityId, `key-${string}`>, CapabilityLine>> = {
  "key-value": contractLine("store", "One table has the keys of all containers, with the JSON text and the end time of each value."),
  "key-scan": contractLine("store", "The index of the keys gives them in their order."),
  "key-expiry": contractLine("store", "Each read compares the end time of a key with the clock, and each write removes the old keys."),
  "key-swap": contractLine("store", "One transaction tests the version and writes. A second process waits for its end."),
  "key-count": contractLine("store", "A write has the version of the number that it read, and it starts again after a different write."),
  "key-feed": contractLine("store", "The adapter reads the new rows after each write, and looks for the writes of other processes at an interval. The end of a time has no change."),
};

/** The time in milliseconds for which a deleted key stays as a row with no value. */
const DELETED_FOR = 24 * 60 * 60 * 1000;

/** The time in milliseconds between two looks for the writes of a different connection. */
export const POLL_MS = 250;

/**
 * The looks of one file: one look for each period, with no hold on the process. A look that fails, for example on a locked file,
 * is a failed round in `loop.failures`, and the next look tells its changes.
 */
const LOOKS = pollSchedule({ interval: { value: POLL_MS, unit: "ms" }, jitter: 0, timeout: { value: POLL_MS, unit: "ms" } }, { first: { value: POLL_MS, unit: "ms" }, hold: false });

/** The options of `sqliteKeys`. */
export interface SqliteKeysOptions {
  /** The clock of the time limits. */
  readonly now: Clock;
}

/** The records of all containers of a file. */
export interface SqliteKeys {
  /** This function gives the records of one container, by its id. */
  records(container: string): KeyRecords;
  /** This function ends each feed. */
  close(): void;
}

/** This function makes the table of the keys, and gives the records of its containers. */
export function sqliteKeys(db: ReturnType<typeof openDatabase>, { now }: SqliteKeysOptions): SqliteKeys {
  const table = quoted(KEYS_TABLE);
  transaction(db, () => {
    db.exec(`CREATE TABLE IF NOT EXISTS ${table} (seq INTEGER PRIMARY KEY AUTOINCREMENT, container TEXT NOT NULL, key TEXT NOT NULL, value TEXT, ends INTEGER, UNIQUE (container, key)) STRICT`);
    db.exec(`CREATE INDEX IF NOT EXISTS ${quoted(`ix:${KEYS_TABLE}:ends`)} ON ${table} (ends) WHERE ends IS NOT NULL`);
  });
  const live = "value IS NOT NULL AND (ends IS NULL OR ends > ?)";
  const one = db.prepare(`SELECT value AS text, seq AS version FROM ${table} WHERE container = ? AND key = ? AND ${live}`);
  const many = db.prepare(`SELECT key AS name, value AS text, seq AS version FROM ${table} WHERE container = ? AND key >= ? AND key > ? AND ${live} ORDER BY key`);
  const put = db.prepare(`INSERT OR REPLACE INTO ${table} (container, key, value, ends) VALUES (?, ?, ?, ?)`);
  const clean = db.prepare(`DELETE FROM ${table} WHERE ends <= ?`);
  const since = db.prepare(`SELECT seq, container, key AS name, value IS NULL AS gone FROM ${table} WHERE seq > ? ORDER BY seq`);
  const last = db.prepare("SELECT coalesce(max(seq), 0) AS seq FROM sqlite_sequence WHERE name = ?");
  const outside = db.prepare("PRAGMA data_version");

  const read = (container: string, name: string): StoredText | undefined => {
    const found = one.get(container, name, now()) as { text: string; version: number } | undefined;
    return found && { text: found.text, version: String(found.version) };
  };

  const feeds = new Map<string, StorageListeners<EntryChange>>();
  /** The number of the last change that the feeds told, and the count of the writes of other connections at that time. */
  let told = 0;
  let seen: unknown;
  let looks: Loop | undefined;
  /** This function tells each change after the last one, of this connection and of the others. */
  const tell = (): void => {
    if (looks === undefined) return;
    for (const { seq, container, name, gone } of since.all(told) as unknown as { seq: number; container: string; name: string; gone: number }[]) {
      // A listener can write, and then the call of that write told the later changes.
      if (seq <= told) continue;
      told = seq;
      feeds.get(container)?.emit({ type: gone === 1 ? "delete" : "set", name });
    }
  };
  const stopLooks = (): void => {
    // A look has no work after its return, so the stop does not wait
    void looks?.stop().catch(() => undefined);
    looks = undefined;
  };
  /** This function starts the looks for the writes of other connections. They do not keep the process alive. */
  const startLooks = (): void => {
    if (looks !== undefined) return;
    told = (last.get(KEYS_TABLE) as { seq: number }).seq;
    seen = outside.get()!["data_version"];
    looks = loop(LOOKS, () => {
      const version = outside.get()!["data_version"];
      if (version !== seen) tell();
      seen = version;
    }, { name: "datastore key feed" });
    looks.start();
  };

  return {
    records: (container) => ({
      read: async (name) => read(container, name),
      write: async (name, text, { ms, expected }) => {
        const done = transaction(db, () => {
          const time = now();
          const found = read(container, name);
          if (expected !== undefined && (found?.version ?? null) !== expected) return "conflict";
          clean.run(time);
          if (text === undefined && found === undefined) return false;
          put.run(container, name, text ?? null, text === undefined ? time + DELETED_FOR : ms === undefined ? null : time + ms);
          return true;
        });
        if (done === true) tell();
        return done;
      },
      page: async ({ prefix = "", after = "", limit }) => {
        const found: NamedText[] = [];
        // The order of SQLite is the order of the UTF-8 bytes, so the names of a prefix are together.
        for (const { name, text, version } of many.iterate(container, prefix, after, now()) as Iterable<{ name: string; text: string; version: number }>) {
          if (found.length === limit || !name.startsWith(prefix)) break;
          found.push({ name, text, version: String(version) });
        }
        return found;
      },
      observe: async (listener) => {
        startLooks();
        const listeners = feeds.get(container) ?? new StorageListeners<EntryChange>();
        feeds.set(container, listeners);
        const stop = listeners.add(listener);
        return () => {
          stop();
          if ([...feeds.values()].every(({ size }) => size === 0)) stopLooks();
        };
      },
    }),
    close: () => {
      for (const listeners of feeds.values()) listeners.clear();
      stopLooks();
    },
  };
}
