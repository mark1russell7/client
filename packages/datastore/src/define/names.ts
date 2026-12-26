/**
 * The names in a document. A store has the stored names of the fields, and a person sees the names of today.
 *
 * - `namedDocument` gives a stored document with the names of today. A dropped field and a hidden field are not in it.
 * - `storedDocument` gives the document of a person with the stored names. A name with no field in the definition is a
 *   problem, with its path. A dropped or hidden value of the current document stays.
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

/** The fields of a container by the level that holds them, and the test of a field that the person sees. */
interface Levels {
  readonly of: (parent: string | undefined) => readonly FieldRecord[];
  readonly sees: (field: FieldRecord) => boolean;
}

/** This function gives the levels of the fields of a container. */
function levelsOf({ catalog, part = catalog, container }: DocumentNames): Levels {
  const seen = new Set(recordsIn(part, "fields").filter(isLive).map(({ id }) => id));
  const levels = Map.groupBy(
    recordsIn(catalog, "fields").filter((one) => one.container === container),
    ({ parent }) => parent,
  );
  return { of: (parent) => levels.get(parent) ?? [], sees: ({ id }) => seen.has(id) };
}

/** This function gives a stored document with the names that a person sees. */
export function namedDocument(names: DocumentNames, value: unknown): unknown {
  const levels = levelsOf(names);
  const named = (one: unknown, parent?: string): unknown => {
    if (Array.isArray(one)) return one.map((item) => named(item, parent));
    if (!isRecord(one)) return one;
    const fields = new Map(levels.of(parent).map((field) => [field.stored, field] as const));
    return Object.fromEntries(
      Object.entries(one).flatMap(([key, item]) => {
        const field = fields.get(key);
        if (field === undefined) return [[key, item] as const];
        return levels.sees(field) ? [[field.name, named(item, field.id)] as const] : [];
      }),
    );
  };
  return named(value);
}

/** The result of `storedDocument`: the value for the store, or the path of each name with no field and the words for a person. */
export type StoredDocument = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly unknown: readonly string[]; readonly problem: string };

/** This function gives the document of a person with the stored names. `current` is the document of the store. */
export function storedDocument(names: DocumentNames, value: unknown, current?: unknown): StoredDocument {
  const levels = levelsOf(names);
  const unknown: string[] = [];
  const stored = (one: unknown, old: unknown, path: readonly string[], parent?: string): unknown => {
    if (Array.isArray(one)) return one.map((item, n) => stored(item, Array.isArray(old) && old.length === one.length ? old[n] : undefined, [...path, String(n + 1)], parent));
    if (!isRecord(one)) return one;
    const fields = levels.of(parent);
    // A level with no live field takes each name.
    if (!fields.some(isLive)) return one;
    const seen = new Map(fields.filter(levels.sees).map((field) => [field.name, field] as const));
    const before = isRecord(old) ? old : {};
    const kept = fields.filter((field) => !levels.sees(field) && Object.hasOwn(before, field.stored)).map((field) => [field.stored, before[field.stored]] as const);
    const given = Object.entries(one).flatMap(([name, item]) => {
      const field = seen.get(name);
      if (field !== undefined) return [[field.stored, stored(item, before[field.stored], [...path, name], field.id)] as const];
      unknown.push([...path, name].join("."));
      return [];
    });
    return Object.fromEntries([...given, ...kept]);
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
