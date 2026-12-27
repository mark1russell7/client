/**
 * The names in a document. A store has the stored names of the fields, and a person sees the names of today.
 *
 * - `namedDocument` gives a stored document with the names of today. A dropped field and a hidden field are not in it.
 * - A value with no field in the definition keeps its stored name. A person who does not see each field of the level does not see it.
 * - `storedDocument` gives the document of a person with the stored names. A name with no field in the definition is a
 *   problem, with its path. Each value of the current document that the person does not see stays.
 * - In a list, such a value stays only when the list keeps its length, because an item has no id.
 * - A level with no field in the definition takes each name, so its value goes through as it is.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { isLive, type Catalog } from "../catalog/records.js";
import { recordsIn, type FieldRecord } from "../catalog/shapes.js";

/** The two catalogs of a document, and its container. */
export interface DocumentNames {
  /** The full catalog of the store. */
  readonly catalog: Catalog;
  /** The part that the person sees (`readablePart`). Without it, the person sees each live field. */
  readonly part?: Catalog | undefined;
  /** The id of the container. */
  readonly container: string;
}

/** The fields of one level of a document, as a person sees them. */
interface Level {
  /** The field of a stored name. A live field goes before a dropped field with the same stored name. */
  readonly byStored: ReadonlyMap<string, FieldRecord>;
  /** The fields that the person sees, by their names of today. */
  readonly byName: ReadonlyMap<string, FieldRecord>;
  /** This property tells if the definition has no live field here, so the level takes each name. */
  readonly isFree: boolean;
  /** This function tells if the person sees the value of a stored name. */
  readonly shows: (stored: string) => boolean;
}

/** This function gives the levels of the fields of a container. The key of a level is the field that holds it. */
function levelsOf({ catalog, part = catalog, container }: DocumentNames): (parent: string | undefined) => Level {
  const seen = new Set(recordsIn(part, "fields").filter(isLive).map(({ id }) => id));
  const levels = Map.groupBy(
    recordsIn(catalog, "fields").filter((one) => one.container === container),
    ({ parent }) => parent,
  );
  return (parent) => {
    const fields = levels.get(parent) ?? [];
    const live = fields.filter(isLive);
    const byStored = new Map([...fields.filter((one) => !isLive(one)), ...live].map((field) => [field.stored, field] as const));
    const byName = new Map(live.filter(({ id }) => seen.has(id)).map((field) => [field.name, field] as const));
    // A value with no field can be of any kind, so only a person who sees each field of the level sees it
    const seesAll = byName.size === live.length;
    const shows = (stored: string): boolean => {
      const field = byStored.get(stored);
      return field === undefined ? seesAll && !byName.has(stored) : seen.has(field.id);
    };
    return { byStored, byName, isFree: live.length === 0, shows };
  };
}

/** This function gives a stored document with the names that a person sees. */
export function namedDocument(names: DocumentNames, value: unknown): unknown {
  const levelOf = levelsOf(names);
  const named = (one: unknown, parent?: string): unknown => {
    if (Array.isArray(one)) return one.map((item) => named(item, parent));
    if (!isRecord(one)) return one;
    const { byStored, shows } = levelOf(parent);
    return Object.fromEntries(
      Object.entries(one).filter(([key]) => shows(key)).map(([key, item]) => {
        const field = byStored.get(key);
        return field === undefined ? [key, item] : [field.name, named(item, field.id)];
      }),
    );
  };
  return named(value);
}

/** The result of `storedDocument`: the value for the store, or the path of each name with no field and the words for a person. */
export type StoredDocument = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly unknown: readonly string[]; readonly problem: string };

/** This function gives the document of a person with the stored names. `current` is the document of the store. */
export function storedDocument(names: DocumentNames, value: unknown, current?: unknown): StoredDocument {
  const levelOf = levelsOf(names);
  const unknown: string[] = [];
  const stored = (one: unknown, old: unknown, path: readonly string[], parent?: string): unknown => {
    if (Array.isArray(one)) return one.map((item, n) => stored(item, Array.isArray(old) && old.length === one.length ? old[n] : undefined, [...path, String(n + 1)], parent));
    if (!isRecord(one)) return one;
    const { byName, isFree, shows } = levelOf(parent);
    const before = isRecord(old) ? old : {};
    const given = Object.entries(one).flatMap(([name, item]) => {
      const field = byName.get(name);
      if (field !== undefined) return [[field.stored, stored(item, Object.hasOwn(before, field.stored) ? before[field.stored] : undefined, [...path, name], field.id)] as const];
      // The person saw a value with no field, so it comes back with its stored name
      if (isFree || (Object.hasOwn(before, name) && shows(name))) return [[name, item] as const];
      unknown.push([...path, name].join("."));
      return [];
    });
    const kept = Object.entries(before).filter(([key]) => !shows(key));
    // A value that the person gives goes before a kept value with the same stored name
    return Object.fromEntries([...kept, ...given]);
  };
  const made = stored(value, current, []);
  if (unknown.length === 0) return { ok: true, value: made };
  return { ok: false, unknown, problem: `The definition has no field ${unknown.map((one) => `"${one}"`).join(", ")}. Add the field to the definition first.` };
}

/** One problem that a store found in a document. A problem of one field has the id of the field in `column`. */
export interface DocumentProblem {
  readonly column?: string | undefined;
  readonly problem: string;
}

/**
 * This function gives the words of the problems of a document. A problem of a field has the path of the field in the names of
 * today. A problem of a field that the person does not see has general words.
 */
export function problemText(part: Catalog, problems: readonly DocumentProblem[]): string {
  const fields = new Map(recordsIn(part, "fields").map((one) => [one.id, one] as const));
  const pathOf = ({ name, parent }: FieldRecord): string => (parent === undefined ? name : `${pathOf(fields.get(parent)!)}.${name}`);
  const words = problems.map(({ column, problem }) => {
    if (column === undefined) return problem;
    const field = fields.get(column);
    return field === undefined ? "the document breaks a rule of the store" : `the field "${pathOf(field)}": ${problem}`;
  });
  return [...new Set(words)].join(". ");
}
