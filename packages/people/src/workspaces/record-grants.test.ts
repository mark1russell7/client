// The grants on one record: a share of one table, workflow, unit or file with another workspace, through the access engine.
import { describe, expect, it } from "vitest";
import { homeOfScope, recordGrantState, recordGrantWaitsFor, recordLists, recordScope, type RecordRef } from "@procedures/access/workspaces";
import { addRecordGrant, applyWorkspaceChange, approveRecordGrant, canAccessRecord, canRead, canReadRecord, canWriteRecord, parseModel, recordGrantProblems, removeRecordGrant, sharedWith, viewGrantsTo, VIEW_COLUMNS_MAX, wholeRecords, type RecordGrant, type RecordGrantModel } from "./index.js";

const AT = "2026-12-20T09:00:00Z";
const LATER = "2026-12-20T10:00:00Z";

// Tech has one owner (ann), a member (bo) and a reader (cy). Sales has an owner (di), a member (ed) and a reader (fy).
// Ops has a grant to write in Sales, so that a test can show that grants do not chain.
const BASE: RecordGrantModel = {
  people: ["ann", "bo", "cy", "di", "ed", "fy", "gil"].map((id) => ({ id, title: id.toUpperCase(), identities: [id] })),
  workspaces: [
    { id: "hidden", title: "Hidden", members: [{ person: "ann", role: "owner" }], budget: { share: 10 } },
    { id: "tech", title: "Technical", members: [{ person: "ann", role: "owner" }, { person: "bo", role: "member" }, { person: "cy", role: "reader" }], budget: { share: 40 } },
    { id: "sales", title: "Sales", members: [{ person: "di", role: "owner" }, { person: "ed", role: "member" }, { person: "fy", role: "reader" }], budget: { share: 40 } },
    { id: "ops", title: "Ops", members: [{ person: "gil", role: "owner" }], budget: { share: 10 } },
  ],
  grants: [{ from: "ops", to: "sales", access: ["read", "write"] }],
  labels: { rules: [], fallback: "hidden" },
};

const PARTS: RecordRef = { kind: "table", id: "parts" };
const PRICES: RecordRef = { kind: "table", id: "prices" };

/** This function gives the model with one active grant of the table `parts` of Tech to Sales. */
function shared(access: RecordGrant["access"]): RecordGrantModel {
  const result = addRecordGrant(BASE, { record: PARTS, home: "tech", grantee: "sales", access, why: "Sales quotes from the parts list.", by: "ann", at: AT });
  if (!result.ok) throw new Error(result.problem);
  return { ...BASE, recordGrants: result.recordGrants };
}

describe("the read of a shared record", () => {
  it("lets each person of the grantee read the shared table, and refuses an unshared table", () => {
    const model = shared(["read"]);
    for (const person of ["di", "ed", "fy"]) {
      expect(canReadRecord(model, person, "tech", PARTS), person).toBe(true);
      expect(canReadRecord(model, person, "tech", PRICES), person).toBe(false);
    }
    // The grant opens one record, not the home.
    expect(canRead(model, "ed", ["tech"])).toBe(false);
    expect(canReadRecord(BASE, "ed", "tech", PARTS)).toBe(false);
  });

  it("keeps the home label: each person of the home keeps the rights, and a person outside both reads nothing", () => {
    const model = shared(["read"]);
    expect(canWriteRecord(model, "ann", "tech", PARTS)).toBe(true);
    expect(canWriteRecord(model, "bo", "tech", PARTS)).toBe(true);
    expect(canReadRecord(model, "cy", "tech", PARTS)).toBe(true);
    expect(canWriteRecord(model, "cy", "tech", PARTS)).toBe(false);
    expect(canReadRecord(model, "gil", "tech", PARTS)).toBe(false);
    expect(canReadRecord(model, undefined, "tech", PARTS)).toBe(false);
    expect(canReadRecord(model, "ann", "nowhere", PARTS)).toBe(false);
  });

  it("refuses a write with a read grant, and cuts a write grant to the role in the grantee", () => {
    const read = shared(["read"]);
    expect(canWriteRecord(read, "di", "tech", PARTS)).toBe(false);
    expect(canWriteRecord(read, "ed", "tech", PARTS)).toBe(false);
    const write = shared(["read", "write"]);
    expect(canWriteRecord(write, "di", "tech", PARTS)).toBe(true);
    expect(canWriteRecord(write, "ed", "tech", PARTS)).toBe(true);
    // A reader of the grantee only reads, also with a write grant.
    expect(canReadRecord(write, "fy", "tech", PARTS)).toBe(true);
    expect(canWriteRecord(write, "fy", "tech", PARTS)).toBe(false);
    // A grant with write only gives no read, as a grant between workspaces.
    const only = shared(["write"]);
    expect(canReadRecord(only, "ed", "tech", PARTS)).toBe(false);
    expect(canWriteRecord(only, "ed", "tech", PARTS)).toBe(true);
  });

  it("ends the read at once when the grant is removed", () => {
    const model = shared(["read", "write"]);
    expect(canReadRecord(model, "ed", "tech", PARTS)).toBe(true);
    const removed = removeRecordGrant(model, { record: PARTS, home: "tech", grantee: "sales", by: "di", at: LATER });
    expect(removed).toMatchObject({ ok: true, state: "removed", recordGrants: [] });
    const after: RecordGrantModel = { ...model, recordGrants: removed.ok ? removed.recordGrants : [] };
    expect(canReadRecord(after, "ed", "tech", PARTS)).toBe(false);
    expect(canWriteRecord(after, "ed", "tech", PARTS)).toBe(false);
    expect(recordLists(after).has(recordScope("tech", PARTS))).toBe(false);
    // The people of the home keep their rights.
    expect(canWriteRecord(after, "bo", "tech", PARTS)).toBe(true);
  });

  it("gives an automation of the grantee the access of the grant, and does not chain a grant into the grantee", () => {
    const model = shared(["read"]);
    expect(canAccessRecord(model, "sales", "read", "tech", PARTS)).toBe(true);
    expect(canAccessRecord(model, "sales", "write", "tech", PARTS)).toBe(false);
    // Ops reads and writes Sales through a grant between workspaces. That grant gives Ops nothing on the record that Sales gets.
    expect(canAccessRecord(model, "ops", "read", "tech", PARTS)).toBe(false);
    expect(canAccessRecord(model, "nowhere", "read", "tech", PARTS)).toBe(false);
    // The home acts on its own record.
    expect(canAccessRecord(model, "tech", "write", "tech", PARTS)).toBe(true);
  });

  it("lists the records that a person reads only through a grant", () => {
    const model = shared(["read"]);
    expect(sharedWith(model, "ed").map((grant) => grant.record.id)).toEqual(["parts"]);
    expect(sharedWith(model, "ed", "workflow")).toEqual([]);
    // A person of the home reads the record through the home, so it is not a share for that person.
    expect(sharedWith(model, "bo")).toEqual([]);
    expect(sharedWith(model, "gil")).toEqual([]);
  });

  it("gives the scope of a record and reads its home back", () => {
    expect(recordScope("tech", { kind: "file", id: "docs/a:b.md" })).toBe("record:tech:file:docs/a:b.md");
    expect(homeOfScope("record:tech:file:docs/a:b.md")).toBe("tech");
    expect(homeOfScope("workspace:tech")).toBeUndefined();
    expect(homeOfScope("record:Bad Id:table:x")).toBeUndefined();
    expect(homeOfScope("record:tech")).toBeUndefined();
  });
});

describe("the approval of a record grant by the owners of the home", () => {
  const twoOwners: RecordGrantModel = {
    ...BASE,
    workspaces: BASE.workspaces.map((space) => (space.id === "tech" ? { ...space, members: [...space.members, { person: "gil", role: "owner" as const }] } : space)),
  };

  it("keeps a grant of a member waiting until each owner approves it, and gives no right while it waits", () => {
    const asked = addRecordGrant(twoOwners, { record: PARTS, home: "tech", grantee: "sales", access: ["read"], why: "A quote.", by: "bo", at: AT });
    expect(asked).toMatchObject({ ok: true, state: "waiting" });
    let model: RecordGrantModel = { ...twoOwners, recordGrants: asked.ok ? asked.recordGrants : [] };
    expect(recordGrantWaitsFor(model, model.recordGrants![0]!)).toEqual(["ann", "gil"]);
    expect(canReadRecord(model, "ed", "tech", PARTS)).toBe(false);

    const first = approveRecordGrant(model, { record: PARTS, home: "tech", grantee: "sales", by: "ann", at: LATER });
    expect(first).toMatchObject({ ok: true, state: "waiting" });
    model = { ...model, recordGrants: first.ok ? first.recordGrants : [] };
    expect(canReadRecord(model, "ed", "tech", PARTS)).toBe(false);

    const second = approveRecordGrant(model, { record: PARTS, home: "tech", grantee: "sales", by: "gil", at: LATER });
    expect(second).toMatchObject({ ok: true, state: "active" });
    model = { ...model, recordGrants: second.ok ? second.recordGrants : [] };
    expect(canReadRecord(model, "ed", "tech", PARTS)).toBe(true);
  });

  it("approves at once the grant of the only owner, and waits again for a new owner", () => {
    const model = shared(["read"]);
    expect(recordGrantState(model, model.recordGrants![0]!)).toBe("active");
    const grown: RecordGrantModel = { ...model, workspaces: twoOwners.workspaces };
    expect(recordGrantState(grown, grown.recordGrants![0]!)).toBe("waiting");
    expect(canReadRecord(grown, "ed", "tech", PARTS)).toBe(false);
  });

  it("refuses an approval of a person who is not an owner of the home, and a second approval of one owner", () => {
    const asked = addRecordGrant(twoOwners, { record: PARTS, home: "tech", grantee: "sales", access: ["read"], why: "A quote.", by: "ann", at: AT });
    const model: RecordGrantModel = { ...twoOwners, recordGrants: asked.ok ? asked.recordGrants : [] };
    const act = { record: PARTS, home: "tech", grantee: "sales", at: LATER };
    expect(approveRecordGrant(model, { ...act, by: "di" })).toMatchObject({ ok: false, problem: expect.stringContaining("is not an owner of \"tech\"") });
    expect(approveRecordGrant(model, { ...act, by: "ann" })).toMatchObject({ ok: false, problem: expect.stringContaining("already approved") });
    expect(approveRecordGrant(model, { ...act, grantee: "ops", by: "gil" })).toMatchObject({ ok: false, problem: expect.stringContaining("has no grant") });
  });

  it("refuses a share by a person who does not write the home, a second grant of one pair and a grant with no reason", () => {
    const request = { record: PARTS, home: "tech", grantee: "sales", access: ["read"] as const, why: "A quote.", at: AT };
    expect(addRecordGrant(BASE, { ...request, by: "cy" })).toMatchObject({ ok: false, problem: expect.stringContaining('"cy" does not write "tech"') });
    expect(addRecordGrant(BASE, { ...request, by: "ed" })).toMatchObject({ ok: false });
    expect(addRecordGrant(BASE, { ...request, by: "ann", why: "  " })).toMatchObject({ ok: false, problem: expect.stringContaining("reason") });
    expect(addRecordGrant(shared(["read"]), { ...request, by: "ann" })).toMatchObject({ ok: false, problem: expect.stringContaining("already has a grant") });
    expect(addRecordGrant(BASE, { ...request, grantee: "tech", by: "ann" })).toMatchObject({ ok: false, problem: expect.stringContaining("already read its records") });
    expect(addRecordGrant(BASE, { ...request, home: "hidden", by: "ann" })).toMatchObject({ ok: false, problem: expect.stringContaining("fallback") });
  });

  it("lets an owner of the home, an owner of the grantee or the maker remove a grant, and no one else", () => {
    const model = shared(["read"]);
    const act = { record: PARTS, home: "tech", grantee: "sales", at: LATER };
    for (const by of ["ann", "di"]) expect(removeRecordGrant(model, { ...act, by }), by).toMatchObject({ ok: true });
    for (const by of ["bo", "ed", "gil"]) expect(removeRecordGrant(model, { ...act, by }), by).toMatchObject({ ok: false });
  });
});

describe("the record grants of a parsed model", () => {
  const file = (recordGrants: unknown): Record<string, unknown> => ({ ...BASE, recordGrants });
  const good = { record: { kind: "table", id: "parts" }, home: "tech", grantee: "sales", access: ["read"], why: "A quote.", by: "ann", at: AT, approvals: [{ person: "ann", at: AT }] };

  it("parses the record grants, and a file with none gives a model with no field", () => {
    const parsed = parseModel(file([good]));
    expect(parsed.problems).toEqual([]);
    expect(parsed.model?.recordGrants).toEqual([good]);
    expect(canReadRecord(parsed.model!, "ed", "tech", PARTS)).toBe(true);
    expect("recordGrants" in parseModel({ ...BASE }).model!).toBe(false);
  });

  it("refuses a bad record grant, so a host uses no part of the model", () => {
    expect(parseModel(file([{ ...good, record: { kind: "board", id: "b1" } }])).problems.join(" ")).toContain('the kind "board"');
    expect(parseModel(file([{ ...good, grantee: "nowhere" }])).problems.join(" ")).toContain('"nowhere" is not a workspace');
    expect(parseModel(file([good, good])).problems.join(" ")).toContain("two times");
    expect(parseModel(file([{ ...good, access: ["admin"] }])).problems.join(" ")).toContain('the access "admin"');
    expect(parseModel(file([{ ...good, at: "today" }])).problems.join(" ")).toContain("ISO time");
    expect(parseModel(file([{ ...good, approvals: [{ person: "ann" }] }])).problems.join(" ")).toContain("approvals[0]");
    expect(parseModel(file({})).problems.join(" ")).toContain('Give "recordGrants" as a list.');
    expect(parseModel(file([{ ...good, home: 4 }])).model).toBeUndefined();
  });

  it("drops the record grants of a removed workspace with it", () => {
    const model = shared(["read"]);
    const after = applyWorkspaceChange(model, { kind: "remove", workspace: "sales", by: "di", at: LATER, why: "Gone." } as never) as RecordGrantModel;
    expect(after.recordGrants).toEqual([]);
    expect(recordGrantProblems(after)).toEqual([]);
  });
});

describe("a grant of a view of a table", () => {
  const VIEW = { columns: ["name"], rows: { count: 4 } };
  const [whole] = shared(["read"]).recordGrants!;
  const viewed: RecordGrantModel = { ...BASE, recordGrants: [{ ...whole!, view: VIEW }] };

  it("never opens the whole table, for no person and for no automation", () => {
    expect(canReadRecord(shared(["read"]), "ed", "tech", PARTS)).toBe(true);
    for (const person of ["di", "ed", "fy", "gil"]) expect(canReadRecord(viewed, person, "tech", PARTS), person).toBe(false);
    expect(canAccessRecord(shared(["read"]), "sales", "read", "tech", PARTS)).toBe(true);
    expect(canAccessRecord(viewed, "sales", "read", "tech", PARTS)).toBe(false);
    expect(sharedWith(viewed, "ed")).toEqual([]);
    expect(canReadRecord(viewed, "cy", "tech", PARTS)).toBe(true);
  });

  it("is in the list of the views of each reader of the grantee, and of no other person", () => {
    for (const person of ["di", "ed", "fy"]) expect(viewGrantsTo(viewed, person), person).toEqual(viewed.recordGrants);
    for (const person of ["ann", "gil", undefined]) expect(viewGrantsTo(viewed, person), person ?? "anonymous").toEqual([]);
    expect(viewGrantsTo(shared(["read"]), "ed")).toEqual([]);
    expect(viewGrantsTo({ ...viewed, recordGrants: [{ ...whole!, view: VIEW, approvals: [] }] }, "ed")).toEqual([]);
    expect(viewGrantsTo({ ...viewed, recordGrants: [{ ...whole!, view: VIEW, grantee: "tech" }] }, "ann")).toEqual([]);
  });

  it("leaves the model for the access engine, which has only the whole records", () => {
    const both = { ...viewed, recordGrants: [...viewed.recordGrants!, { ...whole!, record: PRICES }] };
    expect(wholeRecords(both).recordGrants).toEqual([both.recordGrants[1]]);
    expect(wholeRecords(both)).toBe(wholeRecords(both));
    expect(wholeRecords(BASE)).toBe(BASE);
  });

  it("comes with a new grant, and is only a view of a table, only to read, with 1 to 40 different columns", () => {
    const request = { record: PARTS, home: "tech", grantee: "sales", access: ["read"] as const, why: "Names only.", by: "ann", at: AT };
    expect(addRecordGrant(BASE, { ...request, view: VIEW })).toMatchObject({ ok: true, state: "active", grant: { view: VIEW } });
    const problem = (parts: Partial<typeof request> | { readonly view: object } | object): string => {
      const result = addRecordGrant(BASE, { ...request, view: VIEW, ...parts } as Parameters<typeof addRecordGrant>[1]);
      return result.ok ? "a grant" : result.problem;
    };
    const columns = (count: number): string[] => Array.from({ length: count }, (_, index) => `c${index}`);
    expect(problem({ access: ["read", "write"] })).toContain("a view is only to read");
    expect(problem({ record: { kind: "file", id: "a" } })).toContain("only a table has a view");
    expect(problem({ view: {} })).toContain("a view names its columns, a filter of its rows, or the two");
    expect(problem({ view: { columns: [] } })).toContain("a view names 1 to 40 columns");
    expect(problem({ view: { columns: columns(VIEW_COLUMNS_MAX + 1) } })).toContain("a view names 1 to 40 columns");
    expect(problem({ view: { columns: columns(VIEW_COLUMNS_MAX) } })).toBe("a grant");
    expect(problem({ view: { columns: ["name", "name"] } })).toContain("a view names a column two times");
    expect(problem({ view: { rows: { count: 4 } } })).toBe("a grant");
  });

  it("goes away with a bad view in a stored model, because a grant with no view opens the whole table", () => {
    const read = (view: unknown): ReturnType<typeof parseModel> => parseModel(JSON.parse(JSON.stringify({ ...BASE, recordGrants: [{ ...whole!, view }] })));
    expect(read(VIEW).model?.recordGrants).toEqual(viewed.recordGrants);
    for (const view of [null, "name", ["name"], { column: ["name"] }, { columns: "name" }, { columns: ["name", 4] }, { rows: "count" }, { columns: ["name"], rows: 4 }]) {
      expect(read(view).problems.join(" "), JSON.stringify(view)).toContain('give "view" as { columns, rows }');
    }
  });
});
