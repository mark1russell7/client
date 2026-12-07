import { describe, expect, it } from "vitest";
import { JSON_SCHEMA_DRAFT, KEY_ROOTS, SCOPE_KINDS, decodeCatalogEntry } from "./index.js";
import { ENTRY, entryInput, errorOf, valueOf } from "../test/samples.js";

/** This function gives the input of the sample entry with some fields changed, or removed when the value is `undefined`. */
function entryWith(changes: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries({ ...entryInput(), ...changes }).filter(([, value]) => value !== undefined));
}

/** The input of one good version. */
const VERSION = { version: 1, schema: { type: "object" }, started: "2026-01-02" };

/** The input of one good producer. */
const PRODUCER = { id: "site", sources: ["/example/site"] };

describe("decodeCatalogEntry: a good entry", () => {
  it("gives the entry, with the defaults of the absent fields", () => {
    expect(ENTRY).toStrictEqual({ ...entryInput(), retention: "keep", values: [], starts: false });
  });

  it("keeps the fields that have a default", () => {
    const entry = valueOf(decodeCatalogEntry(entryWith({ retention: { maxAgeDays: 90 }, values: ["documents", "documents.title"], starts: true })));
    expect(entry.retention).toEqual({ maxAgeDays: 90 });
    expect(entry.values).toEqual(["documents", "documents.title"]);
    expect(entry.starts).toBe(true);
  });

  it("accepts the text keep as a retention rule", () => {
    expect(valueOf(decodeCatalogEntry(entryWith({ retention: "keep" }))).retention).toBe("keep");
  });

  it.each(SCOPE_KINDS)("accepts the scope rule %s", (rule) => {
    expect(valueOf(decodeCatalogEntry(entryWith({ scope: { rule } }))).scope).toStrictEqual({ rule });
  });

  it("accepts a scope rule with a row rule", () => {
    expect(valueOf(decodeCatalogEntry(entryWith({ scope: { rule: "workspace", row: "document" } }))).scope).toStrictEqual({ rule: "workspace", row: "document" });
  });

  it.each(KEY_ROOTS)("accepts the key field %s", (field) => {
    expect(valueOf(decodeCatalogEntry(entryWith({ key: [field] }))).key).toEqual([field]);
  });

  it("accepts a version with no retired field, and gives no such field", () => {
    const entry = valueOf(decodeCatalogEntry(entryWith({ versions: [{ ...VERSION, retired: undefined }] })));
    expect(entry.versions).toStrictEqual([VERSION]);
  });

  it("accepts a schema with the name of draft 2020-12, and a schema with no name", () => {
    const versions = [VERSION, { version: 2, schema: { $schema: JSON_SCHEMA_DRAFT }, started: "2026-02-03", retired: false }];
    expect(valueOf(decodeCatalogEntry(entryWith({ versions }))).versions).toStrictEqual(versions);
  });
});

describe("decodeCatalogEntry: an entry with no producers fails", () => {
  it("refuses an entry with no producers field", () => {
    expect(errorOf(decodeCatalogEntry(entryWith({ producers: undefined }))).path).toEqual(["producers"]);
  });

  it("refuses an entry with an empty list of producers", () => {
    expect(errorOf(decodeCatalogEntry(entryWith({ producers: [] })))).toEqual({ path: ["producers"], expected: "one producer or more", found: "array" });
  });

  it("refuses a producer with no sources", () => {
    expect(errorOf(decodeCatalogEntry(entryWith({ producers: [{ id: "site" }] }))).path).toEqual(["producers", 0, "sources"]);
    const error = errorOf(decodeCatalogEntry(entryWith({ producers: [PRODUCER, { id: "reconciler", sources: [] }] })));
    expect(error).toEqual({ path: ["producers", 1, "sources"], expected: "one source or more", found: "array" });
  });

  it.each([
    ["a producer with no id", [{ sources: ["/example/site"] }], ["producers", 0, "id"]],
    ["a producer with an empty id", [{ ...PRODUCER, id: "" }], ["producers", 0, "id"]],
    ["a producer that is a text", ["site"], ["producers", 0]],
    ["a source that is not a path", [{ ...PRODUCER, sources: ["/example/site", "Site"] }], ["producers", 0, "sources", 1]],
    ["one source two times", [{ ...PRODUCER, sources: ["/example/site", "/example/site"] }], ["producers", 0, "sources", 1]],
    ["one producer id two times", [PRODUCER, { id: "site", sources: ["/example/other"] }], ["producers", 1]],
    ["an unknown field of a producer", [{ ...PRODUCER, role: "writer" }], ["producers", 0, "role"]],
    ["producers that are a record", { site: ["/example/site"] }, ["producers"]],
  ])("refuses %s", (_name, producers, path) => {
    expect(errorOf(decodeCatalogEntry(entryWith({ producers }))).path).toEqual(path);
  });

  it("gives the expected value of a second copy of an item", () => {
    const error = errorOf(decodeCatalogEntry(entryWith({ producers: [PRODUCER, PRODUCER] })));
    expect(error).toEqual({ path: ["producers", 1], expected: "an item that the list has one time", found: "object" });
  });
});

describe("decodeCatalogEntry: a bad entry names its bad field", () => {
  it.each([["a text", "entry"], ["a list", []], ["null", null]])("refuses %s with an empty path", (_name, value) => {
    expect(errorOf(decodeCatalogEntry(value)).path).toEqual([]);
  });

  it.each(["type", "title", "description", "owner", "key", "versions", "scope"])("refuses an entry with no %s", (field) => {
    expect(errorOf(decodeCatalogEntry(entryWith({ [field]: undefined }))).path).toEqual([field]);
  });

  it.each(["retention", "values", "starts"])("refuses null for %s", (field) => {
    expect(errorOf(decodeCatalogEntry(entryWith({ [field]: null }))).path).toEqual([field]);
  });

  it.each([
    ["a type of one name", { type: "changed" }, ["type"]],
    ["a title with a space at its end", { title: "A document changed " }, ["title"]],
    ["an empty description", { description: "" }, ["description"]],
    ["an owner that is a number", { owner: 7 }, ["owner"]],
    ["an unknown field", { producer: "site" }, ["producer"]],
    ["an empty key", { key: [] }, ["key"]],
    ["a key that is a text", { key: "data.id" }, ["key"]],
    ["a key field that the log sets", { key: ["sequence"] }, ["key", 0]],
    ["the id as a key field", { key: ["data.id", "id"] }, ["key", 1]],
    ["a path in a field that is not data", { key: ["time.year"] }, ["key", 0]],
    ["a key field with an empty segment", { key: ["data..id"] }, ["key", 0]],
    ["a key field with a last dot", { key: ["data."] }, ["key", 0]],
    ["an empty key field", { key: [""] }, ["key", 0]],
    ["a key field that is a number", { key: [1] }, ["key", 0]],
    ["a key field with a lone surrogate", { key: [`data.${String.fromCharCode(0xdc00)}`] }, ["key", 0]],
    ["one key field two times", { key: ["data.id", "time", "data.id"] }, ["key", 2]],
    ["no versions", { versions: [] }, ["versions"]],
    ["a version that is zero", { versions: [{ ...VERSION, version: 0 }] }, ["versions", 0, "version"]],
    ["a version that is a text", { versions: [{ ...VERSION, version: "1" }] }, ["versions", 0, "version"]],
    ["one version two times", { versions: [VERSION, { ...VERSION, started: "2026-02-03" }] }, ["versions", 1]],
    ["a version with no schema", { versions: [{ version: 1, started: "2026-01-02" }] }, ["versions", 0, "schema"]],
    ["a schema that is a boolean", { versions: [{ ...VERSION, schema: true }] }, ["versions", 0, "schema"]],
    ["a schema of an older draft", { versions: [{ ...VERSION, schema: { $schema: "http://json-schema.org/draft-07/schema#" } }] }, ["versions", 0, "schema", "$schema"]],
    ["a start day with a time", { versions: [{ ...VERSION, started: "2026-01-02T00:00:00.000Z" }] }, ["versions", 0, "started"]],
    ["a start day that the month does not have", { versions: [{ ...VERSION, started: "2026-02-30" }] }, ["versions", 0, "started"]],
    ["a start day that is a number", { versions: [{ ...VERSION, started: 20_260_102 }] }, ["versions", 0, "started"]],
    ["a retired field that is a text", { versions: [{ ...VERSION, retired: "yes" }] }, ["versions", 0, "retired"]],
    ["an unknown field of a version", { versions: [{ ...VERSION, note: "first" }] }, ["versions", 0, "note"]],
    ["a scope that is a text", { scope: "workspace" }, ["scope"]],
    ["an unknown scope rule", { scope: { rule: "team" } }, ["scope", "rule"]],
    ["an empty row rule", { scope: { rule: "workspace", row: "" } }, ["scope", "row"]],
    ["an unknown field of a scope", { scope: { rule: "public", rows: "all" } }, ["scope", "rows"]],
    ["a retention text that is not keep", { retention: "forever" }, ["retention"]],
    ["a retention of zero days", { retention: { maxAgeDays: 0 } }, ["retention", "maxAgeDays"]],
    ["a retention with no age", { retention: {} }, ["retention", "maxAgeDays"]],
    ["an unknown field of a retention", { retention: { maxAgeDays: 90, maxCount: 5 } }, ["retention", "maxCount"]],
    ["values that are a text", { values: "documents" }, ["values"]],
    ["an empty value name", { values: ["documents", ""] }, ["values", 1]],
    ["a starts field that is a text", { starts: "true" }, ["starts"]],
  ])("refuses %s", (_name, changes, path) => {
    expect(errorOf(decodeCatalogEntry(entryWith(changes))).path).toEqual(path);
  });

  it("gives the expected value of a bad retention rule", () => {
    expect(errorOf(decodeCatalogEntry(entryWith({ retention: 90 })))).toEqual({ path: ["retention"], expected: "the text keep, or a record with maxAgeDays", found: "number" });
  });

  it("gives the expected value of a bad schema draft", () => {
    const error = errorOf(decodeCatalogEntry(entryWith({ versions: [{ ...VERSION, schema: { $schema: 7 } }] })));
    expect(error).toEqual({ path: ["versions", 0, "schema", "$schema"], expected: `the text ${JSON_SCHEMA_DRAFT}`, found: "number" });
  });
});
