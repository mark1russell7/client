// The join tree: the scope of a join, the canonical join of each set of sides, sub-workspaces and their checks.
import { describe, expect, it } from "vitest";
import { canAccess, isJoin, joinNotes, joinProblems, joinScope, joinSides, joinTree, modelProblems, readable, type Grant, type Workspace, type WorkspaceModel } from "./index.js";

const space = (id: string, extra: Partial<Workspace> = {}): Workspace => ({ id, title: id, members: [{ person: "ada", role: "owner" }], budget: { share: 0 }, ...extra });

/** A made-up model: two sides, the full canonical join of them, a directional child that reads one side and writes the other, and a vault. */
function model(workspaces: readonly Workspace[], grants: readonly Grant[]): WorkspaceModel {
  return {
    people: [
      { id: "ada", title: "Ada", identities: ["ada"] },
      { id: "ben", title: "Ben", identities: ["ben"] },
    ],
    workspaces: [space("prod", { budget: { share: 50 } }), space("tech", { budget: { share: 50 } }), space("vault"), ...workspaces],
    grants,
    labels: { rules: [], fallback: "vault" },
  };
}

const FULL: readonly Grant[] = [
  { from: "join", to: "prod", access: ["read", "write"] },
  { from: "join", to: "tech", access: ["read", "write"] },
];
const DIRECTIONAL: readonly Grant[] = [
  { from: "prod-to-tech", to: "prod", access: ["read"] },
  { from: "prod-to-tech", to: "tech", access: ["write"] },
];
const TREE = model([space("join"), space("prod-to-tech", { parent: "join", members: [{ person: "ben", role: "owner" }] })], [...FULL, ...DIRECTIONAL]);

describe("the scope of a join", () => {
  it("gives the read set and the write set from the grants, and the sides sorted", () => {
    expect(joinScope(TREE, "join")).toEqual({ read: ["prod", "tech"], write: ["prod", "tech"] });
    expect(joinScope(TREE, "prod-to-tech")).toEqual({ read: ["prod"], write: ["tech"] });
    expect(joinSides(TREE, "prod-to-tech")).toEqual(["prod", "tech"]);
    expect(joinScope(TREE, "prod")).toEqual({ read: [], write: [] });
  });

  it("calls a workspace a join when its grants reach two or more workspaces", () => {
    expect(isJoin(TREE, "join")).toBe(true);
    expect(isJoin(TREE, "prod")).toBe(false);
    expect(isJoin(model([space("feed")], [{ from: "feed", to: "prod", access: ["read"] }]), "feed")).toBe(false);
  });

  it("keeps the first grant of a pair, as the policy does", () => {
    const twice = model([space("join")], [...FULL, { from: "join", to: "prod", access: ["read"] }]);
    expect(joinScope(twice, "join").write).toEqual(["prod", "tech"]);
  });
});

describe("the join tree", () => {
  it("gives the canonical join with its child, and the child with its parent", () => {
    expect(joinTree(TREE)).toEqual([
      { id: "join", children: ["prod-to-tech"], sides: ["prod", "tech"], read: ["prod", "tech"], write: ["prod", "tech"], canonical: true, full: true },
      { id: "prod-to-tech", parent: "join", children: [], sides: ["prod", "tech"], read: ["prod"], write: ["tech"], canonical: false, full: false },
    ]);
    expect(modelProblems(TREE)).toEqual([]);
    expect(joinNotes(TREE)).toEqual([]);
  });

  it("gives a parent with no grants as a node, so a sub-workspace of a plain workspace shows", () => {
    const plain = model([space("notes", { parent: "prod" })], []);
    expect(joinTree(plain).map((node) => [node.id, node.parent, node.children])).toEqual([
      ["prod", undefined, ["notes"]],
      ["notes", "prod", []],
    ]);
    expect(joinProblems(plain)).toEqual([]);
  });

  it("gives the parent no right: a member of the parent does not read the child, and the child reaches only through its own grants", () => {
    expect(readable(TREE, "ada").has("prod-to-tech")).toBe(false);
    expect(canAccess(TREE, "prod-to-tech", "write", "prod").ok).toBe(false);
    expect(canAccess(TREE, "prod-to-tech", "read", "tech").ok).toBe(false);
    expect(canAccess(TREE, "prod-to-tech", "write", "tech").ok).toBe(true);
  });
});

describe("the checks of the join tree", () => {
  it("refuses a child whose grant is wider than the scope of its parent, and names the access", () => {
    const wide = model([space("join"), space("prod-to-tech", { parent: "join" })], [{ from: "join", to: "prod", access: ["read"] }, { from: "join", to: "tech", access: ["write"] }, { from: "prod-to-tech", to: "prod", access: ["read", "write"] }, { from: "prod-to-tech", to: "tech", access: ["write"] }]);
    expect(joinProblems(wide)).toEqual([`workspace "prod-to-tech": its grant in "prod" gives write, but its parent "join" does not. A child reaches only what its parent reaches: remove the access, or give it to the parent first.`]);
    expect(modelProblems(wide)).toContain(joinProblems(wide)[0]);
  });

  it("refuses a grant of a child whose parent has no grant at all", () => {
    const bare = model([space("notes", { parent: "prod" })], [{ from: "notes", to: "tech", access: ["read"] }]);
    expect(joinProblems(bare)).toEqual([`workspace "notes": its grant in "tech" gives read, but its parent "prod" does not. A child reaches only what its parent reaches: remove the access, or give it to the parent first.`]);
  });

  it("gives one node for an id that the model has two times, as the first record of an id wins", () => {
    const twice = model([space("join"), space("join", { title: "again" })], [...FULL]);
    expect(joinTree(twice).map((node) => node.id)).toEqual(["join"]);
  });

  it("lets a child read and write its parent, because a workspace reads and writes itself", () => {
    const up = model([space("join"), space("task", { parent: "join" })], [...FULL, { from: "task", to: "join", access: ["read", "write"] }]);
    expect(joinProblems(up)).toEqual([]);
  });

  it("refuses a second top-level join of the same sides, and names the canonical join as its parent", () => {
    const two = model([space("narrow"), space("join")], [...DIRECTIONAL.map((grant) => ({ ...grant, from: "narrow" })), ...FULL]);
    expect(joinProblems(two)).toEqual([`workspace "narrow": it is a second join of prod, tech. Each set of sides has one canonical join, "join": give "narrow" the parent "join".`]);
    const nested = model([space("narrow", { parent: "join" }), space("join")], [...DIRECTIONAL.map((grant) => ({ ...grant, from: "narrow" })), ...FULL]);
    expect(joinProblems(nested)).toEqual([]);
  });

  it("takes the first top-level join as canonical when none is full", () => {
    const narrow = (from: string): Grant[] => DIRECTIONAL.map((grant) => ({ ...grant, from }));
    const two = model([space("a"), space("b")], [...narrow("a"), ...narrow("b")]);
    expect(joinProblems(two)).toEqual([expect.stringMatching(/^workspace "b": it is a second join of prod, tech\. .*"a"/)]);
  });

  it("refuses a parent that is not a workspace, a workspace that is its own parent, and a loop of parents once", () => {
    expect(joinProblems(model([space("a", { parent: "nowhere" })], []))).toEqual([`workspace "a": the parent "nowhere" is not a workspace. Add the workspace or remove the parent.`]);
    expect(joinProblems(model([space("a", { parent: "a" })], []))).toEqual([`workspace "a": a workspace cannot be its own parent. Remove the parent.`]);
    expect(joinProblems(model([space("a", { parent: "b" }), space("b", { parent: "c" }), space("c", { parent: "a" }), space("d", { parent: "a" })], []))).toEqual([`workspace "a": the parents make a loop (a > b > c > a). Remove one parent.`]);
  });

  it("passes a model of today with one directional join and no parent, and gives a note that the canonical join is not full", () => {
    const today = model([space("prod-to-tech")], [...DIRECTIONAL]);
    expect(modelProblems(today)).toEqual([]);
    expect(joinNotes(today)).toEqual([`workspace "prod-to-tech": the canonical join of prod, tech does not read and write prod, tech. A canonical join reads and writes each side: give it the full grants, or make a full join and make it the parent of "prod-to-tech".`]);
  });
});

describe("the work of the join check", () => {
  /** A chain of `count` workspaces, each one the parent of the one before. `last` is the parent of the last one. */
  const chain = (count: number, last?: string): WorkspaceModel =>
    model(
      Array.from({ length: count }, (_, at) => space(`s${at}`, at + 1 < count ? { parent: `s${at + 1}` } : last === undefined ? {} : { parent: last })),
      [],
    );

  it("gives a long chain of parents no problem, and a loop behind a chain one line", () => {
    expect(joinProblems(chain(5000))).toEqual([]);
    const lines = joinProblems(chain(5000, "s4998"));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("the parents make a loop");
  });

  it("gives two loops two lines", () => {
    const two = model([space("a", { parent: "b" }), space("b", { parent: "a" }), space("c", { parent: "d" }), space("d", { parent: "c" })], []);
    expect(joinProblems(two)).toHaveLength(2);
  });
});
