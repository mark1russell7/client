/** The tests of `datastore.document.map` and `datastore.document.unmap`: the two directions through JSON, the problems with their places, and the signals. */

import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { createRegistry, describeRegistry } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DOCS, documentCatalog, documentCatalogs, documentsFor, formIn, NESTED } from "../../test/documents.js";
import { callIn } from "../../test/open-store.js";
import { createDatastoreModule } from "../module.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_SCOPE } from "../telemetry.js";
import type { DocumentMapInput, DocumentMapOutput, DocumentUnmapInput, DocumentUnmapOutput } from "./mapping-procedures.js";
import { MAPPING_CASES, MAPPING_COLUMNS, withMappedTables } from "./mapping.js";
import { MappedRowsError, mappedRowsProblem } from "./table-rows.js";

const CATALOG = documentCatalog(NESTED);
const PLACE = { catalog: CATALOG, container: DOCS };
const DOCUMENT = { title: "one", buyer: { mail: "a@x", active: true }, lines: [{ sku: "s", n: 2 }, { sku: "t" }], tags: ["b", "a"], free: [1, "x"] };
const host = createRegistry(createDatastoreModule());

/** These functions send the input and the answer through JSON, as a call from a different computer does. */
const overWire = async <T>(path: string, input: unknown): Promise<T> => JSON.parse(JSON.stringify(await callIn(host, path, JSON.parse(JSON.stringify(input))))) as T;
const map = (input: DocumentMapInput) => overWire<DocumentMapOutput>("datastore.document.map", input);
const unmap = (input: DocumentUnmapInput) => overWire<DocumentUnmapOutput>("datastore.document.unmap", input);

describe("datastore.document.map and datastore.document.unmap", () => {
  it("give the mapping with its records and its cases, and each document again", async () => {
    const answer = await map({ ...PLACE, documents: [{ id: "a", value: DOCUMENT }] });
    if (!answer.ok) throw new Error(JSON.stringify(answer.problems));
    expect(answer.cases).toEqual({ "two-types": MAPPING_CASES["two-types"] });
    expect(answer.records.tables.map(({ id }) => id)).toEqual(answer.mapping.tables.map(({ id }) => id));
    expect(answer.records.columns).toEqual(withMappedTables(CATALOG, answer.mapping).columns);
    expect(answer.documents[0]!.tables.map(({ rows }) => rows.length)).toEqual([1, 2, 2]);
    expect(await unmap({ ...PLACE, documents: answer.documents })).toEqual({ ok: true, documents: [{ id: "a", value: DOCUMENT }] });
  });

  it("use the choices of a person, and need no document", async () => {
    const answer = await map({ ...PLACE, choices: { "fld-lines00000": "json" } });
    expect(answer).toMatchObject({ ok: true, documents: [], cases: { "json-choice": MAPPING_CASES["json-choice"] } });
    expect(answer.ok && answer.mapping.tables).toHaveLength(2);
  });

  it("give random documents again through JSON", async () => {
    await fc.assert(
      fc.asyncProperty(documentCatalogs(true).chain((catalog) => fc.tuple(fc.constant(catalog), fc.array(documentsFor(formIn(catalog), 25), { maxLength: 3 }))), async ([catalog, values]) => {
        const documents = values.map((value, index) => ({ id: `d${index}`, value }));
        const answer = await map({ catalog, container: DOCS, documents });
        expect(await unmap({ catalog, container: DOCS, documents: answer.ok ? answer.documents : [] })).toEqual({ ok: true, documents });
      }),
      { seed: seedOf("datastore: the procedures of the mapping"), numRuns: 60 },
    );
  });

  it("give each problem with its place in the input", async () => {
    expect(await map({ ...PLACE, container: "ctr-other00000" })).toEqual({ ok: false, problems: [{ path: "/container", problem: "The catalog has no live container of documents ctr-other00000" }] });
    expect(await map({ ...PLACE, choices: { "fld-title00000": "table" } })).toMatchObject({ ok: false, problems: [{ path: "/choices" }] });
    const loop = documentCatalog({ fields: NESTED.fields.map((field) => (field.id === "fld-buyer00000" ? { ...field, parent: "fld-mail000000" } : field)) });
    const bad = await unmap({ ...PLACE, catalog: loop, documents: [] });
    expect(bad.ok ? [] : bad.problems.map(({ path }) => path)).toContainEqual(expect.stringMatching(/^\/catalog\/fields\/\d/));
  });

  it("refuse a document with a half of a character, because no store gives it back", async () => {
    const problem = expect.stringContaining("a half of a character") as string;
    const documents = [{ title: "a\uD83D" }, DOCUMENT, { "b\uDE00": 1 }].map((value, index) => ({ id: `d${index}`, value }));
    expect(await map({ ...PLACE, documents })).toEqual({ ok: false, problems: [0, 2].map((index) => ({ path: `/documents/${index}/value`, problem })) });
    // A pair of two halves is one character.
    expect(await map({ ...PLACE, documents: [{ id: "a", value: { ...DOCUMENT, title: "a\uD83D\uDE00" } }] })).toMatchObject({ ok: true });
  });

  it("throw a fault again, and give the words of an error of the rows", () => {
    const fault = new RangeError("a fault");
    expect(() => mappedRowsProblem(fault)).toThrow(fault);
    expect(mappedRowsProblem(new MappedRowsError("two versions"))).toBe("two versions");
  });

  it("refuse rows that are not the rows of one document, and name each group", async () => {
    const answer = await map({ ...PLACE, documents: [{ id: "a", value: DOCUMENT }] });
    if (!answer.ok) throw new Error(JSON.stringify(answer.problems));
    const [good] = answer.documents;
    const [root, ...lists] = good!.tables;
    const withRest = (rest: unknown) => ({ tables: [{ ...root!, rows: [{ ...root!.rows[0]!, values: { ...root!.rows[0]!.values, [MAPPING_COLUMNS.rest]: rest } }] }, ...lists] });
    const refused = await unmap({ ...PLACE, documents: [good!, { tables: lists }, { tables: [root!] }, withRest("text"), withRest([[["title", "deep"], 1]]), withRest([[[], 5]])] });
    expect(refused.ok ? [] : refused.problems).toEqual([
      { path: "/documents/1", problem: "The table of the documents has no row for this document" },
      { path: "/documents/2", problem: "The rows of the tables are not the rows of one version of the document" },
      { path: "/documents/3", problem: "A cell of the rest does not have the form of the mapping" },
      { path: "/documents/4", problem: "A cell of the rest has a path through a value that is not an object" },
      { path: "/documents/5", problem: "The rows of the tables are not the rows of one version of the document" },
    ]);
  });

  it("are pure in their description, and refuse a value that JSON does not have", async () => {
    const own = describeRegistry(host).procedures.filter(({ path }) => path[0] === "datastore" && /map$/.test(path.at(-1)!));
    expect(own.map(({ path, effects }) => [path.at(-1), effects?.reads, effects?.writes])).toEqual([["map", [], []], ["unmap", [], []]]);
    await expect(callIn(host, "datastore.document.map", { ...PLACE, documents: [{ id: "a", value: { title: Number.NaN } }] })).rejects.toBeDefined();
  });
});

describe("the telemetry of the mapping", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("has a span and a point for each call, with counts and no name or value", async () => {
    const answer = await map({ ...PLACE, documents: [{ id: "wasabi", value: { ...DOCUMENT, title: "wasabi" } }] });
    await unmap({ ...PLACE, documents: answer.ok ? answer.documents : [] });
    await unmap({ ...PLACE, documents: [{ tables: [] }] });
    const own = (await capture.spans()).filter(({ instrumentationScope }) => instrumentationScope.name === DATASTORE_SCOPE);
    expect(own.map(({ name, attributes }) => [name, attributes[A.outcome], attributes[A.documents], attributes[A.tables], attributes[A.problems]])).toEqual([
      ["datastore.document.map", "ok", 1, 3, undefined],
      ["datastore.document.unmap", "ok", 1, undefined, undefined],
      ["datastore.document.unmap", "problems", undefined, undefined, 1],
    ]);
    const text = JSON.stringify([own.map(({ attributes, events, status }) => ({ attributes, events, status })), await capture.metricPoints(), (await capture.logRecords()).map(({ body, attributes }) => ({ body, attributes }))]);
    expect(text).toContain("datastore.document.unmap");
    expect(text).not.toContain("wasabi");
  });
});
