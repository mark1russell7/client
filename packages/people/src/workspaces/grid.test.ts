// The grid of people by workspaces, the rights of each role, the grant graph, the preview of a role change and the explain answers.
import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyWorkspaceChange, canRead, canWrite, explainPerson, explainRecord, grantGraph, isSharedWorkspace, personalOf, previewRoleChange, readable, readerCut, readersOf, roleRows, usersGrid, type MemberChangeRole, type PendingModel, type RecordGrantModel } from "./index.js";

const SEED = seedsFrom(process.env["SEED"], [seedOf("people-grid") | 0])[0]!;
const AT = "2026-12-21T12:00:00Z";

const MODEL: PendingModel & RecordGrantModel = {
  people: [
    { id: "ann", title: "Ann", identities: ["ann"] },
    { id: "bo", title: "Bo", identities: ["bo"] },
    { id: "cy", title: "Cy", identities: ["cy"] },
  ],
  workspaces: [
    { id: "ann", title: "Ann's own", members: [{ person: "ann", role: "owner" }], budget: { share: 10 } },
    { id: "north", title: "North", members: [{ person: "ann", role: "owner" }, { person: "bo", role: "member" }], budget: { share: 60 } },
    { id: "south", title: "South", members: [{ person: "bo", role: "owner" }, { person: "cy", role: "reader" }], budget: { share: 30 } },
    { id: "vault", title: "Vault", members: [{ person: "ann", role: "owner" }], budget: { share: 0 } },
  ],
  grants: [{ from: "north", to: "south", access: ["read"], why: "north reads the south reports", approvals: [{ person: "bo", at: AT }] }],
  pending: [{ from: "south", to: "north", access: ["write"], why: "south writes back" }],
  recordGrants: [
    { record: { kind: "table", id: "plans" }, home: "north", grantee: "south", access: ["read"], by: "ann", at: AT, approvals: [{ person: "ann", at: AT }] },
    { record: { kind: "file", id: "draft" }, home: "north", grantee: "south", access: ["read"], by: "ann", at: AT },
  ],
  labels: { rules: [{ when: { kind: "*" }, workspace: "north", why: "the rest goes north" }], fallback: "vault" },
};

describe("the grid of people by workspaces", () => {
  it("gives the role and the access of each person in each workspace", () => {
    const grid = usersGrid(MODEL);
    expect(grid.columns.map((column) => column.id)).toEqual(["ann", "north", "south", "vault"]);
    expect(grid.columns.find((column) => column.id === "north")).toEqual({ id: "north", title: "North", owners: ["ann"], members: 2, personal: null, fallback: false });
    expect(grid.columns.find((column) => column.id === "vault")?.fallback).toBe(true);
    const bo = grid.rows.find((row) => row.person === "bo");
    expect(bo?.cells.map((cell) => [cell.workspace, cell.role, cell.read, cell.write])).toEqual([
      ["ann", null, false, false],
      ["north", "member", true, true],
      ["south", "owner", true, true],
      ["vault", null, false, false],
    ]);
    expect(bo).toMatchObject({ reads: 2, writes: 2, owns: 1 });
    expect(grid.rows.find((row) => row.person === "cy")).toMatchObject({ reads: 1, writes: 0, owns: 0 });
  });

  it("marks a personal workspace: the id of a person who is its only owner", () => {
    expect(personalOf(MODEL, "ann")).toBe("ann");
    expect(personalOf(MODEL, "north")).toBeNull();
    // A second owner makes the workspace shared, so it is not personal.
    const shared = applyWorkspaceChange(MODEL, { id: "c1", kind: "member", workspace: "ann", person: "bo", role: "owner", by: "ann", at: AT, why: "share" });
    expect(personalOf(shared, "ann")).toBeNull();
    expect(personalOf(MODEL, "nowhere")).toBeNull();
  });

  it("agrees with the engine for each cell of random member sets", () => {
    const roles = fc.constantFrom<MemberChangeRole>("owner", "member", "reader", "none");
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom("ann", "bo", "cy"), fc.constantFrom("north", "south"), roles), { maxLength: 8 }), (steps) => {
        let model: PendingModel = MODEL;
        for (const [person, workspace, role] of steps) model = applyWorkspaceChange(model, { id: "c", kind: "member", workspace, person, role, by: "ann", at: AT, why: "draw" });
        for (const row of usersGrid(model).rows) {
          for (const cell of row.cells) {
            if (cell.read !== canRead(model, row.person, [cell.workspace]) || cell.write !== canWrite(model, row.person, cell.workspace)) return false;
            if (cell.role === "reader" && cell.write) return false;
          }
        }
        return true;
      }),
      { seed: SEED, numRuns: 200 },
    );
  });
});

describe("the rights of each role", () => {
  it("gives the rights of the engine, with the implied rights of admin", () => {
    const rights = Object.fromEntries(roleRows().map((role) => [role.role, role.rights.filter((right) => right.on).map((right) => `${right.right}:${right.via}`)]));
    expect(rights).toEqual({
      owner: ["read:implied", "write:implied", "share:implied", "admin:own"],
      member: ["read:own", "write:own"],
      reader: ["read:own"],
    });
    expect(roleRows().every((role) => role.builtIn && role.rights.length === 4)).toBe(true);
    expect(roleRows()[0]?.rights.find((right) => right.right === "share")?.from).toBe("admin");
  });
});

describe("the grant graph", () => {
  it("gives the active and the pending grants, with the owners that each waits for", () => {
    const graph = grantGraph(MODEL);
    expect(graph.edges).toEqual([
      { from: "north", to: "south", access: ["read"], state: "active", why: "north reads the south reports", waitsFor: [] },
      { from: "south", to: "north", access: ["write"], state: "pending", why: "south writes back", waitsFor: ["ann"] },
    ]);
    expect(graph.nodes.find((node) => node.id === "north")).toEqual({ id: "north", title: "North", in: 1, out: 1 });
    // The second record grant waits for the approval of ann, so only one is active.
    expect(graph.recordGrants).toBe(1);
  });
});

describe("the preview of a role change", () => {
  it("gives the gains, the losses and the readers before and after", () => {
    const up = previewRoleChange(MODEL, { workspace: "south", person: "cy", role: "member", by: "bo", at: AT });
    expect(up).toMatchObject({ ok: true, problems: [], before: "reader", after: "member", gains: [{ workspace: "south", access: "write" }], losses: [] });
    const out = previewRoleChange(MODEL, { workspace: "south", person: "cy", role: "none", by: "bo", at: AT });
    expect(out.losses).toEqual([{ workspace: "south", access: "read" }]);
    expect(out.readersBefore).toEqual(["bo", "cy"]);
    expect(out.readersAfter).toEqual(["bo"]);
  });

  it("refuses a change that leaves a workspace with no owner, and a change by a person who is not an owner", () => {
    const orphan = previewRoleChange(MODEL, { workspace: "south", person: "bo", role: "reader", by: "bo", at: AT });
    expect(orphan.ok).toBe(false);
    expect(orphan.problems.join(" ")).toMatch(/owner/);
    expect(orphan.gains).toEqual([]);
    const stranger = previewRoleChange(MODEL, { workspace: "north", person: "cy", role: "member", by: "cy", at: AT });
    expect(stranger.ok).toBe(true);
    const raise = previewRoleChange(MODEL, { workspace: "north", person: "bo", role: "owner", by: "cy", at: AT });
    expect(raise.ok).toBe(false);
  });

  it("keeps a personal workspace for its person: another owner cannot change its members", () => {
    const other = previewRoleChange(MODEL, { workspace: "ann", person: "bo", role: "reader", by: "bo", at: AT });
    expect(other.ok).toBe(false);
    expect(other.problems).toContain('"ann" is the personal workspace of "ann". Only "ann" changes its members.');
    const own = previewRoleChange(MODEL, { workspace: "ann", person: "bo", role: "reader", by: "ann", at: AT });
    expect(own.ok).toBe(true);
    expect(own.notes).toEqual(['"bo" then reads the personal records of "ann".']);
  });

  it("refuses an unknown role", () => {
    const bad = previewRoleChange(MODEL, { workspace: "north", person: "cy", role: "boss" as MemberChangeRole, by: "ann", at: AT });
    expect(bad.ok).toBe(false);
  });

  it("gives gains and losses that are the difference of the engine before and after, for random changes", () => {
    fc.assert(
      fc.property(fc.constantFrom("ann", "bo", "cy"), fc.constantFrom("north", "south", "vault"), fc.constantFrom<MemberChangeRole>("owner", "member", "reader", "none"), fc.constantFrom("ann", "bo"), (person, workspace, role, by) => {
        const preview = previewRoleChange(MODEL, { workspace, person, role, by, at: AT });
        if (!preview.ok) return preview.gains.length === 0 && preview.losses.length === 0;
        const after = applyWorkspaceChange(MODEL, { id: "p", kind: "member", workspace, person, role, by, at: AT, why: "draw" });
        const changed = (model: PendingModel, access: "read" | "write"): boolean => (access === "read" ? canRead(model, person, [workspace]) : canWrite(model, person, workspace));
        // Only the cell of the change can move, and each move is in the list of its direction.
        for (const access of ["read", "write"] as const) {
          const before = changed(MODEL, access);
          const next = changed(after, access);
          const listed = (next ? preview.gains : preview.losses).some((one) => one.workspace === workspace && one.access === access);
          if (before !== next && !listed) return false;
        }
        return [...preview.gains, ...preview.losses].every((one) => one.workspace === workspace) && preview.owners.length > 0;
      }),
      { seed: SEED, numRuns: 200 },
    );
  });
});

describe("the explain answers", () => {
  it("tells what a person can do in each workspace, and the records that other workspaces share", () => {
    const cy = explainPerson(MODEL, "cy");
    expect(cy?.rows.find((row) => row.workspace === "south")).toEqual({ workspace: "south", title: "South", role: "reader", read: true, write: false, why: '"cy" is a reader: only reads in "south".' });
    expect(cy?.rows.find((row) => row.workspace === "north")?.why).toBe('"cy" has no membership in "north", so no access.');
    // The approved record grant into south shares one table of north. The grant that waits gives nothing.
    expect(cy?.shared).toEqual([{ home: "north", kind: "table", id: "plans", access: ["read"], via: "south" }]);
    expect(cy?.grantRule).toMatch(/no right/);
    expect(explainPerson(MODEL, "nobody")).toBeUndefined();
  });

  it("tells who reads a record, with the intersection rule for several labels", () => {
    const one = explainRecord(MODEL, ["south"]);
    expect(one.readers.filter((reader) => reader.read).map((reader) => reader.person)).toEqual(["bo", "cy"]);
    expect(one.readers.find((reader) => reader.person === "bo")?.write).toBe(true);
    const both = explainRecord(MODEL, ["north", "south"]);
    expect(both.readers.filter((reader) => reader.read).map((reader) => reader.person)).toEqual(["bo"]);
    expect(both.readers.find((reader) => reader.person === "cy")?.why).toBe('"cy" does not read "north". A record with several labels needs each of them.');
    expect(both.readers.every((reader) => !reader.write)).toBe(true);
    expect(explainRecord(MODEL, ["gone"]).unknown).toEqual(["gone"]);
    expect(explainRecord(MODEL, []).readers.every((reader) => !reader.read)).toBe(true);
  });

  it("agrees with readersOf of the engine for random label sets", () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.constantFrom("ann", "north", "south", "vault"), { maxLength: 4 }), (labels) => {
        const shown = explainRecord(MODEL, labels).readers.filter((reader) => reader.read).map((reader) => reader.person).sort();
        const engine = labels.length === 0 ? [] : [...readersOf(MODEL, labels)].sort();
        return JSON.stringify(shown) === JSON.stringify(engine);
      }),
      { seed: SEED, numRuns: 100 },
    );
  });
});

describe("the cut of a reader who is not the owner", () => {
  it("keeps the workspaces that the reader reads, their people, and the grants between them", () => {
    const cut = readerCut(MODEL, "cy");
    expect(cut.workspaces.map((space) => space.id)).toEqual(["south"]);
    expect(cut.people.map((person) => person.id)).toEqual(["bo", "cy"]);
    // The grants of north and south have one end out of the cut, so they go.
    expect(cut.grants).toEqual([]);
    expect(cut.pending).toEqual([]);
    expect(cut.recordGrants).toEqual([]);
    // The personal workspace of ann is not in the cut of bo, so bo does not see it in the grid.
    expect(usersGrid(readerCut(MODEL, "bo")).columns.map((column) => column.id)).toEqual(["north", "south"]);
    expect(readerCut(MODEL, "bo").grants).toHaveLength(1);
  });

  it("never shows a workspace that the reader does not read, nor a person of no shown workspace, for random member sets", () => {
    const roles = fc.constantFrom<MemberChangeRole>("owner", "member", "reader", "none");
    fc.assert(
      fc.property(fc.array(fc.tuple(fc.constantFrom("ann", "bo", "cy"), fc.constantFrom("north", "south"), roles), { maxLength: 8 }), fc.constantFrom("ann", "bo", "cy"), (steps, reader) => {
        let model: PendingModel & RecordGrantModel = MODEL;
        for (const [person, workspace, role] of steps) model = applyWorkspaceChange(model, { id: "c", kind: "member", workspace, person, role, by: "ann", at: AT, why: "draw" });
        const cut = readerCut(model, reader);
        const reads = readable(model, reader);
        const shown = new Set(cut.workspaces.map((space) => space.id));
        if (![...shown].every((id) => reads.has(id)) || shown.size !== reads.size) return false;
        const members = new Set(cut.workspaces.flatMap((space) => space.members.map((member) => member.person)));
        if (!cut.people.every((person) => person.id === reader || members.has(person.id))) return false;
        return [...cut.grants, ...(cut.pending ?? [])].every((grant) => shown.has(grant.from) && shown.has(grant.to));
      }),
      { seed: SEED, numRuns: 200 },
    );
  });
});

describe("the kind of a workspace", () => {
  const change = (model: PendingModel, workspace: string, person: string, role: MemberChangeRole | "none"): PendingModel =>
    applyWorkspaceChange(model, { id: "c", kind: "member", workspace, person, role: role as MemberChangeRole, by: "ann", at: AT, why: "help" }) as PendingModel;

  it("is shared with two members, and never for a personal workspace, a workspace of one or an unknown id", () => {
    expect(["north", "south", "ann", "vault", "none"].filter((id) => isSharedWorkspace(MODEL, id))).toEqual(["north", "south"]);
  });

  it("keeps a personal workspace personal when it opens to another person", () => {
    expect(isSharedWorkspace(change(MODEL, "ann", "bo", "reader"), "ann")).toBe(false);
  });

  it("changes with the members", () => {
    expect(isSharedWorkspace(change(MODEL, "vault", "bo", "member"), "vault")).toBe(true);
  });
});

describe("the explain answer of a shared view", () => {
  it("tells that the person reads only a view of the table", () => {
    const [plans] = MODEL.recordGrants!;
    const viewed = { ...MODEL, recordGrants: [{ ...plans!, view: { columns: ["name"] } }] };
    expect(explainPerson(viewed, "cy")?.shared).toStrictEqual([{ home: "north", kind: "table", id: "plans", access: ["read"], view: true, via: "south" }]);
  });
});
