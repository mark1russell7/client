import { canonicalJson } from "@mark1russell7/rigor-generators";
import { applyPatch, versionConflictsOf, type StoragePatch, type StoragePatchOperations } from "@procedures/client/query";
import { isRecord } from "@mark1russell7/optional/read";
import type { CollectionStorage } from "../storage/interface.js";
import { inversePatch, touchedValues } from "./inverse.js";

/** One change of one item, as the caller gives it to `UndoLog.record`. */
export interface UndoChange {
  /** The name of the collection of the item. */
  readonly collection: string;
  /** The id of the item. */
  readonly id: string;
  /** The item before the change. `undefined` or `null`: the item did not exist. */
  readonly before: unknown;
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
  /** The whole item before the change, when the entry has no `inverse`. `null`: the item did not exist. */
  readonly item?: unknown;
  /** The fingerprint of the item after the change. The undo refuses an item that changed since. */
  readonly after: string;
  /**
   * The fingerprint of the item that the undo of this entry gives. An undo that failed after some of its writes finds
   * by it the items that it already wrote. An entry of an older version does not have it.
   */
  readonly before?: string;
  /**
   * The values after the change at the paths that the change touched, with the option `keepAfter`.
   * A path through an array keeps the whole array. An entry without `inverse` keeps the whole item.
   * `null`: the item does not exist after the change. A caller can merge a later write with this value.
   */
  readonly afterValues?: unknown;
  /** The group of the change. */
  readonly group?: string;
  /** The time of the change, in milliseconds. It is information only: `seq` gives the order. */
  readonly at: number;
  /** The order of the entries. Each new entry has a larger number than each entry of the storage. */
  readonly seq: number;
}

/** The options of an `UndoLog`. */
export interface UndoLogOptions {
  /**
   * The most entries. The log removes the oldest entries past this number. The default is 50. The log does not cut a
   * group in two: it removes the whole group, or it keeps a newest group that is larger than the cap.
   */
  readonly cap?: number;
  /** The clock, in milliseconds. The default is `Date.now`. */
  readonly now?: () => number;
  /** True keeps the values after each change at the paths it touched (`afterValues`). The default is false. */
  readonly keepAfter?: boolean;
  /**
   * The function that gives the version of an item, for each collection whose storage has the option `versionOf`. The
   * undo then writes with `expectedVersion`. A write of another person between the check and the write is a conflict.
   * Give `undefined` for a collection without versions.
   */
  readonly versionOf?: (collection: string) => ((item: unknown) => string | undefined) | undefined;
}

/**
 * The error of an undo of an item that changed after the recorded change, for example by another
 * writer. Its entries stay in the log. `discard()` of the log removes them, so that an older change can undo.
 *
 * The undo writes nothing, with one exception. When a storage with versions refuses a write, the `cause` is its
 * `VersionConflictError`, and the undo can have written other items of the group before.
 */
export class UndoConflictError extends Error {
  /** The entry whose item changed. */
  readonly entry: UndoEntry;

  constructor(entry: UndoEntry, options?: ErrorOptions) {
    super(`The undo of ${entry.collection}/${entry.id} is refused: the item changed after the recorded change`, options);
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
 * @throws TypeError when the item holds a function, a symbol or a cycle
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

/**
 * The newest entry first, by the sequence number of the log. The clock does not decide, because it can step back.
 *
 * An entry without `before` is of an older version, whose numbers started again with each log object. Such an entry
 * comes after each newer entry, and keeps its old order: by time, then by number.
 */
function newestFirst(a: UndoEntry, b: UndoEntry): number {
  const numbered = a.before !== undefined;
  if (numbered !== (b.before !== undefined)) return numbered ? -1 : 1;
  if (!numbered) return b.at - a.at || b.seq - a.seq;
  // Two log objects over one storage can give the same number
  return b.seq - a.seq || b.at - a.at || (a.key < b.key ? 1 : -1);
}

/** The address of the item of an entry, as one string. */
function addressOf(entry: UndoEntry): string {
  return JSON.stringify([entry.collection, entry.id]);
}

/**
 * The entries that one undo takes: the newest entry, and the entries of its group. The step stops at an entry of the
 * group whose item also has a newer change outside the group. That change must go first, and the next undo takes it.
 */
function newestStep(entries: readonly UndoEntry[]): UndoEntry[] {
  const top = entries[0];
  if (top === undefined) return [];
  if (top.group === undefined) return [top];
  const step: UndoEntry[] = [];
  const outside = new Set<string>();
  for (const entry of entries) {
    const address = addressOf(entry);
    if (entry.group !== top.group) outside.add(address);
    else if (outside.has(address)) break;
    else step.push(entry);
  }
  return step;
}

/**
 * The number of entries to keep, the newest first: the most entries up to the cap that cut no group in two. When the
 * newest entries of the log have no such place up to the cap, the log keeps more entries, up to the first place.
 */
function keptCount(entries: readonly UndoEntry[], cap: number): number {
  if (entries.length <= cap) return entries.length;
  const last = new Map<string, number>();
  for (const [i, { group }] of entries.entries()) if (group !== undefined) last.set(group, i);
  let kept = 0;
  let reach = 0;
  for (const [i, { group }] of entries.entries()) {
    if (i >= cap && kept > 0) break;
    reach = Math.max(reach, group === undefined ? i : last.get(group)!);
    if (reach === i) kept = i + 1;
  }
  return kept;
}

/** One item of an undo: its value now, and its value after the undo. */
interface UndoItem {
  readonly storage: CollectionStorage<unknown>;
  /** The newest entry of the item in the step. */
  readonly entry: UndoEntry;
  /** The item that the undo read. */
  readonly current: unknown;
  /** The item after the undo of its entries. */
  value: unknown;
  /** The inverse patch, when the item has one entry with a patch. */
  patch: StoragePatchOperations | undefined;
  /** True when the item already has its undone value: an earlier undo wrote it, and then failed. */
  readonly done: boolean;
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
 * The calls of one log object run one after the other, in the order of the calls. Thus two undos at the same time undo
 * two changes. A storage of `storageOf` must not wait for a call of the same log in its own write.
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
  readonly #entries: CollectionStorage<UndoEntry>;
  readonly #storageOf: (collection: string) => CollectionStorage<unknown> | undefined;
  readonly #cap: number;
  readonly #now: () => number;
  readonly #keepAfter: boolean;
  readonly #versionOf: NonNullable<UndoLogOptions["versionOf"]>;
  #seq = 0;
  /** The end of the last call of the log. It does not reject. */
  #turn: Promise<unknown> = Promise.resolve();

  /**
   * @param entries - The storage of the entries of the log
   * @param storageOf - The storage of each collection that the log can undo
   * @param options - The cap, the clock, the versions and the option `keepAfter`
   */
  constructor(
    entries: CollectionStorage<UndoEntry>,
    storageOf: (collection: string) => CollectionStorage<unknown> | undefined,
    options: UndoLogOptions = {},
  ) {
    this.#entries = entries;
    this.#storageOf = storageOf;
    this.#cap = Math.max(1, Math.floor(options.cap ?? 50));
    this.#now = options.now ?? Date.now;
    this.#keepAfter = options.keepAfter ?? false;
    this.#versionOf = options.versionOf ?? (() => undefined);
  }

  /** This method starts the work after the earlier calls of the log. */
  #inTurn<T>(work: () => Promise<T>): Promise<T> {
    const result = this.#turn.then(work);
    this.#turn = result.catch(() => undefined);
    return result;
  }

  /**
   * This method records one change, and gives its entry. It keeps the inverse patch of the change
   * when one exists, or else the whole item before the change, and the fingerprint of the item
   * after the change. Then it removes the oldest entries past the cap, and cuts no group in two.
   *
   * @throws TypeError when `applyPatch` refuses the patch of the change
   */
  async record(change: UndoChange): Promise<UndoEntry> {
    // The values of the change as they are at the call: the caller can change them while the call waits for its turn
    const at = this.#now();
    const after = "after" in change || change.patch === undefined ? change.after : applyPatch(change.before, change.patch);
    let inverse = change.patch === undefined ? undefined : inversePatch(change.before, change.patch);
    let undone = change.before;
    if (inverse !== undefined) {
      try {
        undone = applyPatch(after, inverse);
      } catch {
        // The item of the storage has another shape than the patched item: keep the whole item
        inverse = undefined;
      }
    }
    const entry = {
      collection: change.collection,
      id: change.id,
      ...(inverse === undefined ? { item: change.before ?? null } : { inverse }),
      after: fingerprintOf(after),
      before: fingerprintOf(undone),
      ...(this.#keepAfter ? { afterValues: inverse === undefined || !isRecord(after) ? (after ?? null) : touchedValues(after, change.patch!) } : {}),
      ...(change.group === undefined ? {} : { group: change.group }),
      at,
    };
    return this.#inTurn(() => this.#append(entry));
  }

  /** This method writes an entry with the next number of the log, and then removes the oldest entries past the cap. */
  async #append(fields: Omit<UndoEntry, "key" | "seq">): Promise<UndoEntry> {
    const stored = await this.#entries.getAll();
    const seq = stored.reduce((most, e) => Math.max(most, e.seq), this.#seq) + 1;
    this.#seq = seq;
    const entry: UndoEntry = { key: `undo_${fields.at}_${seq}_${Math.random().toString(36).slice(2, 8)}`, ...fields, seq };
    await this.#entries.set(entry.key, entry);
    const all = [...stored, entry].sort(newestFirst);
    const old = all.slice(keptCount(all, this.#cap)).map((e) => e.key);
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
   * entries stay in the log. Use `discard()` to remove them.
   *
   * - When a write fails, the entries stay. The next undo does not write again the items that already have their undone
   *   value, and it writes the others.
   * - When an item of the group also has a newer change outside the group, the undo stops before that entry. The next
   *   undo takes the change outside the group.
   * - With the option `versionOf`, a write of another person between the check and the write is a conflict. Without it,
   *   an item with one inverse patch gets that patch, so a parallel change of another field stays. Each other item gets
   *   a `set` or a `delete` of the whole item, which replaces a parallel change.
   *
   * @throws UndoConflictError when an item changed after its recorded change
   * @throws Error when the log has no storage for a collection
   */
  async undo(): Promise<UndoEntry[]> {
    return this.#inTurn(() => this.#undoStep());
  }

  /**
   * This method removes the entries that the next `undo()` takes, and gives them. It changes no item. Use it after an
   * `UndoConflictError`: then the next undo takes the change before them. An empty list means that the log is empty.
   */
  async discard(): Promise<UndoEntry[]> {
    return this.#inTurn(async () => {
      const step = newestStep(await this.entries());
      if (step.length > 0) await this.#entries.deleteBatch(step.map((e) => e.key));
      return step;
    });
  }

  /** The undo of the newest step, in the turn of the call. */
  async #undoStep(): Promise<UndoEntry[]> {
    const step = newestStep(await this.entries());
    if (step.length === 0) return step;
    for (const item of await this.#read(step)) if (!item.done) await this.#write(item);
    await this.#entries.deleteBatch(step.map((e) => e.key));
    return step;
  }

  /** This method reads and checks each item of a step, and gives its value after the undo of its entries. */
  async #read(step: readonly UndoEntry[]): Promise<Iterable<UndoItem>> {
    // The step is the newest first, so the last entry of an address holds the item before the whole step
    const undone = new Map(step.map((entry) => [addressOf(entry), entry.before]));
    const items = new Map<string, UndoItem>();
    for (const entry of step) {
      const address = addressOf(entry);
      let item = items.get(address);
      if (item === undefined) {
        const storage = this.#storageOf(entry.collection);
        if (storage === undefined) throw new Error(`The undo log has no storage for the collection ${entry.collection}`);
        const current = await storage.get(entry.id);
        const now = fingerprintOf(current);
        item = { storage, entry, current, value: current, patch: entry.inverse, done: now !== entry.after && now === undone.get(address) };
        items.set(address, item);
      } else item.patch = undefined;
      if (item.done) continue;
      if (fingerprintOf(item.value) !== entry.after) throw new UndoConflictError(entry);
      item.value = entry.inverse === undefined ? (entry.item ?? undefined) : applyPatch(item.value, entry.inverse);
    }
    return items.values();
  }

  /** This method writes one item of an undo, with one write. */
  async #write({ storage, entry, current, value, patch }: UndoItem): Promise<void> {
    // A missing item has the expected version null. A stored null has no version.
    const versionOf = this.#versionOf(entry.collection);
    const version = versionOf === undefined || current === null ? undefined : current === undefined ? null : versionOf(current);
    const options = version === undefined ? undefined : { expectedVersion: version };
    try {
      if (value === undefined || value === null) await storage.delete(entry.id, options);
      else if (options === undefined && patch !== undefined && storage.patch !== undefined) {
        // The storage gives undefined when another writer removed the item after the check
        if ((await storage.patch(entry.id, patch)) === undefined) throw new UndoConflictError(entry);
      } else await storage.set(entry.id, value, options);
    } catch (error) {
      if (versionConflictsOf(error) === undefined) throw error;
      throw new UndoConflictError(entry, { cause: error });
    }
  }
}
