/** Random forms of document containers and random documents for them. fast-check draws a plan, and the functions make the records from it. */

import fc from "fast-check";
import type { Catalog, FieldRecord, IndexRecord, KeyRecord, RuleRecord, ValueType } from "../src/catalog/index.js";
import type { DocumentValue } from "../src/contract/index.js";
import { documentForms, type DocumentField, type DocumentForm } from "../src/document/form.js";

/** The id of the container of each random catalog. */
export const DOCS = "ctr-docs000000";

/** A catalog with one document container. */
export const documentCatalog = (more: Partial<Catalog> = {}, settings: object = {}): Catalog => ({
  workspace: "docs",
  tables: [],
  columns: [],
  links: [],
  containers: [{ id: DOCS, shape: "document", name: "docs", title: "Docs", stored: "docs", ...settings }],
  ...more,
});

/** This function makes a field of the container from its path of ids. The stored name is the id with no prefix. */
export const fieldRecord = (id: string, value: ValueType, more: Partial<FieldRecord> = {}): FieldRecord => ({ id: `fld-${id.padEnd(10, "0")}`, container: DOCS, kind: "field", name: id, stored: id, value, order: 0, ...more });

export const formIn = (catalog: Catalog): DocumentForm => documentForms(catalog).get(DOCS)!;

interface FieldPlan {
  readonly type: number;
  readonly parent: number;
  readonly required: boolean;
  readonly dropped: boolean;
}
const VALUES: readonly ValueType[] = [
  { type: "string" },
  { type: "number" },
  { type: "integer" },
  { type: "boolean" },
  { type: "null" },
  {},
  { type: "object" },
  { type: "object" },
  { type: "array" },
  { type: "array", items: { type: "integer" } },
  { type: "array", items: { type: "object" } },
  { type: "array", items: { type: "array", items: { type: "object" } } },
];
/** Some rules of each type. The last ones have words that a store does not read. */
const RULES: readonly RuleRecord["schema"][] = [{ minimum: 1 }, { maxLength: 2 }, { enum: ["a", 1, true] }, { anyOf: [{ minimum: 2 }, { type: "string" }] }, { not: { maxItems: 1 } }, { items: { minimum: 0 } }, { multipleOf: 2 }, { pattern: "^a" }, { const: "a" }, { multipleOf: 0.5 }];

const holds = ({ value }: FieldRecord): boolean => JSON.stringify(value).includes("object");
const plans = fc.array(fc.record<FieldPlan>({ type: fc.nat(VALUES.length - 1), parent: fc.nat(9), required: fc.boolean(), dropped: fc.boolean() }), { maxLength: 7 });
const rulePlans = fc.array(fc.record({ field: fc.nat(9), rule: fc.nat(RULES.length - 1) }), { maxLength: 4 });

/** Random catalogs with one document container. Some of them have rules of single fields. */
export const documentCatalogs = (withRules: boolean): fc.Arbitrary<Catalog> =>
  fc.tuple(plans, withRules ? rulePlans : fc.constant([])).map(([fields, rules]) => {
    const made: FieldRecord[] = [];
    fields.forEach(({ type, parent, required, dropped }, n) => {
      const holders = [undefined, ...made.filter((one) => holds(one) && one.dropped === undefined)];
      const owner = holders[parent % holders.length];
      made.push(fieldRecord(`f${n}`, VALUES[type]!, { order: n, ...(owner === undefined ? {} : { parent: owner.id }), ...(required ? { required } : {}), ...(dropped ? { dropped } : {}) }));
    });
    const live = made.filter((one) => one.dropped === undefined);
    const own = live.length === 0 ? [] : rules.map(({ field, rule }, n): RuleRecord => ({ id: `rul-${String(n).padStart(10, "0")}`, container: DOCS, name: `rule${n}`, field: live[field % live.length]!.id, schema: RULES[rule]! }));
    return documentCatalog({ fields: made, rules: own });
  });

const scalar = fc.constantFrom<unknown>("", "a", "abc", 0, 1, 2, 2.5, -1, true, false, null);
const anyValue: fc.Arbitrary<unknown> = fc.oneof({ weight: 6, arbitrary: scalar }, fc.array(scalar, { maxLength: 3 }), fc.dictionary(fc.constantFrom("f0", "f1", "x"), scalar, { maxKeys: 2 }));

/** This function gives an arbitrary of one value of a type, with its nested fields. */
function valueOf({ type, items }: ValueType, fields: readonly DocumentField[]): fc.Arbitrary<unknown> {
  if (type === "string") return fc.constantFrom("a", "abc", "");
  if (type === "number") return fc.constantFrom(0, 1, 2.5, -3);
  if (type === "integer") return fc.constantFrom(0, 1, 2, -3);
  if (type === "boolean") return fc.boolean();
  if (type === "null") return fc.constant(null);
  if (type === "object") return levelOf(fields, 0);
  if (type === "array") return fc.array(items === undefined ? scalar : valueOf(items, fields), { maxLength: 3 });
  return anyValue;
}

/** This function gives an arbitrary of the values of a level. The number is the percentage of the values of any type. */
function levelOf(fields: readonly DocumentField[], wrong: number): fc.Arbitrary<Record<string, unknown>> {
  if (fields.length === 0) return fc.dictionary(fc.constantFrom("x", "y"), anyValue, { maxKeys: 2 });
  const entries = fields.map(({ stored, value, fields: nested = [], required }) => fc.oneof({ weight: 100 - wrong, arbitrary: valueOf(value, nested) }, { weight: wrong, arbitrary: anyValue }, { weight: required ? 0 : 20, arbitrary: fc.constant(undefined) }).map((one) => [stored, one] as const));
  return fc.tuple(...entries).map((all) => Object.fromEntries(all.filter(([, value]) => value !== undefined)));
}

/** Documents of a form. Most values have their types, and some do not. */
export const documentsFor = (form: DocumentForm, wrong = 8): fc.Arbitrary<DocumentValue> =>
  fc.oneof({ weight: 9, arbitrary: levelOf(form.fields, wrong) }, fc.tuple(levelOf(form.fields, 0), scalar).map(([values, other]) => ({ ...values, other })));

/** The parts of a container with nested fields, for the examples. */
export const NESTED: { readonly fields: readonly FieldRecord[]; readonly keys: readonly KeyRecord[]; readonly indexes: readonly IndexRecord[] } = {
  fields: [
    fieldRecord("title", { type: "string" }, { required: true }),
    fieldRecord("buyer", { type: "object" }),
    fieldRecord("mail", { type: "string" }, { parent: "fld-buyer00000" }),
    fieldRecord("active", { type: "boolean" }, { parent: "fld-buyer00000" }),
    fieldRecord("lines", { type: "array", items: { type: "object" } }),
    fieldRecord("sku", { type: "string" }, { parent: "fld-lines00000" }),
    fieldRecord("n", { type: "integer" }, { parent: "fld-lines00000" }),
    fieldRecord("tags", { type: "array", items: { type: "string" } }),
    fieldRecord("day", { type: "string", format: "date" }),
    fieldRecord("free", {}),
  ],
  keys: [{ id: "key-buyer00000", container: DOCS, name: "buyer", fields: ["fld-mail000000", "fld-active0000"] }],
  indexes: [
    { id: "idx-lines00000", container: DOCS, name: "lines", fields: ["fld-sku0000000", "fld-n000000000"], kind: "value" },
    { id: "idx-words00000", container: DOCS, name: "words", fields: ["fld-title00000", "fld-tags000000"], kind: "text" },
  ],
};

/** A container with an index of the words and no index on a field. The memory adapter keeps it. */
export const WORDS = documentCatalog({ fields: NESTED.fields, indexes: NESTED.indexes.filter(({ kind }) => kind === "text") });
