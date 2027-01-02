import { canonicalJson } from "@mark1russell7/rigor-generators";
import { applyPatch, type StoragePatch, type StoragePatchOperations } from "@procedures/client/query";
import { isRecord } from "@mark1russell7/optional/read";
import type { CollectionStorage } from "../storage/interface.js";
import { valuesEqual } from "../values.js";
import { inversePatch, touchedValues } from "./inverse.js";

/** One change of one item, as the caller gives it to `UndoLog.record`. */
export interface UndoChange {
  /** The name of the collection of the item. */
  readonly collection: string;
  /** The id of the item. */
  readonly id: string;
  /** The item before the change. `undefined` or `null`: the item did not exist, unless `storedNull` is true. */
  readonly before: unknown;
  /** True: `before` is a `null` that the storage kept, not a missing item. The undo writes `null` again. */
  readonly storedNull?: boolean;
  /** The patch of the change. Without a patch, the change replaced or removed the whole item. */
  readonly patch?: StoragePatch;
  /**
   * The item after the change, as the storage keeps it. `undefined` or `null`: the change removed
   * the item. With a patch, the default is `applyPatch(before, patch)`. Give the result of
   * `patch` of the storage when the storage changes the value, for example when it adds the id.
   */
  readonly after?: unknown;
  /**
   * The changes with the same group undo together, for example the two items of a move. Give each
   * action a new group id: two actions with one id undo as one.
   */
  readonly group?: string;
}

/** One entry of an undo log. */
export interface UndoEntry {
  /** The id of the entry in the storage of the log. */
  readonly key: string;
  /** The name of the collection of the item. */
  readonly collection: string;
  /** The id of the item. */
  readonly id: string;
  /** The patch that undoes the change. An entry without it restores `item`. */
  readonly inverse?: StoragePatchOperations;
  /** The whole item before the change, when the entry has no `inverse`. `null`: the item did not exist, unless `storedNull` is true. */
  readonly item?: unknown;
  /** True: `item` is a `null` that the storage kept. */
  readonly storedNull?: true;
  /** The fingerprint of the item after the change. The undo refuses an item that changed since. */
  readonly after: string;
  /**
   * The values after the change at the paths that the change touched, with the option `keepAfter`.
   * A path through an array keeps the whole array. An entry without `inverse` keeps the whole item.
   * `null`: the item does not exist after the change. A caller can merge a later write with this value.
   */
  readonly afterValues?: unknown;
  /** The group of the change. */
  readonly group?: string;
  /** The time of the change, in milliseconds. */
  readonly at: number;
  /** The order of the entries of one log with the same time. */
  readonly seq: number;
}

/** The methods of a collection that `undo()` uses. Each `CollectionStorage` has them. */
export type UndoItemStorage = Pick<CollectionStorage<unknown>, "get" | "set" | "delete">;

/** The methods of the storage of the entries that the log uses. Each `CollectionStorage` has them. */
export type UndoEntryStorage = Pick<CollectionStorage<UndoEntry>, "getAll" | "set" | "deleteBatch">;

/** The options of an `UndoLog`. */
export interface UndoLogOptions {
  /**
   * The most entries: a whole number of 1 or more, or `Infinity` for no limit. The log removes the
   * oldest entries past this number. The default is 50.
   */
  readonly cap?: number;
  /** The clock, in milliseconds. The default is `Date.now`. */
  readonly now?: () => number;
  /** True keeps the values after each change at the paths it touched (`afterValues`). The default is false. */
  readonly keepAfter?: boolean;
  /**
   * The origin of each write of `undo()`. An observer of the storage reads it from the change, and
   * tells an undo from a new edit. The default is `undo`.
   */
  readonly origin?: string;
}

/**
 * The error of an undo of an item that changed after the recorded change, for example by another
 * writer. The undo writes nothing, and its entries stay in the log.
 */
export class UndoConflictError extends Error {
  /** The entry whose item changed. */
  readonly entry: UndoEntry;

  constructor(entry: UndoEntry) {
    super(`The undo of ${entry.collection}/${entry.id} is refused: the item changed after the recorded change`);
    this.name = "UndoConflictError";
    this.entry = entry;
  }
}

/**
 * The fingerprint of an item: a 64-bit hash of its canonical JSON text, in hexadecimal. A missing
 * item and `null` have the same fingerprint. Two items with the same fields in another order have
 * the same fingerprint. A Date, a RegExp, a Map, a Set and a bigint get a tag with their value
 * (`canonicalJson` of `@mark1russell7/rigor-generators`, CLI-128).
 *
 * These different items also have the same fingerprint, so an undo does not see a change between them:
 *
 * - a field with the value `undefined`, and a missing field
 * - `undefined` or a number that is not finite in a list, and `null`
 * - `-0` and `0`
 * - an instance of a class with no tag, and a plain object with the same fields
 *
 * The hash is not for security: a person can make two items with the same fingerprint.
 *
 * @throws TypeError when the item holds a value with no canonical text. Examples are a function, a symbol,
 *   a cycle, and an object whose content is not in its fields: an `Error`, a `WeakMap` or a `Promise`.
 */
export function fingerprintOf(item: unknown): string {
  const text = canonicalJson(item, { form: "json", tags: "typed" });
  // Two 32-bit FNV-1a hashes with different offsets: no dependency, and the same in each runtime
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b ^ code, 0x01000193) ^ (b >>> 15);
  }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

/** The cap of a log, from its option. */
function capOf(cap: number): number {
  if (cap === Infinity || (Number.isSafeInteger(cap) && cap >= 1)) return cap;
  throw new RangeError(`The cap of an undo log must be a whole number of 1 or more, or Infinity, not ${String(cap)}`);
}

/**
 * The patch that undoes a change of an item, or `undefined` when the entry must keep the whole item.
 * A storage can write another item than the patch gives, for example with a new first element. The
 * patch must then give back each value that the change touched. The storage keeps its own fields.
 */
function undoPatch(before: unknown, patch: StoragePatch, after: unknown): StoragePatchOperations | undefined {
  const inverse = inversePatch(before, patch);
  if (inverse === undefined) return undefined;
  try {
    return valuesEqual(touchedValues(applyPatch(after, inverse), patch), touchedValues(before, patch)) ? inverse : undefined;
  } catch {
    return undefined;
  }
}

/** The newest entry first: by time, then by the order of the log. */
function newestFirst(a: UndoEntry, b: UndoEntry): number {
  return b.at - a.at || b.seq - a.seq;
}

/**
 * An undo log of the changes of items in collection storages. Each
 * entry keeps the patch that undoes one change (`inversePatch`), or the whole item before the
 * change when no patch can undo it, and the fingerprint of the item after the change.
 *
 * `undo()` undoes the newest entry and the entries of its group. It first reads each item and
 * compares it with the fingerprint. When another writer changed an item after the recorded change,
 * the undo writes nothing and gives an `UndoConflictError`. Then each item gets one write through
 * its storage, so an undo reaches the observers of the storage as a change.
 *
 * @example
 * ```ts
 * const log = new UndoLog(new InMemoryStorage<UndoEntry>(), (name) => storages[name]);
 * const before = await notes.get("n1");
 * const after = await notes.patch!("n1", { $remove: ["tags.0"] });
 * await log.record({ collection: "notes", id: "n1", before, patch: { $remove: ["tags.0"] }, after });
 * await log.undo(); // the tag is back
 * ```
 */
export class UndoLog {
  readonly #entries: UndoEntryStorage;
  readonly #storageOf: (collection: string) => UndoItemStorage | undefined;
  readonly #cap: number;
  readonly #now: () => number;
  readonly #keepAfter: boolean;
  readonly #origin: string;
  #seq = 0;

  /**
   * @param entries - The storage of the entries of the log
   * @param storageOf - The storage of each collection that the log can undo
   * @param options - The cap, the clock, the origin and the option `keepAfter`
   * @throws RangeError when the cap is not a whole number of 1 or more, or `Infinity`
   */
  constructor(
    entries: UndoEntryStorage,
    storageOf: (collection: string) => UndoItemStorage | undefined,
    options: UndoLogOptions = {},
  ) {
    this.#entries = entries;
    this.#storageOf = storageOf;
    this.#cap = capOf(options.cap ?? 50);
    this.#now = options.now ?? Date.now;
    this.#keepAfter = options.keepAfter ?? false;
    this.#origin = options.origin ?? "undo";
  }

  /**
   * This method records one change, and gives its entry. It keeps the inverse patch of the change
   * when one exists, or else the whole item before the change, and the fingerprint of the item
   * after the change. Then it removes the oldest entries past the cap.
   *
   * A patch with an `after` of `undefined` or `null` changed no item. Another writer removed the item
   * first, and `patch` of a storage then gives `undefined`. The method gives an entry for it that the
   * log does not keep, so `entries()` does not have it and `undo()` does not take it.
   *
   * @throws TypeError when `applyPatch` refuses the patch of the change, or when `fingerprintOf`
   *   refuses the item after the change. `InMemoryStorage` takes items that `fingerprintOf` refuses,
   *   for example an item with an `Error`. Test such items with `fingerprintOf` before you write them.
   */
  async record(change: UndoChange): Promise<UndoEntry> {
    const at = this.#now();
    const seq = ++this.#seq;
    const after = "after" in change || change.patch === undefined ? change.after : applyPatch(change.before, change.patch);
    const inverse = change.patch === undefined ? undefined : undoPatch(change.before, change.patch, after);
    const entry: UndoEntry = {
      key: `undo_${at}_${seq}_${Math.random().toString(36).slice(2, 8)}`,
      collection: change.collection,
      id: change.id,
      ...(inverse === undefined ? { item: change.before ?? null } : { inverse }),
      ...(change.storedNull === true && change.before === null ? { storedNull: true as const } : {}),
      after: fingerprintOf(after),
      ...(this.#keepAfter ? { afterValues: inverse === undefined || !isRecord(after) ? (after ?? null) : touchedValues(after, change.patch!) } : {}),
      ...(change.group === undefined ? {} : { group: change.group }),
      at,
      seq,
    };
    if (change.patch !== undefined && (after === undefined || after === null)) return entry;
    await this.#entries.set(entry.key, entry);
    const all = (await this.#entries.getAll()).sort(newestFirst);
    const old = all.slice(this.#cap).map((e) => e.key);
    if (old.length > 0) await this.#entries.deleteBatch(old);
    return entry;
  }

  /** This method gives the entries, the newest first. */
  async entries(): Promise<UndoEntry[]> {
    return (await this.#entries.getAll()).sort(newestFirst);
  }

  /**
   * This method undoes the newest change, and each change of its group, the newest first. It
   * removes their entries, and gives them. An empty list means that the log is empty.
   *
   * It reads and checks each item before the first write. A refused undo writes nothing, and its
   * entries stay in the log.
   *
   * A change by another writer between that read and the write of the undo is still overwritten. A
   * storage with versions can close that window later with a conditional write.
   *
   * @throws UndoConflictError when an item changed after its recorded change
   * @throws Error when the log has no storage for a collection
   */
  async undo(): Promise<UndoEntry[]> {
    const all = await this.entries();
    const top = all[0];
    if (top === undefined) return [];
    const entries = top.group === undefined ? [top] : all.filter((e) => e.group === top.group);

    // The check, and the value of each item after the undo of its entries (newest first)
    const items = new Map<string, { storage: UndoItemStorage; id: string; value: unknown }>();
    for (const entry of entries) {
      const storage = this.#storageOf(entry.collection);
      if (storage === undefined) throw new Error(`The undo log has no storage for the collection ${entry.collection}`);
      const address = JSON.stringify([entry.collection, entry.id]);
      const item = items.get(address) ?? { storage, id: entry.id, value: await storage.get(entry.id) };
      if (fingerprintOf(item.value) !== entry.after) throw new UndoConflictError(entry);
      if (entry.inverse !== undefined) item.value = applyPatch(item.value, entry.inverse);
      else item.value = entry.storedNull === true ? null : (entry.item ?? undefined);
      items.set(address, item);
    }

    // One write for each item
    const options = { origin: this.#origin };
    for (const { storage, id, value } of items.values()) {
      if (value === undefined) await storage.delete(id, options);
      else await storage.set(id, value, options);
    }
    await this.#entries.deleteBatch(entries.map((e) => e.key));
    return entries;
  }
}
