/** Tests of `datastore.catalog.fromText` and `datastore.catalog.toText`: the plan, the problems and the telemetry of a call. */

import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { context } from "@opentelemetry/api";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, describeRegistry, invokePath, outputValue, PURE_EFFECTS } from "@procedures/client";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { createDatastoreModule } from "../module.js";
import { DATASTORE_ATTRIBUTES } from "../telemetry.js";
import { DEFINITION_LANGUAGES } from "./languages.js";
import type { CatalogFromTextOutput, CatalogToTextOutput } from "./procedure-schemas.js";

const capture = captureTelemetry();
let unregister: () => void;
beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});
beforeEach(() => capture.reset());

const registry = createRegistry(createDatastoreModule());
const call = async <T>(name: string, input: object): Promise<T> => outputValue(await invokePath(["datastore", "catalog", name], { catalog: CONTRACT_CATALOG, ...input }, { registry })) as T;
const fromText = (input: object): Promise<CatalogFromTextOutput> => call("fromText", input);
const toText = (input: object): Promise<CatalogToTextOutput> => call("toText", input);

describe("datastore.catalog.fromText and datastore.catalog.toText", () => {
  it.each(DEFINITION_LANGUAGES)("writes a catalog in %s, and the same text plans no change of a table that it shows", async (language) => {
    const shown = await toText({ language });
    if (!shown.ok) throw new Error("no text");
    expect(shown.text).toContain("people");
    expect(JSON.parse(JSON.stringify(shown))).toEqual(shown);
    if (language !== "sql") expect(await fromText({ language, text: shown.text })).toMatchObject({ ok: true, changes: [], needs: [], catalog: CONTRACT_CATALOG });
  });

  it("gives the plan with the words, the undo and the needs of the changes, as JSON", async () => {
    const plan = await fromText({ language: "sql", text: "CREATE TABLE secret_plants (secret_leaf TEXT);" });
    if (!plan.ok) throw new Error(JSON.stringify(plan));
    expect(plan.changes.map(({ op }) => op)).toEqual(["add-table", "add-column"]);
    expect(plan.words).toHaveLength(2);
    expect(plan.undo).toHaveLength(2);
    expect(plan.needs.length).toBeGreaterThan(0);
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan);
  });

  it("gives the line, the column and the reason of a wrong text", async () => {
    expect(await fromText({ language: "sql", text: "\nDROP TABLE nothing;" })).toEqual({ ok: false, problems: [{ line: 2, column: expect.any(Number), problem: expect.stringContaining("nothing") }] });
  });

  it("gives the problems of a catalog that breaks its rules, with no place in the text", async () => {
    const [first] = CONTRACT_CATALOG.tables;
    const catalog = { ...CONTRACT_CATALOG, tables: [...CONTRACT_CATALOG.tables, first!] };
    for (const answer of [await fromText({ language: "graphql", text: "", catalog }), await toText({ language: "graphql", catalog })]) {
      if (answer.ok) throw new Error("the catalog is wrong");
      expect(answer.problems.length).toBeGreaterThan(0);
      for (const problem of answer.problems) expect(Object.keys(problem)).toEqual(["problem"]);
    }
  });

  it("refuses another language and a text above the limit", async () => {
    await expect(fromText({ language: "xml", text: "" })).rejects.toBeDefined();
    await expect(fromText({ language: "sql", text: " ".repeat(100_001) })).rejects.toBeDefined();
  });

  it("is pure, so a call is a dry run", () => {
    const own = describeRegistry(registry).procedures.filter(({ path }) => path.at(-1)?.endsWith("Text"));
    expect(own).toHaveLength(2);
    for (const { effects } of own) expect(effects).toMatchObject(PURE_EFFECTS);
  });

  it("puts the language, the counts and the outcome on the telemetry, and no name of the text", async () => {
    await fromText({ language: "sql", text: "CREATE TABLE secret_plants (secret_leaf TEXT);" });
    await fromText({ language: "sql", text: "DROP TABLE secret_nothing;" });
    await toText({ language: "graphql" });
    const spans = await capture.spans();
    const own = spans.filter(({ name }) => name.endsWith("Text"));
    expect(own.map(({ name, attributes }) => [name, attributes[DATASTORE_ATTRIBUTES.textLanguage], attributes[DATASTORE_ATTRIBUTES.outcome]])).toEqual([
      ["datastore.catalog.fromText", "sql", "ok"],
      ["datastore.catalog.fromText", "sql", "problems"],
      ["datastore.catalog.toText", "graphql", "ok"],
    ]);
    expect(own[0]!.attributes).toMatchObject({ [DATASTORE_ATTRIBUTES.changes]: 2, [DATASTORE_ATTRIBUTES.changeKinds]: ["add-table", "add-column"] });
    expect(own[1]!.attributes).toMatchObject({ [DATASTORE_ATTRIBUTES.problems]: 1 });
    // A log record is for a failure. A wrong text is an answer, so it makes none
    expect(await capture.logRecords()).toEqual([]);
    const points = await capture.metricPoints();
    expect(points.length).toBeGreaterThan(0);
    const signals = JSON.stringify([own.map(({ attributes, events }) => [attributes, events]), points]);
    expect(signals).not.toContain("secret");
  });
});
