/** The form of a document container, the checks of a document, and the validator that a store holds. */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DOCS, documentCatalog, documentCatalogs, documentsFor, fieldRecord, formIn, NESTED } from "../../test/documents.js";
import { checkCatalog, type Catalog, type IndexRecord, type RuleRecord } from "../catalog/index.js";
import { testOf } from "../contract/schema.js";
import { documentProblems, isJson, keyText, timeAt } from "./check.js";
import { documentFormProblems, documentHistoryProblems, inBlocks, permitsAll } from "./form.js";
import { portableRule, validatorOf } from "./validator.js";

const rule = (id: string, schema: RuleRecord["schema"], field?: string): RuleRecord => ({ id: `rul-${id.padEnd(10, "0")}`, container: DOCS, name: id, schema, ...(field === undefined ? {} : { field }) });
const index = (fields: readonly string[], kind: IndexRecord["kind"] = "value"): IndexRecord => ({ id: `idx-${kind}000000`, container: DOCS, name: "index", fields, kind });
const words = (catalog: Catalog, value: unknown): string[] => documentProblems(formIn(catalog), value).map(({ problem }) => problem);

/** A pair of a catalog and a document for it. */
const pairs = (withRules: boolean, wrong?: number) => documentCatalogs(withRules).chain((catalog) => fc.tuple(fc.constant(catalog), documentsFor(formIn(catalog), wrong)));

describe("the validator of a store", () => {
  it("accepts each document that the core accepts, and it is strict: the two agree when the container has no rule", () => {
    const counts = { accepted: 0, refused: 0 };
    fc.assert(
      fc.property(pairs(false), ([catalog, value]) => {
        const isGood = words(catalog, value).length === 0;
        counts[isGood ? "accepted" : "refused"] += 1;
        expect(testOf(validatorOf(formIn(catalog)))(value)).toBe(isGood);
      }),
      { seed: seedOf("datastore: the validator and the core agree on the types"), numRuns: 1_000 },
    );
    // The inputs are of the two kinds, so the property is not empty.
    expect(Math.min(counts.accepted, counts.refused)).toBeGreaterThan(100);
  });

  it("never refuses a document that the core accepts with its rules, and it refuses some that the core refuses for a rule", () => {
    const counts = { accepted: 0, refused: 0 };
    fc.assert(
      fc.property(pairs(true, 0), ([catalog, value]) => {
        expect(checkCatalog(catalog).problems).toEqual([]);
        const isAccepted = testOf(validatorOf(formIn(catalog)))(value);
        if (words(catalog, value).length === 0) {
          counts.accepted += 1;
          expect(isAccepted).toBe(true);
        } else if (!isAccepted) counts.refused += 1;
      }),
      { seed: seedOf("datastore: the validator never refuses a good document"), numRuns: 1_000 },
    );
    expect(Math.min(counts.accepted, counts.refused)).toBeGreaterThan(100);
  });

  it("has the fields of the store, and keeps a rule that stores read in two ways with the core", () => {
    const fields = [fieldRecord("n", { type: "integer" }, { required: true }), fieldRecord("old", { type: "string" }, { dropped: true })];
    const rules = [rule("a", { minimum: 1, description: "at least one" }, "fld-n000000000"), rule("b", { pattern: "1" }, "fld-n000000000"), rule("c", { title: "no words" }, "fld-n000000000"), rule("d", { minProperties: 1 })];
    expect(validatorOf(formIn(documentCatalog({ fields, rules })), ["_id"])).toEqual({
      type: "object",
      required: ["n"],
      properties: { n: { type: "number", multipleOf: 1, allOf: [{ minimum: 1 }] }, old: {}, _id: {} },
      additionalProperties: false,
    });
    expect(validatorOf(formIn(documentCatalog()), ["_id"])).toEqual({ type: "object" });
  });

  it.each<[string, unknown, unknown]>([
    ["a list of plain rules", { anyOf: [{ minimum: 1 }, { type: "string" }] }, { anyOf: [{ minimum: 1 }, { type: "string" }] }],
    ["a list with a rule that is not portable", { allOf: [{ minimum: 1 }, { pattern: "a" }] }, undefined],
    ["a rule that is not permitted, with a portable part", { not: { items: { maxLength: 2 } } }, { not: { items: { maxLength: 2 } } }],
    ["a rule that is not permitted, with a part that is not portable", { not: { const: 1 } }, undefined],
    ["a whole multiple", { multipleOf: 3 }, { multipleOf: 3 }],
    ["a decimal multiple", { multipleOf: 0.1 }, undefined],
    ["the type integer", { type: "integer" }, undefined],
    ["two types", { type: ["string", "null"] }, undefined],
    ["a plain list of values", { enum: ["a", null, 1] }, { enum: ["a", null, 1] }],
    ["a list of objects", { enum: [{ a: 1 }] }, undefined],
    ["the schema true", true, undefined],
  ])("reads %s", (_name, schema, portable) => {
    expect(portableRule(schema)).toEqual(portable);
  });
});

describe("the check of a document", () => {
  const catalog = documentCatalog({ ...NESTED, rules: [rule("title", { minLength: 2 }, "fld-title00000"), rule("tags", { maxItems: 2 }, "fld-tags000000"), rule("needs", { dependentRequired: { "fld-day0000000": ["fld-tags000000"] } })] });
  const good = { title: "abc", buyer: { mail: "a@b", active: true }, lines: [{ sku: "x", n: 1 }], tags: ["a"], day: "2026-01-01", free: { "": [null] } };

  it("accepts a good catalog and a good document, and an empty value of a field that is not required", () => {
    expect([checkCatalog(catalog).problems, documentFormProblems(catalog), words(catalog, good)]).toEqual([[], [], []]);
    expect(words(catalog, { title: "abc", buyer: null, tags: null, day: null })).toEqual([]);
  });

  it.each<[string, unknown, string]>([
    ["a list", [], "the document is not an object of JSON values"],
    ["a text in the place of an object", { title: "abc", buyer: "a@b" }, "the value is not of the type object"],
    ["a date object", { title: new Date(0) }, "the document is not an object of JSON values"],
    ["a function", { title: () => 1 }, "the document is not an object of JSON values"],
    ["a number with no end", { title: "abc", free: Number.NaN }, "the document is not an object of JSON values"],
    ["a name with the sign NUL", { title: "abc", free: { "a\0": 1 } }, "the document is not an object of JSON values"],
    ["a name of the store", { title: "abc", _id: "x" }, "a name of the first level starts with _ or $. The store has its own fields and words with such names"],
    ["a name of an operator", { title: "abc", $set: "x" }, "a name of the first level starts with _ or $. The store has its own fields and words with such names"],
    ["an empty required value", { title: null }, "the value is missing, and the field is required"],
    ["a value with no field", { ...good, more: 1 }, "a value has no field in the catalog"],
    ["a nested value with no field", { ...good, lines: [{ more: 1 }] }, "a value has no field in the catalog"],
    ["a wrong type in a list", { ...good, lines: [{ n: 1.5 }] }, "the value is not of the type integer"],
    ["a short title", { ...good, title: "a" }, "the value breaks a rule"],
    ["a long list", { ...good, tags: ["a", "b", "c"] }, "the value breaks a rule"],
    ["a day with no tags", { title: "abc", day: "2026-01-01", tags: null }, "the document breaks a rule"],
  ])("refuses %s", (_name, value, problem) => {
    expect(words(catalog, value)).toContain(problem);
  });

  it("gives a rule of the full document the nested values by their ids, and no value of a dropped field", () => {
    const fields = [...NESTED.fields, fieldRecord("gone", { type: "string" }, { dropped: true })];
    const schema = { properties: { "fld-lines00000": { items: { required: ["fld-sku0000000"] } }, "fld-buyer00000": { minProperties: 1 } }, not: { required: ["fld-gone000000"] } };
    const nested = documentCatalog({ fields, rules: [rule("nested", schema)] });
    expect(words(nested, { title: "a", gone: 5, lines: [{ sku: "a" }], buyer: { mail: "a" } })).toEqual([]);
    expect(words(nested, { title: "a", lines: [{ n: 1 }] })).toEqual(["the document breaks a rule"]);
    expect(words(nested, { title: "a", buyer: { mail: null } })).toEqual(["the document breaks a rule"]);
    const free = documentCatalog({ rules: [rule("free", { maxProperties: 1 })] });
    expect([words(free, { a: 1 }), words(free, { a: 1, b: 2 })]).toEqual([[], ["the document breaks a rule"]]);
  });

  it("reads the time of a document: a day, a time with a zone, and no other text", () => {
    const { timeField } = formIn(documentCatalog({ fields: [fieldRecord("day", { type: "string" })] }, { timeField: "fld-day0000000" }));
    const read = (day: unknown): number | undefined => timeAt({ day }, timeField!);
    expect([read("1970-01-02"), read("1970-01-01T01:00+01:00"), read("1970-01-01T00:00:00.5Z"), read(null)]).toEqual([86_400_000, 0, 500, undefined]);
    for (const text of ["2026-02-30", "1970-01-01T00:00", "tomorrow", "2026-13-01T00:00Z"]) expect(read(text), text).toBeNaN();
  });

  it("needs the time of a container in the order of the time, and permits an empty start of a time limit", () => {
    const fields = [fieldRecord("day", { type: "string" })];
    const [ordered, limited] = [{ timeField: "fld-day0000000" }, { timeLimit: { seconds: 5, field: "fld-day0000000" } }].map((settings) => documentCatalog({ fields }, settings)) as [Catalog, Catalog];
    expect(words(ordered, {})).toEqual([expect.stringContaining("the value is missing, and the store keeps the documents in the order of it")]);
    expect(words(limited, {})).toEqual([]);
    for (const catalog of [ordered, limited]) expect(words(catalog, { day: "tomorrow" })).toEqual(["the value is not a date, and not a time with its zone"]);
  });

  it("gives a field with no type each value, and a form the stored name of its namespace", () => {
    const { value: _value, ...free } = fieldRecord("free", {});
    const catalog = documentCatalog({ namespaces: [{ id: "nsp-space00000", name: "space", stored: "s1" }], fields: [free] }, { namespace: "nsp-space00000" });
    expect(checkCatalog(catalog).problems).toEqual([]);
    expect(formIn(catalog)).toMatchObject({ namespace: "s1", fields: [{ value: {} }] });
    for (const value of ["a", 1, [1], { a: 1 }]) expect(words(catalog, { free: value })).toEqual([]);
  });

  it("tells a JSON value, also an object with no prototype", () => {
    expect([isJson(Object.assign(Object.create(null) as object, { a: [1, "b", false, null] })), isJson(undefined), isJson(1n)]).toEqual([true, false, false]);
    // A half of a character has no bytes in UTF-8, in a value and in a name.
    expect([isJson(["a\uD83D"]), isJson({ "\uDE00": 1 }), isJson("\uD83D\uDE00")]).toEqual([false, false, true]);
  });

  it("gives a key no text for an empty value", () => {
    const { fields } = formIn(catalog).keys[0]!;
    expect([keyText(fields, good), keyText(fields, { buyer: { mail: "a@b" } }), keyText(fields, {})]).toEqual(['["a@b",true]', undefined, undefined]);
  });
});

describe("a container that no store of documents can hold", () => {
  const one = (more: Partial<Catalog>, settings: object = {}): string[] => documentFormProblems(documentCatalog({ fields: NESTED.fields, ...more }, settings));
  it.each<[string, string[], string]>([
    ["a dot in a stored name", one({ fields: [fieldRecord("a", {}, { stored: "a.b" })] }), "has a dot or starts with $"],
    ["a word of a filter as a stored name", one({ fields: [fieldRecord("a", {}, { stored: "$a" })] }), "has a dot or starts with $"],
    ["a name of the store", one({ fields: [fieldRecord("a", {}, { stored: "_id" })] }), "starts with _"],
    ["a key of a list", one({ keys: [{ ...NESTED.keys[0]!, fields: ["fld-sku0000000"] }] }), "is not one text, one number or one yes-no value"],
    ["a key of an object", one({ keys: [{ ...NESTED.keys[0]!, fields: ["fld-buyer00000"] }] }), "is not one text, one number or one yes-no value"],
    ["an index of the words of a number", one({ indexes: [index(["fld-n000000000"], "text")] }), "has a field that is not a text"],
    ["an index of two lists", one({ indexes: [index(["fld-sku0000000", "fld-tags000000"])] }), "has fields of two lists"],
    ["an index with a field of any type", one({ indexes: [index(["fld-title00000", "fld-free000000"])] }), "one of them has no type"],
    ["an index of vectors", one({ indexes: [{ ...index(["fld-tags000000"], "vector"), model: { name: "small-1", dimensions: 2 } }] }), "only a table has a search by vectors"],
    ["two indexes of the words", one({ indexes: [index(["fld-title00000"], "text"), { ...index(["fld-tags000000"], "text"), id: "idx-more000000" }] }), "more than one index of the words"],
    ["a time in a list", one({}, { timeField: "fld-tags000000" }), "of the time is not one text"],
    ["a field of any type in an index of a container with a time", one({ indexes: [index(["fld-free000000"])] }, { timeField: "fld-day0000000" }), "in the order of the time"],
    ["a list in an index of a container with a time", one({ indexes: [index(["fld-tags000000"])] }, { timeField: "fld-day0000000" }), "in the order of the time"],
  ])("has %s", (_name, problems, text) => {
    expect(problems).toEqual([expect.stringContaining(text)]);
  });

  it("gets its blocks only when it is made", () => {
    const [plain, sized, larger, timed] = [{}, { sizeLimit: { bytes: 5000 } }, { sizeLimit: { bytes: 9000 } }, { timeField: "fld-day0000000" }].map((settings) => documentCatalog({ fields: NESTED.fields }, settings)) as [Catalog, Catalog, Catalog, Catalog];
    expect(documentHistoryProblems(plain, sized)).toEqual([expect.stringContaining("gets a size limit only when it is made")]);
    expect(documentHistoryProblems(timed, plain)).toEqual([expect.stringContaining("gets its field of the time only when it is made")]);
    expect([documentHistoryProblems(sized, larger), documentHistoryProblems({ ...plain, containers: [] }, sized), documentHistoryProblems(plain, plain)]).toEqual([[], [], []]);
    expect([plain, sized, timed].map((catalog) => inBlocks(formIn(catalog)))).toEqual([false, true, true]);
  });
});

describe("a change with no read of the documents", () => {
  it("is right: a document of the old form is good in the new one", () => {
    let count = 0;
    /** Two catalogs from one plan: the second has other flags, fewer rules or a new field. */
    const changes = documentCatalogs(true).chain((before) =>
      fc.tuple(fc.nat(5), fc.nat(9)).chain(([kind, at]) => {
        const edit = <T>(list: readonly T[] | undefined, change: (one: T) => T): T[] => (list ?? []).map((one, n) => (n === at ? change(one) : one));
        const after: Catalog = [
          before,
          { ...before, rules: (before.rules ?? []).slice(1) },
          { ...before, fields: edit(before.fields, ({ required: _required, ...field }) => field) },
          { ...before, fields: edit(before.fields, (field) => ({ ...field, required: true })) },
          { ...before, fields: [...before.fields!, fieldRecord("new", { type: "string" })] },
          { ...before, fields: edit(before.fields, (field) => ({ ...field, dropped: true as const })) },
        ][kind]!;
        return fc.tuple(fc.constant(before), fc.constant(after), documentsFor(formIn(before), 0));
      }),
    );
    fc.assert(
      fc.property(changes, ([before, after, value]) => {
        fc.pre(checkCatalog(after).problems.length === 0);
        if (!permitsAll(formIn(before), formIn(after)) || words(before, value).length > 0) return;
        count += 1;
        expect(words(after, value)).toEqual([]);
      }),
      { seed: seedOf("datastore: a change with no read of the documents"), numRuns: 1_500 },
    );
    expect(count).toBeGreaterThan(200);
  });

  it("is not possible for a stricter container", () => {
    const base = documentCatalog(NESTED);
    const permits = (before: Catalog, after: Catalog): boolean => permitsAll(formIn(before), formIn(after));
    const fields = (edit: (id: string) => object | undefined): Catalog => ({ ...base, fields: NESTED.fields.map((field) => ({ ...field, ...edit(field.id) })) });
    const full = { ...base, rules: [rule("full", { minProperties: 2 })] };
    expect({
      same: permits(base, documentCatalog(NESTED)),
      fewer: permits(base, { ...base, keys: [], indexes: [] }),
      wider: permits(base, { ...base, fields: [...NESTED.fields, fieldRecord("more", {})] }),
      restored: permits(fields((id) => (id === "fld-free000000" ? { dropped: true } : undefined)), base),
      closed: permits(documentCatalog(), base),
      required: permits(base, fields((id) => (id === "fld-sku0000000" ? { required: true } : undefined))),
      type: permits(base, fields((id) => (id === "fld-day0000000" ? { value: { type: "integer" } } : undefined))),
      key: permits(base, { ...base, keys: [...NESTED.keys, { ...NESTED.keys[0]!, id: "key-title00000", fields: ["fld-title00000"] }] }),
      rule: permits(base, full),
      droppedUnderRule: permits(full, { ...full, fields: NESTED.fields.map((field) => (field.id === "fld-free000000" ? { ...field, dropped: true as const } : field)) }),
      moved: permits(base, fields((id) => (id === "fld-day0000000" ? { parent: "fld-buyer00000" } : undefined))),
      timeLimit: permits(base, documentCatalog(NESTED, { timeLimit: { seconds: 5, field: "fld-day0000000" } })),
    }).toEqual({ same: true, fewer: true, wider: true, restored: false, closed: false, required: false, type: false, key: false, rule: false, droppedUnderRule: false, moved: false, timeLimit: false });
  });
});
