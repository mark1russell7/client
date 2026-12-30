/** The tests of the check of a draft: its form, the rights of a person, the rule of a host and the words of a problem. */

import { describe, expect, it } from "vitest";
import type { Catalog, SchemaChange } from "../catalog/index.js";
import { applyChanges, schemaAlgebra } from "../catalog/index.js";
import { openDatastore } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { checkDraft, planMigration, type DraftReach } from "./index.js";

const [PEOPLE, TASKS] = ["tbl-people0000", "tbl-tasks00000"];
const AGE = CONTRACT_CATALOG.columns.find(({ table, name }) => table === PEOPLE && name === "age")!.id;
const OLD = CONTRACT_CATALOG.columns.find(({ table, name }) => table === PEOPLE && name === "old")!.id;
const rename = (table: string, name: string): SchemaChange => ({ op: "rename-table", table, name });
const addPlants: SchemaChange = { op: "add-table", id: "tbl-plants0000", name: "plants", title: "Plants" };
const everywhere: DraftReach = { reads: () => true, defines: () => true };

describe("checkDraft", () => {
  it("gives the changes and the catalog after them, which are the input of a plan", async () => {
    const draft = checkDraft(CONTRACT_CATALOG, [addPlants, rename("tbl-plants0000", "trees")]);
    if (!draft.ok) throw new Error("The check refused a good draft.");
    const after = applyChanges(CONTRACT_CATALOG, draft.changes);
    expect(after.tag === "ok" && after.value).toEqual(draft.after);
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: memoryAdapter(), changes: schemaAlgebra(CONTRACT_CATALOG.workspace) });
    expect(await planMigration(store, draft.changes)).toMatchObject({ ok: true });
    await store.close();
    expect(checkDraft(CONTRACT_CATALOG, [], { reach: everywhere })).toEqual({ ok: true, changes: [], after: CONTRACT_CATALOG });
  });

  it("refuses a value that is not a change, with its place", () => {
    expect(checkDraft(CONTRACT_CATALOG, [addPlants, { op: "drop-everything" }])).toEqual({ ok: false, refused: "form", problem: expect.stringMatching(/2|second/) });
  });

  it("stops at the first change with a problem, and gives its step", () => {
    const answer = checkDraft(CONTRACT_CATALOG, [addPlants, rename("tbl-none000000", "a"), rename(TASKS!, "people")]);
    expect(answer).toMatchObject({ ok: false, problems: [{ step: 1 }] });
    expect(answer).not.toHaveProperty("refused");
  });

  it("gives the problem of a rule of the host, for the catalog at that change", () => {
    const seen: (readonly [number, number])[] = [];
    const rule = (before: Catalog, after: Catalog, change: SchemaChange): string | undefined => {
      seen.push([before.tables.length, after.tables.length]);
      return change.op === "rename-table" ? "This name is not good." : undefined;
    };
    expect(checkDraft(CONTRACT_CATALOG, [addPlants, rename(PEOPLE!, "persons"), addPlants], { rule })).toEqual({ ok: false, problems: [{ step: 1, code: "BROKEN_RULE", message: "This name is not good." }] });
    const count = CONTRACT_CATALOG.tables.length;
    expect(seen).toEqual([[count, count + 1], [count + 1, count + 1]]);
  });
});

describe("the rights in a draft", () => {
  const check = (changes: readonly SchemaChange[], reach: Partial<DraftReach>, catalog = CONTRACT_CATALOG) => checkDraft(catalog, changes, { reach: { ...everywhere, ...reach } });

  it("needs the right in the full store for a new table", () => {
    expect(check([addPlants], { defines: (container) => container !== undefined })).toEqual({ ok: false, refused: "store" });
    expect(check([addPlants], {}).ok).toBe(true);
  });

  it("needs the right to define the container, and to read each part of it", () => {
    const change = [rename(PEOPLE!, "persons")];
    const refused = { ok: false, refused: "part" };
    expect(check(change, { defines: (container) => container?.id === PEOPLE })).toMatchObject({ ok: true });
    expect(check(change, { defines: (container) => container?.id === TASKS })).toEqual(refused);
    expect(check(change, { reads: (container) => container.id !== PEOPLE })).toEqual(refused);
    expect(check(change, { reads: (_container, field) => field?.id !== AGE })).toEqual(refused);
    // A dropped column is in no part, so it has the test by itself.
    expect(check(change, { reads: (_container, field) => field?.id !== OLD })).toEqual(refused);
    expect(check(change, { reads: (container) => container.id !== TASKS })).toMatchObject({ ok: true });
  });

  it("has the same rule for a container of a different shape", () => {
    const cache = SHAPES_CATALOG.containers![0]!;
    const change: SchemaChange = { op: "edit-record", collection: "containers", record: cache.id, set: { title: "The cache" } } as unknown as SchemaChange;
    expect(check([change], {}, SHAPES_CATALOG)).toMatchObject({ ok: true });
    expect(check([change], { defines: (container) => container?.id !== cache.id }, SHAPES_CATALOG)).toEqual({ ok: false, refused: "part" });
  });

  it("needs the right in the full store for a namespace, and to read each field of a container", () => {
    const namespace = { op: "add-record", collection: "namespaces", record: { id: "nsp-garden0000", name: "garden" } } as unknown as SchemaChange;
    expect(check([namespace], { defines: (container) => container !== undefined })).toEqual({ ok: false, refused: "store" });
    const docs = { id: "ctr-docs000000", shape: "document", name: "docs", title: "docs", stored: "s-docs" };
    const field = { id: "fld-pay0000000", container: docs.id, kind: "field", name: "pay", stored: "s_pay", order: 1, value: { type: "number" } };
    const catalog = { ...CONTRACT_CATALOG, containers: [docs], fields: [field] } as unknown as Catalog;
    const title: SchemaChange = { op: "edit-record", collection: "containers", record: docs.id, set: { title: "Papers" } };
    expect(check([title], {}, catalog)).toMatchObject({ ok: true });
    expect(check([title], { reads: (_container, one) => one?.id !== field.id }, catalog)).toEqual({ ok: false, refused: "part" });
  });

  it("gives no name of a hidden part in a problem", () => {
    const taken = [rename(TASKS!, "people")];
    const open = check(taken, {});
    expect(open).toMatchObject({ ok: false, problems: [{ message: expect.stringContaining("people") }] });
    expect(check(taken, { reads: (container) => container.id !== PEOPLE })).toEqual({ ok: false, refused: "part" });
    // The host can give a smaller part than the default.
    expect(check(taken, { partOf: (catalog) => ({ workspace: catalog.workspace, tables: catalog.tables.filter(({ id }) => id === TASKS), columns: [], links: [] }) })).toEqual({ ok: false, refused: "part" });
  });
});
