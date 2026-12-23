/** The mapping between documents and tables: its data, its choices, its stated cases, and the property of the round trip. */

import { mulberry32 } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkCatalog } from "../catalog/check.js";
import type { Catalog } from "../catalog/index.js";
import { DOCS, documentCatalog, documentCatalogs, documentsFor, fieldRecord, formIn, NESTED } from "../../test/documents.js";
import { documentMapping, MAPPING_CASES, MAPPING_CHOICES, MAPPING_COLUMNS, mappingRecords, withMappedTables, type DocumentMapping, type MappingChoice } from "./mapping.js";
import { documentOfRows, MappedRowsError, rowsOfDocument, type MappedRows } from "./table-rows.js";

const SEED = 1222;
const CATALOG = documentCatalog(NESTED);

/** This function gives a mapping, or stops the test with its problems. */
function mappingOf(catalog: Catalog, choices: Readonly<Record<string, MappingChoice>> = {}): DocumentMapping {
  const answer = documentMapping(catalog, DOCS, choices);
  if (!answer.ok) throw new Error(answer.problems.join(". "));
  return answer.mapping;
}

/** This function gives a mapping of a random catalog with random choices. A field that cannot have its choice keeps the default. */
function withChoices(catalog: Catalog, seed: number): DocumentMapping {
  const random = mulberry32(seed);
  const choices: Record<string, MappingChoice> = {};
  for (const id of Object.keys(mappingOf(catalog).choices)) {
    const choice = MAPPING_CHOICES[Math.floor(random() * MAPPING_CHOICES.length)]!;
    if (documentMapping(catalog, DOCS, { ...choices, [id]: choice }).ok) choices[id] = choice;
  }
  return mappingOf(catalog, choices);
}

/** This function gives the rows in a different order, as a store can give them. */
const turned = (tables: readonly MappedRows[]): MappedRows[] => tables.map(({ table, rows }) => ({ table, rows: rows.toReversed() })).reverse();

/** A document of a catalog, with the mapping of random choices. */
const cases = documentCatalogs(false).chain((catalog) => fc.record({ mapping: fc.integer().map((seed) => withChoices(catalog, seed)), document: documentsFor(formIn(catalog), 25) }));

describe("documentMapping", () => {
  it("gives columns for an object, a child table for a list, and a JSON column for a field with no type", () => {
    const mapping = mappingOf(CATALOG);
    expect(JSON.parse(JSON.stringify(mapping))).toEqual(mapping);
    expect(mapping.tables.map(({ name, path, columns }) => [name, path, columns.map((column) => [column.name, column.path, column.type])])).toEqual([
      ["docs-rows", [], [["title", ["title"], "text"], ["buyer_mail", ["buyer", "mail"], "text"], ["buyer_active", ["buyer", "active"], "yes-no"], ["day", ["day"], "text"], ["free", ["free"], "json"]]],
      ["docs-rows-lines", ["lines"], [["sku", ["sku"], "text"], ["n", ["n"], "number"]]],
      ["docs-rows-tags", ["tags"], [["value", [], "text"]]],
    ]);
    expect(mapping.notes).toEqual([{ case: "two-types", record: "fld-free000000" }]);
    expect(mapping.keys).toEqual([{ id: "key-buyer00000", name: "buyer", columns: mapping.tables[0]!.columns.slice(1, 3).map(({ id }) => id) }]);
  });

  it("changes the choice of one field, and keeps the ids and the stored names of the others", () => {
    const [before, after] = [mappingOf(CATALOG), mappingOf(CATALOG, { "fld-lines00000": "json", "fld-buyer00000": "json" })];
    expect(after.tables.map(({ name }) => name)).toEqual(["docs-rows", "docs-rows-tags"]);
    expect(after.tables[1]).toEqual(before.tables[2]);
    expect(after.tables[0]!.columns.filter(({ type }) => type === "json").map(({ field }) => field)).toEqual(["fld-buyer00000", "fld-lines00000", "fld-free000000"]);
    expect(after.notes).toContainEqual({ case: "json-choice", record: "fld-lines00000" });
    expect(after.notes).toContainEqual({ case: "key", record: "key-buyer00000" });
    // The choices of a mapping are good input again, so a person can change one of them.
    expect(mappingOf(CATALOG, after.choices)).toEqual(after);
    expect(mappingOf(CATALOG, { ...after.choices, "fld-lines00000": "table", "fld-buyer00000": "columns" })).toEqual(before);
  });

  it("gives the same tables in the store after a rename", () => {
    const renamed = mappingOf(documentCatalog({ ...NESTED, fields: NESTED.fields.map((field) => ({ ...field, name: `new ${field.name}` })) }));
    const stored = (mapping: DocumentMapping) => mapping.tables.map(({ id, columns }) => [id, columns.map((column) => [column.id, column.stored])]);
    expect(stored(renamed)).toEqual(stored(mappingOf(CATALOG)));
    expect(renamed.tables[1]!.name).toBe("docs-rows-new-lines");
  });

  it("states each case that the tables do not hold", () => {
    const fields = [
      fieldRecord("a", { type: "object" }),
      fieldRecord("b", { type: "array", items: { type: "array", items: { type: "string" } } }),
      fieldRecord("c", { type: "array" }),
      fieldRecord("d", { type: "null" }),
      fieldRecord("e", { type: "string" }, { dropped: true }),
      fieldRecord("f", {}),
      fieldRecord("g", { type: "array", items: { type: "string" } }),
      fieldRecord("h", { type: "string" }),
    ];
    const catalog = documentCatalog(
      { fields, keys: [{ id: "key-h000000000", container: DOCS, name: "h", fields: ["fld-h000000000"] }], rules: [{ id: "rul-h000000000", container: DOCS, name: "short", field: "fld-h000000000", schema: { maxLength: 2 } }] },
      { timeLimit: { seconds: 5 } },
    );
    const { notes } = mappingOf(catalog, { "fld-g000000000": "json", "fld-h000000000": "json" });
    expect(new Set(notes.map((note) => note.case))).toEqual(new Set(Object.keys(MAPPING_CASES)));
    expect(notes.find((note) => note.case === "end")).toEqual({ case: "end" });
  });

  it("refuses a choice that a field cannot have, an unknown field and an unknown container", () => {
    expect(documentMapping(CATALOG, DOCS, { "fld-title00000": "table", "fld-lines00000": "columns", "fld-other00000": "json" })).toEqual({
      ok: false,
      problems: [
        "The field fld-title00000 cannot have the choice table. It can have: column, json",
        "The field fld-lines00000 cannot have the choice columns. It can have: table, json",
        `The container ${DOCS} has no live field fld-other00000 with a value`,
      ],
    });
    expect(documentMapping(CATALOG, "ctr-other00000")).toEqual({ ok: false, problems: ["The catalog has no live container of documents ctr-other00000"] });
  });

  it("gives a name of its own to each column and table, also for two fields with one name in small letters", () => {
    const fields = [fieldRecord("a", { type: "string" }, { name: "Rest" }), fieldRecord("b", { type: "string" }, { name: "é" }), fieldRecord("c", { type: "string" }, { name: "x" }), fieldRecord("d", { type: "string" }, { name: "to be" })];
    const names = mappingOf(documentCatalog({ fields })).tables[0]!.columns.map(({ name }) => name);
    expect(names).toEqual([expect.stringMatching(/^rest_[0-9a-f]{8}$/), "x", expect.stringMatching(/^x_[0-9a-f]{8}$/), "to_be"]);
  });

  it("gives records that follow each rule of a catalog, for random containers and choices", () => {
    fc.assert(
      fc.property(documentCatalogs(true), fc.integer(), (catalog, seed) => {
        expect(checkCatalog(withMappedTables(catalog, withChoices(catalog, seed))).problems).toEqual([]);
      }),
      { seed: SEED, numRuns: 150 },
    );
  });

  it("gives a link with the delete rule cascade for each list, and a second one for a list in a list", () => {
    const catalog = documentCatalog({ fields: [fieldRecord("a", { type: "array", items: { type: "object" } }), fieldRecord("b", { type: "array", items: { type: "integer" } }, { parent: "fld-a000000000" })] });
    const { links, columns } = mappingRecords(mappingOf(catalog));
    expect(links.map(({ cardinality, onDelete }) => [cardinality, onDelete])).toEqual(Array.from({ length: 3 }, () => ["one-to-many", "cascade"]));
    expect(columns.filter(({ type }) => type === "ref").map(({ stored }) => stored)).toEqual([MAPPING_COLUMNS.document, MAPPING_COLUMNS.document, MAPPING_COLUMNS.parent]);
  });
});

describe("the rows of a document", () => {
  const document = { title: "one", buyer: { mail: "a@x" }, lines: [{ sku: "s", n: 2 }, {}, { sku: "t" }], tags: ["b", "a", "b"], day: null, free: { a: [1] } };

  it("have a row for each item with its place, and the values with no cell in the cell of the rest", () => {
    const mapping = mappingOf(CATALOG);
    const { tables, aside } = rowsOfDocument(mapping, "d1", document);
    expect(tables.map(({ rows }) => rows.map(({ id }) => id))).toEqual([["d1"], ["0:d1", "1:d1", "2:d1"], ["0:d1", "1:d1", "2:d1"]]);
    expect(tables[2]!.rows.map(({ values }) => [values[MAPPING_COLUMNS.document], values[MAPPING_COLUMNS.place], values[mapping.tables[2]!.columns[0]!.stored]])).toEqual([["d1", 0, "b"], ["d1", 1, "a"], ["d1", 2, "b"]]);
    expect(aside).toEqual([
      { table: mapping.tables[1]!.id, row: "1:d1", path: [], reason: "empty" },
      { table: mapping.tables[0]!.id, row: "d1", path: ["day"], reason: "empty" },
    ]);
    expect(documentOfRows(mapping, turned(tables))).toEqual(document);
  });

  it("keep a value of a second type and a value with no field, and state each one", () => {
    const mapping = mappingOf(CATALOG);
    const odd = { title: 5, lines: "none", tags: ["a", 1, null], buyer: { mail: "m", other: [] }, more: { deep: true } };
    const { tables, aside } = rowsOfDocument(mapping, "d1", odd);
    expect(aside.map(({ path, reason }) => [path, reason])).toEqual([
      [["title"], "type"],
      [["lines"], "type"],
      [[], "type"],
      [[], "empty"],
      [["buyer", "other"], "no-column"],
      [["more"], "no-column"],
    ]);
    expect(documentOfRows(mapping, tables)).toEqual(odd);
  });

  it("keep a name that is a word of JavaScript as a plain name", () => {
    const odd = JSON.parse('{ "__proto__": { "a": 1 }, "constructor": 2 }') as Record<string, unknown>;
    const mapping = mappingOf(CATALOG);
    const back = documentOfRows(mapping, rowsOfDocument(mapping, "d", odd).tables)!;
    expect(JSON.stringify(back)).toBe(JSON.stringify(odd));
    expect(Object.getPrototypeOf(back)).toBe(Object.prototype);
  });

  it("give each random document again with no loss, for random containers, choices and orders of the rows", () => {
    const seen = new Set<string>();
    fc.assert(
      fc.property(cases, ({ mapping, document: one }) => {
        const { tables, aside } = rowsOfDocument(mapping, "d1", one);
        aside.forEach(({ reason }) => seen.add(reason));
        if (tables.length > 2 && tables.some(({ rows }) => rows.length > 1)) seen.add("lists");
        // The rows go through JSON text, as a store keeps them.
        expect(documentOfRows(mapping, turned(JSON.parse(JSON.stringify(tables)) as MappedRows[]))).toEqual(one);
      }),
      { seed: SEED, numRuns: 1000 },
    );
    expect(seen).toEqual(new Set(["empty", "type", "no-column", "lists"]));
  });

  it("find a planted loss of the order of a list, and a planted loss of a value", () => {
    const mapping = mappingOf(CATALOG);
    const { tables } = rowsOfDocument(mapping, "d1", document);
    const planted = (change: (values: Record<string, unknown>, place: number) => Record<string, unknown>) => tables.map(({ table, rows }) => ({ table, rows: rows.map((row, place) => ({ ...row, values: change({ ...row.values }, place) })) }));
    expect(() => documentOfRows(mapping, planted((values, place) => (MAPPING_COLUMNS.place in values ? { ...values, [MAPPING_COLUMNS.place]: -place } : values)))).toThrow(MappedRowsError);
    expect(() => documentOfRows(mapping, planted(({ [MAPPING_COLUMNS.rest]: _rest, ...values }) => values))).toThrow(MappedRowsError);
    expect(() => documentOfRows(mapping, tables.slice(0, 2))).toThrow(MappedRowsError);
  });

  it("give no document for no row, and refuse two rows of the table of the documents", () => {
    const mapping = mappingOf(CATALOG);
    const { tables } = rowsOfDocument(mapping, "d1", document);
    expect(documentOfRows(mapping, [])).toBeUndefined();
    expect(() => documentOfRows(mapping, [{ table: tables[0]!.table, rows: [...tables[0]!.rows, ...tables[0]!.rows] }])).toThrow("more than one row");
  });
});
