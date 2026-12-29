/**
 * The tests of the change algebra of a catalog with the version core of coeval: the law of the diff, the replay at a
 * version, and the proposals with one decision for each change.
 */

import { changeWords, decide, firstChanges, proposalId, readProposal, readVersion, replayAt, versionId, type ProposalDoc, type VersionDoc } from "@mark1russell7/coeval/versions";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { catalogs, fullCatalogs } from "../../test/arbitraries.js";
import { steps, walk } from "../../test/changes.js";
import { fullShapeCatalogs, shapeCatalogs } from "../../test/shapes.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { changeText, COLLECTION_NAMES, recordsIn, SHAPE_COLLECTION_NAMES, diffCatalogs, schemaAlgebra, type Catalog, type SchemaChange } from "./index.js";

const algebra = schemaAlgebra("w");
const AT = "2026-05-01T00:00:00Z";

/** This function sorts the records by id, because their order has no meaning. */
const sorted = (catalog: Catalog): Catalog => {
  const sort = <T extends { readonly id: string }>(records: readonly T[]): T[] => records.toSorted((a, b) => (a.id < b.id ? -1 : 1));
  const lists = COLLECTION_NAMES.map((kind) => [kind, sort<{ readonly id: string }>(recordsIn(catalog, kind))] as const).filter(([kind, records]) => records.length > 0 || !(SHAPE_COLLECTION_NAMES as readonly string[]).includes(kind));
  return { workspace: catalog.workspace, ...Object.fromEntries(lists) } as Catalog;
};
const apply = (catalog: Catalog, changes: readonly SchemaChange[]): Catalog => {
  const applied = algebra.apply(catalog, changes);
  if (applied.tag === "err") throw new Error(`the changes do not fit: ${JSON.stringify(applied.error)}`);
  return applied.value;
};
const both = fc.oneof(catalogs, fullCatalogs, shapeCatalogs, fullShapeCatalogs);

describe("the diff", () => {
  it("gives the second catalog, from the empty catalog and from a catalog before it", () => {
    let typed = 0;
    let whole = 0;
    fc.assert(
      fc.property(both, steps, (before, list) => {
        const { after } = walk(before, list);
        for (const start of [algebra.empty(), before]) {
          const changes = algebra.diff(start, after);
          expect(sorted(apply(start, changes))).toEqual(sorted(after));
          for (const { op } of changes) op === "set-records" ? (whole += 1) : (typed += 1);
        }
        expect(algebra.diff(after, after)).toEqual([]);
      }),
      { seed: seedOf("datastore algebra: diff"), numRuns: 80 },
    );
    expect(typed).toBeGreaterThan(5 * whole);
  });

  it.each<[string, readonly SchemaChange[]]>([
    ["a rename", [{ op: "rename-column", column: "col-peopname00", name: "full name" }]],
    ["a drop of a link with its parts", [{ op: "drop-link", link: "lnk-teams00000" }]],
    ["a restore", [{ op: "restore", record: "col-peopold000", parts: [] }]],
    ["a new link from many to many", [{ op: "add-many-link", id: "lnk-x000000000", join: { id: "tbl-x000000000", name: "likes", title: "Likes" }, left: { table: "tbl-people0000", name: "likes", column: { id: "col-x000000001", name: "person" } }, right: { table: "tbl-notes00000", name: "fans", column: { id: "col-x000000002", name: "note" } }, onDelete: "clear" }]],
    ["a new type and a stamp", [{ op: "set-column", column: "col-peopage000", type: "text", stamp: { by: "ada", at: AT } }]],
  ])("gives back the typed change of %s", (_name, changes) => {
    expect(diffCatalogs(CONTRACT_CATALOG, apply(CONTRACT_CATALOG, changes))).toEqual(changes);
  });

  it("gives one restore for a link from many to many that comes back with its join table", () => {
    const dropped = apply(CONTRACT_CATALOG, [{ op: "drop-link", link: "lnk-teams00000" }]);
    const changes = diffCatalogs(dropped, CONTRACT_CATALOG);
    expect(changes).toMatchObject([{ op: "restore", record: "lnk-teams00000", parts: expect.arrayContaining(["tbl-members000"]) }]);
    expect(apply(dropped, changes)).toEqual(CONTRACT_CATALOG);
  });

  it("gives typed changes for a new record whose stored name is its id, and for a new program", () => {
    const formula = (value: number): SchemaChange => ({ op: "set-column", column: "col-x000000000", program: { tag: "lit", value } });
    const old = CONTRACT_CATALOG.columns.find(({ table }) => table === "tbl-people0000")!;
    const renamed = apply(CONTRACT_CATALOG, [{ op: "rename-column", column: old.id, name: "before" }]);
    const first = apply(renamed, [{ op: "add-column", id: "col-x000000000", table: old.table, name: old.stored, type: "formula", result: "number", program: { tag: "lit", value: 1 } }]);
    const added = first.columns.at(-1)!;
    expect(added.stored).toBe("col-x000000000");
    expect(diffCatalogs(renamed, first)).toMatchObject([{ op: "add-column", id: added.id, name: old.stored, type: "formula" }]);
    expect(apply(renamed, diffCatalogs(renamed, first))).toEqual(first);
    expect(diffCatalogs(first, apply(first, [formula(2)]))).toEqual([formula(2)]);
  });

  it("writes whole records for two names that change places", () => {
    const names = new Map([["tbl-people0000", "tasks"], ["tbl-tasks00000", "people"]]);
    const after = { ...CONTRACT_CATALOG, tables: CONTRACT_CATALOG.tables.map((table) => ({ ...table, name: names.get(table.id) ?? table.name })) };
    const changes = diffCatalogs(CONTRACT_CATALOG, after);
    expect(changes).toMatchObject([{ op: "set-records", tables: [{ name: "tasks" }, { name: "people" }] }]);
    expect(apply(CONTRACT_CATALOG, changes)).toEqual(after);
  });

  it("writes whole records for a large difference", () => {
    const columns = Array.from({ length: 250 }, (_one, n) => ({ id: `col-${String(n).padStart(10, "0")}`, table: "tbl-people0000", name: `c${n}`, stored: `c${n}`, type: "text", order: n }));
    const after = { ...CONTRACT_CATALOG, columns: [...CONTRACT_CATALOG.columns, ...columns] };
    expect(diffCatalogs(CONTRACT_CATALOG, after)).toEqual([{ op: "set-records", columns }]);
  });

  it("refuses a catalog with a record less, and a catalog of a different workspace", () => {
    expect(() => diffCatalogs(CONTRACT_CATALOG, { ...CONTRACT_CATALOG, columns: CONTRACT_CATALOG.columns.slice(1) })).toThrow("A drop keeps the record");
    expect(() => diffCatalogs(CONTRACT_CATALOG, { ...CONTRACT_CATALOG, workspace: "w" })).toThrow("different workspaces");
  });
});

describe("versions and proposals", () => {
  it("replays each version of a catalog from its version documents", () => {
    fc.assert(
      fc.property(both, fc.array(steps, { maxLength: 4 }), (first, saves) => {
        const docs = [first];
        const versions = [{ version: 1, changes: firstChanges(algebra, first) }];
        for (const [n, list] of saves.entries()) {
          const { changes, after } = walk(docs.at(-1)!, list, 100 * n);
          docs.push(after);
          versions.push({ version: versions.length + 1, changes });
        }
        const stored = versions.map((step) => {
          const read = readVersion<SchemaChange, "catalog">(JSON.parse(JSON.stringify({ ...step, id: versionId("w", step.version), catalog: "w", at: AT, by: "ada" })), { subject: "catalog", ...algebra });
          if (read.tag === "err") throw new Error(JSON.stringify(read.error));
          return read.value satisfies VersionDoc<SchemaChange, "catalog">;
        });
        for (const [n, doc] of docs.entries()) {
          const replayed = replayAt(algebra, stored.toReversed(), n + 1);
          expect(replayed.tag === "ok" && sorted(replayed.value)).toEqual(sorted(doc));
        }
      }),
      { seed: seedOf("datastore algebra: versions"), numRuns: 50 },
    );
  });

  const contract = schemaAlgebra("contract");
  const changes: readonly SchemaChange[] = [
    { op: "rename-table", table: "tbl-people0000", name: "persons" },
    { op: "add-column", id: "col-x000000000", table: "tbl-people0000", name: "nick", type: "text" },
    { op: "rename-column", column: "col-x000000000", name: "alias" },
  ];
  const proposal: ProposalDoc<SchemaChange> = { id: proposalId("c", 1), subject: "c", number: 1, base: 1, at: AT, by: "agent", note: "Better names", changes, decisions: ["open", "open", "open"] };

  it("keeps some changes of a proposal, on a head that is newer than the base", () => {
    expect(readProposal<SchemaChange>(proposal, contract)).toEqual({ tag: "ok", value: proposal });
    const head = apply(CONTRACT_CATALOG, [{ op: "drop-link", link: "lnk-teams00000" }]);
    const decided = decide(contract, { version: 2, doc: head }, proposal, [1, 2], CONTRACT_CATALOG);
    expect(decided).toMatchObject({ tag: "ok", value: { decisions: ["dropped", "kept", "kept"], rebased: { base: 1, head: 2 } } });
    if (decided.tag === "err") return;
    expect(decided.value.doc).toEqual(apply(head, changes.slice(1)));
    expect(apply(head, decided.value.changes)).toEqual(decided.value.doc);
  });

  it("changes nothing when a kept change needs a dropped one, or the head does not have the record", () => {
    expect(decide(contract, { version: 1, doc: CONTRACT_CATALOG }, proposal, [2])).toMatchObject({ tag: "err", error: { kind: "misfit", problems: [{ code: "NO_RECORD", change: 0 }] } });
  });

  it("refuses a version and a proposal with a change of a wrong form", () => {
    expect(readProposal({ ...proposal, changes: [{ op: "rename-table", table: "people", name: "x" }], decisions: ["open"] }, contract)).toMatchObject({ tag: "err", error: [{ path: "/changes/0" }] });
  });

  it("reads a catalog from data, and gives each problem of its form, its workspace and its rules", () => {
    expect(contract.read(JSON.parse(JSON.stringify(CONTRACT_CATALOG)))).toEqual({ tag: "ok", value: CONTRACT_CATALOG });
    expect(contract.read({ ...CONTRACT_CATALOG, links: 1 })).toMatchObject({ tag: "err", error: [{ code: "BAD_CATALOG", message: expect.stringContaining('"/links"') }] });
    expect(algebra.read(CONTRACT_CATALOG)).toMatchObject({ tag: "err", error: [{ code: "BAD_CATALOG" }] });
    const broken = contract.read({ ...CONTRACT_CATALOG, links: [] });
    expect(broken).toMatchObject({ tag: "err", error: expect.arrayContaining([expect.objectContaining({ code: "BROKEN_RULE", problem: expect.objectContaining({ rule: "C5" }) })]) });
  });
});

describe("the words of a change", () => {
  it("have the names of the catalog before the change", () => {
    expect(
      changeWords(schemaAlgebra("contract"), CONTRACT_CATALOG, [
        { op: "rename-table", table: "tbl-people0000", name: "persons" },
        { op: "rename-column", column: "col-peopname00", name: "full name" },
        { op: "set-column", column: "col-peopname00", type: "link", required: false },
        { op: "drop-link", link: "lnk-owned00000" },
        { op: "restore", record: "col-peopold000", parts: [] },
        { op: "set-link", link: "lnk-notes00000", onDelete: "refuse" },
      ]),
    ).toEqual([
      'Rename the table "people" to "persons"',
      'Rename the column "name" of "persons" to "full name"',
      'Change the column "full name" of "persons": the type link, not required',
      'Drop the link "owned" from "persons" to "tasks"',
      'Restore the column "old" of "persons"',
      'Change the link "notes" from "persons" to "notes": the delete rule refuse',
    ]);
  });

  it("have the id of a record that the catalog does not have, and the count of whole records", () => {
    const words = (change: SchemaChange): string => changeText(change, CONTRACT_CATALOG);
    expect(words({ op: "drop-table", table: "tbl-none000000" })).toBe('Drop the table "tbl-none000000"');
    expect(words({ op: "drop-column", column: "col-none000000" })).toBe('Drop the column "col-none000000"');
    expect(words({ op: "drop-link", link: "lnk-none000000" })).toBe('Drop the link "lnk-none000000"');
    expect(words({ op: "set-records", tables: CONTRACT_CATALOG.tables.slice(0, 1) })).toBe("Write 1 whole record");
    expect(words({ op: "set-records", columns: CONTRACT_CATALOG.columns.slice(0, 1), links: CONTRACT_CATALOG.links.slice(0, 1) })).toBe("Write 2 whole records");
  });

  it("are a text for each change of a random walk, with no id of a record that the catalog has", () => {
    fc.assert(
      fc.property(both, steps, (before, list) => {
        const { changes, catalogs: after } = walk(before, list);
        for (const [n, change] of changes.entries()) {
          const words = changeText(change, after[n - 1] ?? before);
          expect(words).toMatch(/^(Add|Rename|Change|Move|Drop|Restore|Write) /);
          expect(words).not.toMatch(/(tbl|col|lnk|nsp|ctr|fld|key|idx|rul|rel|fea)-/);
        }
      }),
      { seed: seedOf("datastore algebra: words"), numRuns: 100 },
    );
  });
});
