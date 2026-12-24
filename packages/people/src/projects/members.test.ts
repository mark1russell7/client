// The members of a project as rows: the kinds of a host, the row id, the add order and the loop check.
import { describe, expect, it } from "vitest";
import { isMemberRef, memberCounts, membershipId, membershipOf, orderMemberships, PROJECT_MEMBER_KIND, PROJECT_REF_MAX, projectCycle, type MemberKind } from "./index.js";

const KINDS: readonly MemberKind[] = [
  { kind: "note", title: "Note", group: "Notes" },
  { kind: "table", title: "Table", group: "Tables", isRef: (ref) => /^[a-z]+\/[a-z]+$/.test(ref) },
  PROJECT_MEMBER_KIND,
];

describe("the kinds of a host", () => {
  it("takes a good ref of each kind", () => {
    for (const [kind, ref] of [["note", "any text"], ["table", "garden/plants"], ["project", "20261205-180000-p3"]] as const) expect([kind, isMemberRef(KINDS, kind, ref)]).toEqual([kind, true]);
  });

  it("refuses an unknown kind, an empty or a long ref, and a ref of the wrong form", () => {
    for (const [kind, ref] of [["song", "a"], ["note", ""], ["note", "a".repeat(PROJECT_REF_MAX + 1)], ["table", "plants"], ["project", "../x"]] as const) expect([kind, isMemberRef(KINDS, kind, ref)]).toEqual([kind, false]);
  });

  it("counts the members in the order of the kinds, with the title of the group", () => {
    expect(memberCounts(KINDS, [{ kind: "project" }, { kind: "note" }, { kind: "note" }, { kind: "song" }])).toEqual([
      { kind: "note", title: "Notes", count: 2 },
      { kind: "project", title: "Sub-projects", count: 1 },
    ]);
  });
});

describe("the rows of the relation", () => {
  it("gives one row id for each project, kind and ref", () => {
    const id = membershipId("20261205-180000-p3", "item", "garden/P1");
    expect(membershipId("20261205-180000-p3", "item", "garden/P1")).toBe(id);
    expect(id).toMatch(/^20261205-180000-p3-[0-9a-f]{16}$/);
    expect(new Set([id, membershipId("20261205-180000-p4", "item", "garden/P1"), membershipId("20261205-180000-p3", "app", "garden/P1"), membershipId("20261205-180000-p3", "item", "garden/P2")]).size).toBe(4);
  });

  it("reads a stored row, and gives undefined for a value that is not a row", () => {
    expect(membershipOf({ project: "p", kind: "item", ref: "a/b", by: "ann", at: "2026-12-05T18:00:00Z", n: 2, note: "kept" })).toEqual({ project: "p", kind: "item", ref: "a/b", by: "ann", at: "2026-12-05T18:00:00Z", n: 2 });
    expect(membershipOf({ project: "p", kind: "item", ref: "a", n: Number.NaN })).toEqual({ project: "p", kind: "item", ref: "a", by: "", at: "", n: 0 });
    expect(membershipOf({ project: "p", kind: "item" })).toBeUndefined();
    expect(membershipOf({ kind: "item", ref: "a" })).toBeUndefined();
    expect(membershipOf("text")).toBeUndefined();
  });

  it("keeps the add order by number, not by the time or the ref", () => {
    const rows = [
      { n: 2, at: "2026-12-01T00:00:00Z", kind: "note", ref: "a" },
      { n: 0, at: "2026-12-09T00:00:00Z", kind: "note", ref: "c" },
      { n: 1, at: "2026-12-05T00:00:00Z", kind: "item", ref: "b" },
    ];
    expect(orderMemberships(rows).map((row) => row.ref)).toEqual(["c", "b", "a"]);
    expect(rows.map((row) => row.ref)).toEqual(["a", "c", "b"]);
  });
});

describe("the loop check of a project in a project", () => {
  const chain = [{ from: "a", to: "b" }, { from: "b", to: "c" }];

  it("gives no loop for a chain and for two paths to one project", () => {
    expect(projectCycle(chain)).toBeUndefined();
    expect(projectCycle([...chain, { from: "a", to: "c" }], "a")).toBeUndefined();
  });

  it("gives the loop that an add makes, and a project that holds itself", () => {
    expect(projectCycle([...chain, { from: "c", to: "a" }], "a")).toEqual(["a", "b", "c"]);
    expect(projectCycle([{ from: "a", to: "a" }], "a")).toEqual(["a"]);
    expect(projectCycle([{ from: "a", to: "a" }])).toEqual(["a"]);
  });

  it("does not stop an add for an old loop of other projects", () => {
    const old = [{ from: "x", to: "y" }, { from: "y", to: "x" }, { from: "z", to: "z" }];
    expect(projectCycle([...old, ...chain], "a")).toBeUndefined();
    expect(projectCycle([...old, ...chain])).toBeDefined();
  });
});
