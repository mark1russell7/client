/**
 * The family of the key stores. A store gives small records of text through `KeyRecords`. This layer does the form of a
 * value, the error of a conflict, the time limits and the count. Thus an adapter has only the calls of its product. The
 * family of the file stores keeps its index in the same records.
 */

import { isBroken } from "../contract/order.js";
import { conflictOf, type EntryListener, type NamedKeyEntry, type StopFeed, type StoreKeySpace, type StorePage } from "../contract/key-space.js";

/** One text of a store with its version. */
export interface StoredText {
  readonly text: string;
  readonly version: string;
}

/** One text with its name. */
export interface NamedText extends StoredText {
  readonly name: string;
}

/** The options of a write of a text. */
export interface TextOptions {
  /** The time in milliseconds after which the text goes. It is a whole number of 1 or more. */
  readonly ms?: number | undefined;
  /** The version that the store must have, or `null` for no text. The store tests it and writes in one step. */
  readonly expected?: string | null | undefined;
}

/** The records of text of one container in a store. An adapter of a key store is an object of this form. */
export interface KeyRecords {
  read(name: string): Promise<StoredText | undefined>;
  /**
   * This method writes a text, or removes it when `text` is `undefined`.
   *
   * @returns `true` when a text was written or removed, `false` for a remove of nothing, and `conflict` when the store does
   *   not have the expected version. Then nothing changes.
   */
  write(name: string, text: string | undefined, options: TextOptions): Promise<boolean | "conflict">;
  /** This method gives a page of texts, in the order of `compareNames`. The default reads the text of each name of `names`. */
  page?(page: StorePage): Promise<readonly NamedText[]>;
  /** This method gives a page of names, in the same order. The default is the names of `page`. */
  names?(page: StorePage): Promise<readonly string[]>;
  /** This method adds to a number in one step. The default reads the text and writes it with its version. */
  add?(name: string, by: number, ms: number | undefined): Promise<number | undefined>;
  /** This method tells each change of the records. */
  observe?(listener: EntryListener): Promise<StopFeed>;
}

/** The most turns of a step that a different writer stops. In each turn that fails, a different writer has a success. */
const TURNS = 100;

/**
 * This function does a step again until no other writer changes the record between its read and its write.
 *
 * @throws VersionConflictError when the step does not end in many turns
 */
export async function untilDone<T>(name: string, step: () => Promise<T | "conflict">): Promise<T> {
  for (let turn = 0; turn < TURNS; turn += 1) {
    const result = await step();
    if (result !== "conflict") return result;
  }
  throw conflictOf(name, null, undefined);
}

/** The most reads of a page at one time. A server refuses a client with too many requests. */
const READS = 64;

/**
 * This function gives the method `page` of the records. A store that lists names only gets one read for each name. A name
 * that goes between the list and its read is not in the page, and the page takes the next name.
 */
export function pageMethod(records: Pick<KeyRecords, "read" | "page" | "names">): KeyRecords["page"] {
  const { names } = records;
  if (names === undefined || records.page !== undefined) return records.page?.bind(records);
  return async ({ prefix, after, limit }) => {
    const found: NamedText[] = [];
    for (let last = after; ; ) {
      const wanted = limit - found.length;
      const next = await names.call(records, { prefix, after: last, limit: wanted });
      for (let at = 0; at < next.length; at += READS) {
        const some = next.slice(at, at + READS);
        const texts = await Promise.all(some.map((name) => records.read(name)));
        texts.forEach((one, n) => one !== undefined && found.push({ name: some[n]!, ...one }));
      }
      if (next.length < wanted || found.length === limit) return found;
      last = next.at(-1)!;
    }
  };
}

/** This function reads the text of a store as a value. A text that is not JSON is a string: a different program wrote it. */
export function valueOfText(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/**
 * This function gives the text of a value: a string as it is, and each other value as JSON. A string that reads as JSON
 * gets quotes, and a string with a half of a character too, because it has no UTF-8 form.
 */
export function textOfValue(value: unknown): string {
  if (typeof value === "string" && !isBroken(value) && valueOfText(value) === value) return value;
  const text = JSON.stringify(value) as string | undefined;
  if (text === undefined) throw new TypeError("The value of a key has no JSON form");
  return text;
}

/** This function gives a time limit in milliseconds for a store. */
const limitOf = (seconds: number | undefined): { readonly ms?: number } => (seconds === undefined ? {} : { ms: Math.max(1, Math.ceil(seconds * 1000)) });

/** This function makes the keys of a container from the records of a store. */
export function keyFamily(records: KeyRecords): StoreKeySpace {
  const get: StoreKeySpace["get"] = async (key) => {
    const found = await records.read(key);
    return found && { value: valueOfText(found.text), version: found.version };
  };
  /** This function writes a text with its precondition, and makes the error of a conflict from the current value. */
  const write = async (key: string, text: string | undefined, options: TextOptions): Promise<boolean> => {
    const done = await records.write(key, text, options);
    if (done === "conflict") throw conflictOf(key, options.expected!, await get(key));
    return done;
  };
  const { names, observe } = records;
  const page = pageMethod(records);
  const entries = async (own: StorePage): Promise<readonly NamedKeyEntry[]> => (await page!(own)).map(({ name, text, version }) => ({ key: name, value: valueOfText(text), version }));
  return {
    get,
    set: async (key, value, { seconds, expectedVersion }) => void (await write(key, textOfValue(value), { ...limitOf(seconds), expected: expectedVersion })),
    delete: (key, { expectedVersion }) => write(key, undefined, { expected: expectedVersion }),
    ...(page && { entries, keys: names === undefined ? async (own: StorePage) => (await entries(own)).map(({ key }) => key) : names.bind(records) }),
    add: async (key, by, { seconds }) => {
      const { ms } = limitOf(seconds);
      if (records.add !== undefined) return records.add(key, by, ms);
      return untilDone(key, async () => {
        const found = await get(key);
        const old = found === undefined ? 0 : found.value;
        if (typeof old !== "number") return undefined;
        const done = await records.write(key, textOfValue(old + by), { ms, expected: found?.version ?? null });
        return done === "conflict" ? done : old + by;
      });
    },
    ...(observe && { observe: observe.bind(records) }),
  };
}
