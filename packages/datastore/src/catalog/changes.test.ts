/**
 * The tests of the typed changes. Random walks of changes start from random valid catalogs. Each change gives a catalog
 * that follows the rules, the undo gives each record back, and a rename writes one record.
 */

import { canonicalJson, seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { catalogs, fullCatalogs } from "../../test/arbitraries.js";
import { OPS, steps, walk, type Walk } from "../../test/changes.js";
import { fullShapeCatalogs, shapeCatalogs } from "../../test/shapes.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { applyChanges, checkCatalog, COLLECTION_NAMES, CONTAINER_SHAPES, isLive, readersOf, recordsIn, SHAPE_COLLECTION_NAMES, undoChanges, type Catalog, type CatalogRecord, type ChangeProblem, type SchemaChange } from "./index.js";

const recordsOf = (catalog: Catalog): CatalogRecord[] => COLLECTION_NAMES.flatMap((kind): readonly CatalogRecord[] => recordsIn(catalog, kind));
/** This function changes the list of each collection that is not empty. Thus a catalog with an empty list is equal to a catalog without it. */
const eachList = (catalog: Catalog, change: (records: readonly CatalogRecord[]) => readonly CatalogRecord[]): Catalog => {
  const lists = COLLECTION_NAMES.map((kind) => [kind, change(recordsIn(catalog, kind))] as const).filter(([kind, records]) => records.length > 0 || !(SHAPE_COLLECTION_NAMES as readonly string[]).includes(kind));
  return { workspace: catalog.workspace, ...Object.fromEntries(lists) } as Catalog;
};
/** This function removes the stamp of the last change, which an undo does not remove. */
const unstamped = (catalog: Catalog): Catalog => eachList(catalog, (records) => records.map(({ changed: _changed, ...record }) => record));
/** This function gives the records of a catalog whose ids a different catalog has. */
const only = (catalog: Catalog, like: Catalog): Catalog => {
  const ids = new Set(recordsOf(like).map(({ id }) => id));
  return eachList(catalog, (records) => records.filter(({ id }) => ids.has(id)));
};
const apply = (catalog: Catalog, changes: readonly SchemaChange[]): Catalog => {
  const applied = applyChanges(catalog, changes);
  if (applied.tag === "err") throw new Error(`the changes do not fit: ${JSON.stringify(applied.error)}`);
  return applied.value;
};
const undoOf = (catalog: Catalog, changes: readonly SchemaChange[]): readonly SchemaChange[] => {
  const undo = undoChanges(catalog, changes);
  if (undo.tag === "err") throw new Error(`the changes do not fit: ${JSON.stringify(undo.error)}`);
  return undo.value;
};
const problemsOf = (catalog: Catalog, ...changes: SchemaChange[]): readonly ChangeProblem[] => {
  const applied = applyChanges(catalog, changes);
  return applied.tag === "err" ? applied.error : [];
};
/** This function gives the ids of the records that are different in the two catalogs. */
const written = (before: Catalog, after: Catalog): string[] => {
  const old = new Map(recordsOf(before).map((record) => [record.id, canonicalJson(record)]));
  return recordsOf(after).filter((record) => old.get(record.id) !== canonicalJson(record)).map(({ id }) => id);
};
/** This function runs a test on random walks from random catalogs: catalogs of tables, and catalogs with each shape. */
const onWalks = (name: string, test: (before: Catalog, walked: Walk) => void, numRuns = 400): void => {
  fc.assert(
    fc.property(fc.oneof(catalogs, fullCatalogs, shapeCatalogs, fullShapeCatalogs), steps, (before, list) => test(before, walk(before, list))),
    { seed: seedOf(`datastore changes: ${name}`), numRuns },
  );
};

describe("the changes of a random walk", () => {
  it("use each kind of change, so the other properties test each kind", () => {
    const fits = new Map<string, number>();
    const codes = new Map<string, number>();
    const shapes = new Set<string>();
    onWalks("coverage", (_before, { changes, refused }) => {
      for (const change of changes) {
        const { op } = change;
        for (const key of [op, ...("collection" in change ? [`${op} ${change.collection}`] : [])]) fits.set(key, (fits.get(key) ?? 0) + 1);
        if (op === "add-record" && change.collection === "containers") shapes.add(change.record.shape);
      }
      for (const { code } of refused.flatMap(({ problems }) => problems)) codes.set(code, (codes.get(code) ?? 0) + 1);
    });
    expect(OPS.filter((op) => (fits.get(op) ?? 0) < 20)).toEqual([]);
    expect([...codes.keys()].sort()).toEqual(["BAD_CHANGE", "BROKEN_RULE", "HAS_LINKS", "HAS_READERS", "IN_USE", "NO_RECORD", "PART_OF_LINK"]);
    expect(SHAPE_COLLECTION_NAMES.filter((collection) => (fits.get(`add-record ${collection}`) ?? 0) < 5)).toEqual([]);
    expect(SHAPE_COLLECTION_NAMES.filter((collection) => collection !== "namespaces" && (fits.get(`edit-record ${collection}`) ?? 0) < 3)).toEqual([]);
    expect([...shapes].sort()).toEqual([...CONTAINER_SHAPES].sort());
  });

  it("give a catalog that follows the rules after each change, and keep each record and stored name", () => {
    onWalks("rules", (before, { catalogs: after }) => {
      let last = before;
      for (const catalog of after) {
        expect(checkCatalog(catalog).problems).toEqual([]);
        const now = new Map(recordsOf(catalog).map((record) => [record.id, record]));
        for (const record of recordsOf(last)) expect((now.get(record.id) as { stored?: string } | undefined)?.stored).toBe((record as { stored?: string }).stored);
        last = catalog;
      }
    });
  });

  it("have an undo that gives each record back, and leaves only dropped records", () => {
    onWalks("undo", (before, { changes, after }) => {
      const undone = apply(after, undoOf(before, changes));
      expect(unstamped(only(undone, before))).toEqual(unstamped(before));
      const ids = new Set(recordsOf(before).map(({ id }) => id));
      expect(recordsOf(undone).filter((record) => !ids.has(record.id) && isLive(record))).toEqual([]);
    });
  });

  it("have an undo that gives the first catalog again for each shape, one change at a time", () => {
    onWalks("undo of one", (before, { changes, catalogs: after }) => {
      for (const [n, change] of changes.entries()) {
        const [old, next] = [after[n - 1] ?? before, after[n]!];
        expect(unstamped(only(apply(next, undoOf(old, [change])), old)), change.op).toEqual(unstamped(old));
      }
    }, 200);
  });

  it("have an undo of the undo that gives the catalog after the changes", () => {
    onWalks("redo", (before, { changes, after }) => {
      const undo = undoOf(before, changes);
      expect(unstamped(apply(apply(after, undo), undoOf(after, undo)))).toEqual(unstamped(after));
    });
  });

  it("give the same catalog in a replay, from JSON", () => {
    onWalks("replay", (before, { changes, after }) => {
      expect(apply(before, JSON.parse(JSON.stringify(changes)) as SchemaChange[])).toEqual(after);
    }, 100);
  });

  it("write one record for a rename, and change no query and no program", () => {
    let renames = 0;
    onWalks("rename", (before, { changes, catalogs: after }) => {
      for (const [n, change] of changes.entries()) {
        if (!change.op.startsWith("rename-")) continue;
        const [old, next] = [after[n - 1] ?? before, after[n]!];
        expect(written(old, next).length).toBeLessThanOrEqual(1);
        expect([next.tables.map(({ query }) => query), next.columns.map(({ program }) => program)]).toEqual([old.tables.map(({ query }) => query), old.columns.map(({ program }) => program)]);
        renames += 1;
      }
    });
    expect(renames).toBeGreaterThan(100);
  });
});

describe("a drop", () => {
  it("is refused when a live view or formula reads the record, and names each reader", () => {
    let refused = 0;
    fc.assert(
      fc.property(fullCatalogs, (catalog) => {
        const live = catalog.columns.filter((column) => isLive(column) && column.type !== "ref");
        for (const column of live) {
          // The text of the query or the program has the id: an answer that does not use the code of the readers.
          const readers = [...catalog.tables, ...catalog.columns].filter((record) => isLive(record) && JSON.stringify([(record as { query?: unknown }).query, (record as { program?: unknown }).program]).includes(column.id));
          const [problem] = problemsOf(catalog, { op: "drop-column", column: column.id });
          expect(problem?.readers?.map(({ id }) => id) ?? []).toEqual(readers.map(({ id }) => id));
          expect(problem?.code).toBe(readers.length === 0 ? undefined : "HAS_READERS");
          for (const reader of readers) expect(problem?.message).toContain(`"${reader.name}"`);
          refused += readers.length === 0 ? 0 : 1;
        }
      }),
      { seed: seedOf("datastore changes: readers"), numRuns: 100 },
    );
    expect(refused).toBeGreaterThan(100);
  });

  const PEOPLE = "tbl-people0000";
  const NAME = "col-peopname00";
  const add = (id: string, name: string, read: string): SchemaChange => ({ op: "add-view", id, name, title: `All ${name}`, query: { from: { table: PEOPLE, as: "a" }, select: [{ column: `a.${read}`, as: "x" }] } });
  const formula: SchemaChange = { op: "add-column", id: "col-formula000", table: PEOPLE, name: "initial", type: "formula", program: { tag: "ref", path: [NAME] } };

  it("takes a reader that the drop takes too, and a dropped reader does not count", () => {
    const free = apply(CONTRACT_CATALOG, [{ op: "add-table", id: "tbl-own0000000", name: "own", title: "Own" }]);
    const own = apply(free, [{ op: "add-column", id: "col-own0000000", table: "tbl-own0000000", name: "a", type: "text" }, { op: "add-column", id: "col-own0000001", table: "tbl-own0000000", name: "b", type: "formula", program: { tag: "ref", path: ["col-own0000000"] } }]);
    expect(problemsOf(own, { op: "drop-table", table: "tbl-own0000000" })).toEqual([]);
    expect(problemsOf(own, { op: "drop-column", column: "col-own0000000" })[0]?.code).toBe("HAS_READERS");
    expect(problemsOf(own, { op: "drop-column", column: "col-own0000001" }, { op: "drop-column", column: "col-own0000000" })).toEqual([]);
  });

  it("names the view and the formula in words", () => {
    const catalog = apply(CONTRACT_CATALOG, [add("tbl-view000000", "names", NAME), formula]);
    expect(problemsOf(catalog, { op: "drop-column", column: NAME })).toEqual([
      {
        code: "HAS_READERS",
        message: 'Change or drop the view "names" and the formula "initial" of "people" first, because the drop takes a record that it reads.',
        change: 0,
        record: NAME,
        readers: [
          { id: "tbl-view000000", kind: "view", words: 'the view "names"', reads: [NAME] },
          { id: "col-formula000", kind: "formula", words: 'the formula "initial" of "people"', reads: [NAME] },
        ],
      },
    ]);
    expect(readersOf(catalog, [PEOPLE, NAME]).map(({ reads }) => reads)).toEqual([[PEOPLE, NAME], [NAME]]);
  });

  it("of a table with links names the links, and a drop of a link takes its parts", () => {
    expect(problemsOf(CONTRACT_CATALOG, { op: "drop-table", table: "tbl-teams00000" })).toMatchObject([{ code: "HAS_LINKS", message: expect.stringContaining('"teams"') }]);
    const after = apply(CONTRACT_CATALOG, [{ op: "drop-link", link: "lnk-teams00000", stamp: { by: "ada", at: "2026-01-01T00:00:00Z" } }]);
    const gone = recordsOf(after).filter((record) => written(CONTRACT_CATALOG, after).includes(record.id));
    expect(gone.map(({ id }) => id)).toEqual(["tbl-members000", "col-membleft00", "col-membright0", "lnk-teams00000"]);
    for (const record of gone) expect(record).toMatchObject({ dropped: true, changed: { by: "ada", at: "2026-01-01T00:00:00Z" } });
    expect(undoOf(CONTRACT_CATALOG, [{ op: "drop-link", link: "lnk-teams00000" }])).toEqual([{ op: "restore", record: "lnk-teams00000", parts: ["tbl-members000", "col-membleft00", "col-membright0"] }]);
  });
});

describe("a refused change", () => {
  const column = (id: string) => CONTRACT_CATALOG.columns.find((one) => one.id === id)!;
  it.each<[string, SchemaChange, Partial<ChangeProblem>]>([
    ["a wrong form", { op: "drop-table", table: "people" }, { code: "BAD_CHANGE", message: expect.stringContaining('"/table"') as never }],
    ["a name that a live table has", { op: "rename-table", table: "tbl-tasks00000", name: "People" }, { code: "BROKEN_RULE", problem: expect.objectContaining({ rule: "C2" }) as never }],
    ["an id that the catalog has", { op: "add-table", id: "tbl-tasks00000", name: "x", title: "X" }, { code: "BROKEN_RULE", problem: expect.objectContaining({ rule: "C1" }) as never }],
    ["a reserved name", { op: "add-table", id: "tbl-x000000000", name: "Catalog-tables", title: "X" }, { code: "RESERVED_NAME" }],
    ["a reserved name of a view", { op: "add-view", id: "tbl-x000000000", name: "catalog-x", title: "X", query: { from: { table: "tbl-people0000", as: "a" } } }, { code: "RESERVED_NAME" }],
    ["a reserved new name", { op: "rename-table", table: "tbl-tasks00000", name: "catalog-x" }, { code: "RESERVED_NAME" }],
    ["a reserved name of a join table", { op: "add-many-link", id: "lnk-x000000000", join: { id: "tbl-x000000000", name: "catalog-x" }, left: { table: "tbl-people0000", name: "a", column: { id: "col-x000000001", name: "a" } }, right: { table: "tbl-tasks00000", name: "b", column: { id: "col-x000000002", name: "b" } }, onDelete: "clear" }, { code: "RESERVED_NAME" }],
    ["a reserved name of a whole record", { op: "set-records", tables: [{ ...CONTRACT_CATALOG.tables[0]!, name: "catalog-x" }] }, { code: "RESERVED_NAME" }],
    ["a new kind of a table", { op: "set-records", tables: [{ ...CONTRACT_CATALOG.tables[0]!, kind: "view" }] }, { code: "KEPT_FIELD" }],
    ["a new table of a link side", { op: "set-records", links: [{ ...CONTRACT_CATALOG.links[0]!, left: { table: "tbl-tasks00000", name: "owned" } }] }, { code: "KEPT_FIELD" }],
    ["a result with no program", { op: "add-column", id: "col-x000000000", table: "tbl-tasks00000", name: "x", type: "formula", result: "number" }, { code: "BAD_CHANGE" }],
    ["a dropped column", { op: "rename-column", column: "col-peopold000", name: "older" }, { code: "NO_RECORD" }],
    ["a live record to restore", { op: "restore", record: "tbl-people0000", parts: [] }, { code: "NO_RECORD" }],
    ["a part that is not of the record", { op: "restore", record: "col-peopold000", parts: ["col-peopname00"] }, { code: "NO_RECORD" }],
    ["a ref column with no link", { op: "add-column", id: "col-x000000000", table: "tbl-tasks00000", name: "x", type: "ref" }, { code: "PART_OF_LINK" }],
    ["a drop of a ref column", { op: "drop-column", column: "col-taskowner0" }, { code: "PART_OF_LINK" }],
    ["a drop of a join table", { op: "drop-table", table: "tbl-members000" }, { code: "PART_OF_LINK" }],
    ["a new type of a ref column", { op: "set-column", column: "col-taskowner0", type: "text" }, { code: "PART_OF_LINK" }],
    ["a name for the side with the ref column", { op: "rename-end", link: "lnk-owned00000", side: "right", name: "x" }, { code: "PART_OF_LINK" }],
    ["a formula with no program", { op: "set-column", column: "col-peopname00", type: "formula" }, { code: "BROKEN_RULE", problem: expect.objectContaining({ rule: "C9" }) as never }],
    ["a program of a text column", { op: "set-column", column: "col-peopname00", program: {} }, { code: "BAD_CHANGE" }],
    ["one row on a side of a link from many to many", { op: "set-link", link: "lnk-teams00000", cardinality: "one-to-one" }, { code: "BAD_CHANGE" }],
    ["a required column of a link with the rule clear", { op: "set-column", column: "col-taskhelper", required: true }, { code: "BROKEN_RULE", problem: expect.objectContaining({ rule: "C8" }) as never }],
    ["a new stored name", { op: "set-records", columns: [{ ...column("col-peopname00"), stored: "x" }] }, { code: "KEPT_FIELD" }],
    ["a column of a different table", { op: "set-records", columns: [{ ...column("col-peopname00"), table: "tbl-tasks00000" }] }, { code: "KEPT_FIELD" }],
  ])("has the code for %s, with the place of the change", (_name, change, problem) => {
    expect(problemsOf(CONTRACT_CATALOG, { op: "rename-table", table: "tbl-people0000", name: "people" }, change)[0]).toMatchObject({ ...problem, change: 1 });
  });
});

it("has no column for a view, and one for a join table", () => {
  const column = (table: string): SchemaChange => ({ op: "add-column", id: "col-x000000000", table, name: "since", type: "date" });
  const view: SchemaChange = { op: "add-view", id: "tbl-view000000", name: "v", title: "V", query: { from: { table: "tbl-people0000", as: "a" } } };
  expect(problemsOf(CONTRACT_CATALOG, view, column("tbl-view000000"))).toMatchObject([{ code: "BAD_CHANGE", change: 1, record: "tbl-view000000" }]);
  expect(problemsOf(CONTRACT_CATALOG, column("tbl-members000"))).toEqual([]);
});

it("has no undo when a change does not fit, and gives the same problems", () => {
  const changes: SchemaChange[] = [{ op: "drop-link", link: "lnk-teams00000" }, { op: "drop-link", link: "lnk-teams00000" }];
  expect(undoChanges(CONTRACT_CATALOG, changes)).toEqual({ tag: "err", error: problemsOf(CONTRACT_CATALOG, ...changes) });
});

describe("the undo of set-column", () => {
  const PEOPLE_AGE = "col-peopage000";
  const start = apply(CONTRACT_CATALOG, [{ op: "set-records", columns: [{ ...CONTRACT_CATALOG.columns.find(({ id }) => id === PEOPLE_AGE)!, required: false }] }]);

  it("is a typed change with the old values", () => {
    expect(undoOf(CONTRACT_CATALOG, [{ op: "set-column", column: PEOPLE_AGE, type: "text", required: true }])).toEqual([{ op: "set-column", column: PEOPLE_AGE, type: "number", required: false }]);
  });

  it("writes the whole record when the old record has a form that no typed change gives", () => {
    const changes: SchemaChange[] = [{ op: "set-column", column: PEOPLE_AGE, required: true }];
    const undo = undoOf(start, changes);
    expect(undo).toMatchObject([{ op: "set-records" }]);
    expect(apply(apply(start, changes), undo)).toEqual(start);
  });

  it("keeps the person and the time of the undo, when the caller gives them", () => {
    const stamp = { by: "ada", at: "2026-05-01T00:00:00Z" };
    const changes: SchemaChange[] = [{ op: "set-column", column: PEOPLE_AGE, required: true }, { op: "drop-column", column: "col-tasktitle0" }, { op: "add-table", id: "tbl-x000000000", name: "x", title: "X" }];
    const undo = undoChanges(start, changes, stamp);
    const after = apply(apply(start, changes), undo.tag === "ok" ? undo.value : []);
    expect(recordsOf(after).filter(({ changed }) => changed?.by === "ada").map(({ id }) => id)).toEqual(["tbl-x000000000", PEOPLE_AGE, "col-tasktitle0"]);
  });
});

describe("the stored name of a new record", () => {
  it("is its first name, or its id when a live or dropped record had that stored name", () => {
    const after = apply(CONTRACT_CATALOG, [
      { op: "add-column", id: "col-x000000001", table: "tbl-people0000", name: "nick", type: "text" },
      { op: "rename-column", column: "col-x000000001", name: "alias" },
      { op: "drop-column", column: "col-x000000001" },
      { op: "add-column", id: "col-x000000002", table: "tbl-people0000", name: "Nick", type: "text" },
    ]);
    expect(after.columns.slice(-2)).toEqual([
      { id: "col-x000000001", table: "tbl-people0000", name: "alias", stored: "nick", type: "text", order: 6, dropped: true },
      { id: "col-x000000002", table: "tbl-people0000", name: "Nick", stored: "col-x000000002", type: "text", order: 7 },
    ]);
  });
});
