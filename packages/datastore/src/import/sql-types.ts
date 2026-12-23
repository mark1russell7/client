/**
 * The type of a column of a catalog for a type of SQL. The words of the types are almost the same in each SQL product, so
 * each reader of the family uses this function.
 */

import { FILE_TYPE, REF_TYPE } from "../catalog/records.js";
import { valueOfColumn } from "../catalog/shapes.js";
import { OTHER_TYPES, type StoreField } from "./definitions.js";

/** The part of a field that comes from its type. */
export type SqlFieldType = Required<Pick<StoreField, "type" | "value" | "holds" | "declared">>;

/** The types that a store keeps as text. */
const TEXT_TYPES = ["text", "link", "date", REF_TYPE, FILE_TYPE, OTHER_TYPES];

/** The words of the types, each with the type of the column. The first line that agrees gives the type. */
const LINES: readonly { readonly words: RegExp; readonly type: string; readonly holds: readonly string[]; readonly format?: string }[] = [
  { words: /BOOL/, type: "yes-no", holds: [] },
  { words: /JSON/, type: "json", holds: [FILE_TYPE, OTHER_TYPES] },
  { words: /^DATE$/, type: "date", holds: ["text", "link"] },
  { words: /DATE|TIME/, type: "text", holds: TEXT_TYPES, format: "date-time" },
  { words: /BLOB|BYTEA|BINARY/, type: "binary", holds: [OTHER_TYPES] },
  // An interval is not an integer, also with the letters INT.
  { words: /INTERVAL|POINT/, type: "text", holds: TEXT_TYPES },
  { words: /INT|SERIAL/, type: "number", holds: ["yes-no", REF_TYPE] },
  { words: /REAL|FLOA|DOUB/, type: "number", holds: [] },
  { words: /NUMERIC|DEC|MONEY/, type: "number", holds: ["yes-no", REF_TYPE] },
  { words: /./, type: "text", holds: TEXT_TYPES },
];

/** This function gives the type of the column of a catalog for a type of SQL. A column with no type of SQL can hold each value. */
export function columnTypeOfSql(declared: string): SqlFieldType {
  const text = declared.trim().toUpperCase();
  const found = LINES.find(({ words }) => words.test(text));
  if (found === undefined) return { type: "any", value: {}, holds: ["number", "yes-no", ...TEXT_TYPES], declared };
  const value = valueOfColumn({ type: found.type });
  return { type: found.type, value: found.format === undefined ? value : { ...value, format: found.format }, holds: found.holds, declared };
}

/** The types of a column that have a meaning of their own. Each other type is `OTHER_TYPES` in `holds`. */
const NAMED_TYPES: ReadonlySet<string> = new Set(["text", "link", "date", "number", "yes-no", REF_TYPE, FILE_TYPE]);

/** This function tells if a column of a store can hold the cells of a type of a catalog. */
export function holdsType({ type, holds = [] }: StoreField, wanted: string): boolean {
  return type === wanted || holds.includes(wanted) || (holds.includes(OTHER_TYPES) && !NAMED_TYPES.has(wanted));
}
