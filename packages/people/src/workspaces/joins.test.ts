// The join tree: the canonical join of each pair, sub-workspaces that are never wider than their parent, and directional joins.
// The rows of access are written by hand, not with the rules of the engine. The people and the workspaces are made up.
import { describe, expect, it } from "vitest";
import { canFlow, joinScope, joinTree, modelProblems } from "@procedures/access/workspaces";
import { adminsOf, applyWorkspaceChange, canAccess, canRead, canWrite, canonicalJoinOf, decideWorkspaceChange, grantApprovalGaps, parseModel, parseWorkspaceChange, pendingProblems, planJoinNest, proposeWorkspaceChange, withoutHiddenParent, workspaceChangeProblems, type Access, type PendingModel, type WorkspaceChange, type WorkspaceChangeRequest } from "./index.js";

const AT = "2026-12-18T21:00:00Z";
const BOTH: readonly Access[] = ["read", "write"];

const MODEL: PendingModel = {
  people: ["ann", "bo", "cy"].map((id) => ({ id, title: id, identities: [id] })),
  workspaces: [
    { id: "vault", title: "Vault", members: [{ person: "ann", role: "owner" }], budget: { share: 10 } },
    { id: "north", title: "North", members: [{ person: "ann", role: "owner" }], budget: { share: 60 } },
    { id: "south", title: "South", members: [{ person: "bo", role: "owner" }], budget: { share: 30 } },
    { id: "garden", title: "Garden", members: [{ person: "bo", role: "owner" }], budget: { share: 0 } },
  ],
  grants: [],
  labels: { rules: [], fallback: "vault" },
};

function joinRequest(change: Partial<WorkspaceChangeRequest>): WorkspaceChangeRequest {
  return { id: "20261218-210000-ab12", kind: "join", workspace: "atlas", title: "Atlas", by: "cy", at: AT, why: "a test join", ...change };
}

function proposed(model: PendingModel, change: WorkspaceChangeRequest): WorkspaceChange {
  const result = proposeWorkspaceChange(model, change);
  if (!result.ok) throw new Error(result.problem);
  return result.change;
}

/** This function gives the problem of a proposal that the core refuses. */
function refused(model: PendingModel, change: WorkspaceChangeRequest): string {
  const result = proposeWorkspaceChange(model, change);
  return result.ok ? "the core took the proposal" : result.problem;
}

/** This function proposes a change and approves it. The grants of a join are then pending. */
function approved(model: PendingModel, change: WorkspaceChangeRequest): PendingModel {
  const result = decideWorkspaceChange(model, proposed(model, change), { verdict: "approve", by: "ann", at: AT });
  if (!result.ok || result.model === undefined) throw new Error(result.ok ? "no model" : result.problem);
  return result.model;
}

/** This function moves each pending grant into the grants, as the approval of the owners does. */
function granted(model: PendingModel): PendingModel {
  return { ...model, grants: [...model.grants, ...(model.pending ?? []).map(({ from, to, access }) => ({ from, to, access }))], pending: [] };
}

/** The scope of a join by the grants that it has and the grants that wait. */
const scopeOf = (model: PendingModel, id: string): unknown => joinScope(granted(model), id);

const ATLAS = granted(approved(MODEL, joinRequest({ sides: ["north", "south"] })));
const PORTER = joinRequest({ workspace: "porter", title: "Porter", parent: "atlas", read: ["south"], write: ["north"] });

describe("the canonical join of a pair", () => {
  it("reads and writes both sides when the request gives no access, and the change says so", () => {
    const change = proposed(MODEL, joinRequest({ sides: ["north", "south"] }));
    expect(change).toMatchObject({ sides: ["north", "south"], access: BOTH });
    expect(change.parent).toBeUndefined();
    expect(scopeOf(approved(MODEL, joinRequest({ sides: ["north", "south"] })), "atlas")).toEqual({ read: ["north", "south"], write: ["north", "south"] });
    expect(joinTree(ATLAS)).toEqual([{ id: "atlas", children: [], sides: ["north", "south"], read: ["north", "south"], write: ["north", "south"], canonical: true, full: true }]);
  });

  it("refuses a narrow first join of a pair, with the fix in the text", () => {
    const fix = (pair: string): string => `the first join of ${pair} is their canonical join, so it reads and writes both. Propose the join that reads and writes both first, then the narrow join.`;
    expect(refused(MODEL, joinRequest({ sides: ["north", "south"], access: ["read"] }))).toBe(fix(`"north" and "south"`));
    expect(refused(MODEL, joinRequest({ read: ["south"], write: ["north"] }))).toBe(fix(`"south" and "north"`));
    // A stored change with no access reads only. The decision does not widen it: it refuses it.
    expect(workspaceChangeProblems(MODEL, joinRequest({ sides: ["north", "south"] }))).toEqual([fix(`"north" and "south"`)]);
  });

  it("keeps the read default for a join over 3 sides", () => {
    const model = approved(MODEL, joinRequest({ sides: ["north", "south", "garden"] }));
    expect(scopeOf(model, "atlas")).toEqual({ read: ["north", "south", "garden"], write: [] });
  });

  it("finds the canonical join of a set of sides in each order, also while its grants wait", () => {
    const waiting = approved(MODEL, joinRequest({ sides: ["north", "south"] }));
    for (const model of [ATLAS, waiting]) {
      expect(canonicalJoinOf(model, ["south", "north"])).toBe("atlas");
      expect(canonicalJoinOf(model, ["north", "garden"])).toBeUndefined();
      expect(canonicalJoinOf(model, ["north", "south", "garden"])).toBeUndefined();
    }
  });
});

describe("a second join of the same pair", () => {
  it("becomes a child of the canonical join when the request names no parent", () => {
    const { parent: _parent, ...request } = PORTER;
    const waiting = approved(MODEL, joinRequest({ sides: ["north", "south"] }));
    for (const model of [ATLAS, waiting]) {
      expect(proposed(model, request).parent).toBe("atlas");
      const after = approved(model, request);
      expect(after.workspaces.at(-1)).toMatchObject({ id: "porter", parent: "atlas" });
      expect([...modelProblems(granted(after)), ...pendingProblems(after)]).toEqual([]);
      expect(joinTree(granted(after)).map((node) => [node.id, node.parent, node.canonical, node.children])).toEqual([
        ["atlas", undefined, true, ["porter"]],
        ["porter", "atlas", false, []],
      ]);
    }
  });

  it("refuses a second top-level join in a stored change and in a file, also while its grants wait", () => {
    const second: WorkspaceChangeRequest = joinRequest({ workspace: "twin", title: "Twin", sides: ["south", "north"], access: BOTH });
    expect(workspaceChangeProblems(ATLAS, second).join(" ")).toContain(`it is a second join of north, south. Each set of sides has one canonical join, "atlas": give "twin" the parent "atlas".`);
    const file = applyWorkspaceChange(ATLAS, second);
    expect(parseModel(JSON.parse(JSON.stringify(file))).problems.join(" ")).toContain(`give "twin" the parent "atlas"`);
  });

  it("gives a join of another pair no parent", () => {
    expect(proposed(ATLAS, joinRequest({ workspace: "shed", title: "Shed", sides: ["north", "garden"] })).parent).toBeUndefined();
  });
});

describe("a parent that the proposer does not read", () => {
  const PAIR: PendingModel = approved(MODEL, joinRequest({ sides: ["north", "south"] }));
  const NONE = (): boolean => false;
  const DUO = { workspace: "duo", title: "Duo", sides: ["north", "south"], why: "x" } as const;

  it("fills the parent in the change, and cuts it for a reader who does not read it", () => {
    const result = proposeWorkspaceChange(PAIR, joinRequest(DUO), NONE);
    if (!result.ok) throw new Error(result.problem);
    expect(result.change.parent).toBe("atlas");
    const { parent: _parent, ...rest } = result.change;
    expect(withoutHiddenParent(result.change, NONE)).toEqual(rest);
    expect(withoutHiddenParent(result.change, (id) => id === "atlas")).toBe(result.change);
    expect(withoutHiddenParent(rest as WorkspaceChange, NONE)).toBe(rest);
    // A document with a bad parent fails closed.
    expect(withoutHiddenParent({ id: "x", parent: ["atlas"] }, () => true)).toEqual({ id: "x" });
    expect(withoutHiddenParent({ id: "x", parent: "atlas", child: "porter" }, (id) => id === "atlas")).toEqual({ id: "x", parent: "atlas" });
    // Only an approved join names a child
    const nested = { id: "c1", kind: "join", workspace: "atlas", child: "porter", sides: ["north", "south"], by: "ann", at: AT, why: "w" };
    const approve = { verdict: "approve", by: "ann", at: AT };
    expect(parseWorkspaceChange({ ...nested, decision: approve })).toMatchObject({ child: "porter" });
    for (const bad of [nested, { ...nested, decision: { ...approve, verdict: "reject", why: "no" } }, { ...nested, kind: "make", decision: approve }, { ...nested, child: 4, decision: approve }]) expect(parseWorkspaceChange(bad)).toBeUndefined();
  });

  it("refuses a given parent that the proposer does not read as a parent that does not exist", () => {
    const text = (parent: string): string => {
      const result = proposeWorkspaceChange(PAIR, joinRequest({ ...DUO, parent }), NONE);
      return result.ok ? "the core took the proposal" : result.problem.replaceAll(parent, "<parent>");
    };
    expect(text("atlas")).toBe('the parent "<parent>" is not a workspace.');
    expect(text("atlas")).toBe(text("nothing"));
  });

  it("names no child that the proposer does not read in the refusal of a removal", () => {
    // Bo owns the garden, and cy owns its child.
    const tree = approved(MODEL, { ...joinRequest({ workspace: "duo", title: "Duo", parent: "garden" }), kind: "make" });
    const text = (by: string, reads: (id: string) => boolean): string => {
      const result = proposeWorkspaceChange(tree, { id: "removal-1", kind: "remove", workspace: "garden", by, at: AT, why: "x" }, reads);
      return result.ok ? "the core took the proposal" : result.problem;
    };
    expect(text("bo", () => true)).toBe('"garden" is the parent of "duo". Remove each child first.');
    expect(text("bo", NONE)).toBe('"garden" is the parent of a workspace that you do not read. Remove each child first.');
    expect(text("ann", NONE)).toBe('"ann" is not an owner of "garden". An owner proposes its removal.');
  });

  it("names no filled parent in a refusal, and keeps the other problems and an id that the proposer typed", () => {
    const trio = approved(MODEL, joinRequest({ sides: ["north", "south", "garden"] }));
    const wide = { ...DUO, sides: ["north", "south", "garden"], access: BOTH };
    const text = (change: Partial<WorkspaceChangeRequest>, reads: (id: string) => boolean): string => {
      const result = proposeWorkspaceChange(trio, joinRequest(change), reads);
      return result.ok ? "the core took the proposal" : result.problem;
    };
    expect(text(wide, () => true)).toContain('its parent "atlas" does not');
    expect(text(wide, NONE)).toBe("the sides do not take a join with this access. Give a smaller access, or ask an owner of the sides.");
    expect(text({ ...wide, title: "" }, NONE)).toBe("give the workspace a title of 1 to 80 characters.");
    expect(text({ ...wide, workspace: "atlas" }, NONE)).toBe('"atlas" is a workspace already. Give a new id.');
  });
});

describe("a child is never wider than its parent", () => {
  const child = (change: Partial<WorkspaceChangeRequest>): WorkspaceChangeRequest => ({ ...PORTER, ...change });

  it("takes each scope inside the parent, down the tree", () => {
    const sets = [[], ["north"], ["south"], ["north", "south"]];
    for (const read of sets) {
      for (const write of sets) {
        if (new Set([...read, ...write]).size < 2) continue;
        expect(refused(ATLAS, child({ read, write })), `${read.join()} / ${write.join()}`).toBe("the core took the proposal");
      }
    }
  });

  it("refuses a side and an access that the parent does not have, before the owners of the sides approve", () => {
    expect(refused(ATLAS, child({ read: ["south"], write: ["garden"] }))).toContain(`its grant in "garden" gives write, but its parent "atlas" does not.`);
    const tree = granted(approved(ATLAS, PORTER));
    expect(refused(tree, child({ workspace: "scout", title: "Scout", parent: "porter", read: ["north", "south"], write: [] }))).toContain(`its grant in "north" gives read, but its parent "porter" does not.`);
    expect(refused(tree, child({ workspace: "scout", title: "Scout", parent: "porter" }))).toBe("the core took the proposal");
  });

  it("refuses a file with a wider child, also while its grant waits", () => {
    const tree = approved(ATLAS, PORTER);
    const wider = { ...tree, pending: (tree.pending ?? []).map((grant) => (grant.to === "south" ? { ...grant, to: "garden" } : grant)) };
    expect(pendingProblems(wider).join(" ")).toContain(`its grant in "garden" gives read, but its parent "atlas" does not.`);
    expect(parseModel(JSON.parse(JSON.stringify(wider))).model).toBeUndefined();
  });

  it("refuses an unknown parent, and a parent of a member change and of a removal", () => {
    expect(refused(ATLAS, child({ parent: "west" }))).toBe(`the parent "west" is not a workspace.`);
    expect(workspaceChangeProblems(ATLAS, { ...joinRequest({}), kind: "member", workspace: "north", title: undefined, by: "ann", person: "bo", role: "reader", parent: "atlas" })).toEqual(["only a new workspace has a parent, a read set or a write set."]);
    expect(workspaceChangeProblems(ATLAS, { ...joinRequest({}), kind: "remove", title: undefined, parent: "north" })).toEqual(["only a new workspace has a parent, a read set or a write set."]);
  });

  it("makes a sub-workspace with no grant under a parent, and the parent gives it no right", () => {
    const after = approved(ATLAS, { ...joinRequest({ workspace: "notes", title: "Notes", parent: "north" }), kind: "make" });
    expect(after.workspaces.at(-1)).toEqual({ id: "notes", title: "Notes", parent: "north", members: [{ person: "cy", role: "owner" }], budget: { share: 0 } });
    expect(canAccess(after, "notes", "read", "north").ok).toBe(false);
    expect(workspaceChangeProblems(ATLAS, { ...joinRequest({ read: ["north"] }), kind: "make", workspace: "notes" })).toEqual(["a new workspace has no sides or access. Make a join for that."]);
  });

  it("refuses the removal of a parent while it has children, and then takes it", () => {
    const tree = granted(approved(ATLAS, PORTER));
    const removal: WorkspaceChangeRequest = { id: "c2", kind: "remove", workspace: "atlas", by: "cy", at: AT, why: "the end" };
    expect(workspaceChangeProblems(tree, removal)).toEqual([`"atlas" is the parent of "porter". Remove each child first.`]);
    const empty = applyWorkspaceChange(tree, { ...removal, workspace: "porter" });
    expect(workspaceChangeProblems(empty, removal)).toEqual([]);
  });
});

describe("the form of a directional join", () => {
  it("fills the sides from the read set and the write set, and refuses two forms in one request", () => {
    expect(proposed(ATLAS, PORTER)).toMatchObject({ sides: ["south", "north"], read: ["south"], write: ["north"], parent: "atlas" });
    expect(refused(ATLAS, { ...PORTER, access: ["read"] })).toBe("give the access of the sides, or a read set and a write set, not both.");
    expect(refused(ATLAS, { ...PORTER, sides: ["north", "south", "garden"] })).toBe(`the side "garden" is not in the read set or the write set.`);
    expect(refused(ATLAS, { ...PORTER, sides: ["north", "garden"] })).toContain(`"south" is in the read set or the write set, but it is not a side.`);
    expect(refused(ATLAS, { ...PORTER, read: ["south", "south"] })).toBe("a side is in the read set or the write set two times.");
  });

  it("reads the parent, the read set and the write set back, so that the signed hash holds them", () => {
    const change = proposed(ATLAS, PORTER);
    expect(parseWorkspaceChange(JSON.parse(JSON.stringify(change)))).toEqual(change);
    for (const bad of [{ parent: 7 }, { read: "south" }, { write: [7] }]) expect(parseWorkspaceChange({ ...change, ...bad })).toBeUndefined();
  });

  it("reads the parent of a workspace from a file, and refuses a parent that is not a text and a loop", () => {
    const file = (parents: Readonly<Record<string, unknown>>): unknown => ({ ...MODEL, workspaces: MODEL.workspaces.map((space) => ({ ...space, ...(space.id in parents ? { parent: parents[space.id] } : {}) })) });
    expect(parseModel(file({ garden: "north" })).model?.workspaces.map((space) => space.parent)).toEqual([undefined, undefined, undefined, "north"]);
    expect(parseModel(file({})).model?.workspaces.some((space) => "parent" in space)).toBe(false);
    expect(parseModel(file({ garden: 7 })).problems).toEqual([`workspace "garden": give "parent" as the id of a workspace, or remove it.`]);
    expect(parseModel(file({ garden: "north", north: "garden" })).problems.join(" ")).toMatch(/the parents make a loop \(.+\)\. Remove one parent\./u);
  });
});

// =============================================================================
// The access matrix of a directional join: read Product, write Technical
// =============================================================================

describe("the access matrix of the child 'read Product, write Technical'", () => {
  const spaces = ["tech", "prod", "launch", "porter", "unsorted"] as const;
  const person: Readonly<Record<(typeof spaces)[number], string>> = { tech: "tess", prod: "pia", launch: "lou", porter: "cal", unsorted: "una" };
  const matrix: PendingModel = {
    people: spaces.map((space) => ({ id: person[space], title: person[space], identities: [person[space]] })),
    workspaces: spaces.map((space) => ({ id: space, title: space, members: [{ person: person[space], role: "owner" as const }], budget: { share: 20 }, ...(space === "porter" ? { parent: "launch" } : {}) })),
    grants: [
      { from: "launch", to: "tech", access: BOTH },
      { from: "launch", to: "prod", access: BOTH },
      { from: "porter", to: "prod", access: ["read"] },
      { from: "porter", to: "tech", access: ["write"] },
    ],
    labels: { rules: [], fallback: "unsorted" },
  };

  /** Each right of a workspace in another one, as from:access>to, by hand. No other pair has a right. */
  const RIGHTS = ["porter:read>prod", "porter:write>tech", "launch:read>prod", "launch:read>tech", "launch:write>prod", "launch:write>tech"];
  /** Each move between two workspaces, as via:source>target, by hand. The child moves Product to Technical, and never back. */
  const MOVES = ["porter:porter>tech", "porter:prod>porter", "porter:prod>tech", "launch:launch>prod", "launch:launch>tech", "launch:prod>launch", "launch:prod>tech", "launch:tech>launch", "launch:tech>prod"];

  it("is a good model, with the child under the canonical join", () => {
    expect(modelProblems(matrix)).toEqual([]);
    expect(joinTree(matrix).map((node) => [node.id, node.parent, node.read, node.write, node.canonical])).toEqual([
      ["launch", undefined, ["tech", "prod"], ["tech", "prod"], true],
      ["porter", "launch", ["prod"], ["tech"], false],
    ]);
  });

  it("gives each workspace only its rows", () => {
    const rights = spaces.flatMap((from) => spaces.flatMap((to) => BOTH.filter((access) => from !== to && canAccess(matrix, from, access, to).ok).map((access) => `${from}:${access}>${to}`)));
    expect(rights.sort()).toEqual([...RIGHTS].sort());
    const moves = spaces.flatMap((via) => spaces.flatMap((source) => spaces.filter((target) => source !== target && canFlow(matrix, via, source, target).ok).map((target) => `${via}:${source}>${target}`)));
    expect(moves.sort()).toEqual([...MOVES].sort());
  });

  it("gives a member of each workspace that workspace only: no join gives a person a side", () => {
    for (const space of spaces) {
      for (const target of spaces) {
        expect(canRead(matrix, person[space], [target]), `${person[space]} reads ${target}`).toBe(space === target);
        expect(canWrite(matrix, person[space], target), `${person[space]} writes ${target}`).toBe(space === target);
      }
    }
  });
});

/** This function gives each right of each workspace in another one, as from:access>to. */
const rightsOf = (model: PendingModel): string[] =>
  model.workspaces.flatMap(({ id: from }) => model.workspaces.flatMap(({ id: to }) => BOTH.filter((access) => from !== to && canAccess(model, from, access, to).ok).map((access) => `${from}:${access}>${to}`))).sort();

describe("the full join above a narrow join of today", () => {
  const LONE: PendingModel = {
    ...MODEL,
    workspaces: [...MODEL.workspaces, { id: "porter", title: "Porter", members: [{ person: "ann", role: "owner" }, { person: "bo", role: "owner" }], budget: { share: 0 } }],
    grants: [
      { from: "porter", to: "south", access: ["read"], why: "a" },
      { from: "porter", to: "north", access: ["write"], why: "b" },
    ],
  };
  const NEST = { child: "porter", parent: "atlas", title: "Atlas", why: "the full join", approvals: [{ person: "ann", at: AT }, { person: "bo", at: AT }] };
  const plan = (model: PendingModel, change: Partial<typeof NEST> = {}): { model: PendingModel; missing: readonly unknown[] } => {
    const result = planJoinNest(model, { ...NEST, ...change });
    if (!result.ok) throw new Error(result.problems.join(" "));
    return result;
  };

  it("is needed, because a proposal cannot put a full join above a narrow one", () => {
    expect(modelProblems(LONE)).toEqual([]);
    expect(refused(LONE, joinRequest({ sides: ["north", "south"], access: BOTH }))).toContain('its parent "porter" does not');
  });

  it("makes the full join, and the narrow join keeps its grants and gets the parent", () => {
    const { model, missing } = plan(LONE);
    expect(missing).toEqual([]);
    expect([...modelProblems(model), ...pendingProblems(model), ...grantApprovalGaps(model)]).toEqual([]);
    expect(joinTree(model).map((node) => [node.id, node.parent, node.read, node.write, node.canonical, node.full])).toEqual([
      ["atlas", undefined, ["north", "south"], ["north", "south"], true, true],
      ["porter", "atlas", ["south"], ["north"], false, false],
    ]);
    expect(parseModel(JSON.parse(JSON.stringify(model))).problems).toEqual([]);
    // Only the new join gets a right. The child does not write south, and it does not read north.
    expect(rightsOf(model).filter((right) => !right.startsWith("atlas:"))).toEqual(rightsOf(LONE));
    expect(rightsOf(LONE)).toEqual(["porter:read>south", "porter:write>north"]);
    // No person gets a role in a workspace of before.
    expect(model.workspaces.filter((space) => space.id !== "atlas").map((space) => space.members)).toEqual(LONE.workspaces.map((space) => space.members));
  });

  it("puts each approval only into the grants of a side of its person, and names each owner that is missing", () => {
    const { model, missing } = plan(LONE, { approvals: [{ person: "ann", at: AT }] });
    expect(missing).toEqual([{ from: "porter", to: "south", owner: "bo" }, { from: "atlas", to: "south", owner: "bo" }]);
    expect(model.grants.map((grant) => [grant.from, grant.to, grant.approvals?.map((one) => one.person)])).toEqual([
      ["porter", "south", undefined],
      ["porter", "north", ["ann"]],
      ["atlas", "north", ["ann"]],
      ["atlas", "south", undefined],
    ]);
  });

  it("refuses a full join, a child, a workspace that is not a join, a used or removed id, and an approval of another person", () => {
    const text = (model: PendingModel, change: Partial<typeof NEST> = {}): string => {
      const result = planJoinNest(model, { ...NEST, ...change });
      return result.ok ? "a plan" : result.problems.join(" ");
    };
    expect(text(ATLAS, { child: "atlas", parent: "west" })).toContain("reads and writes each side already");
    expect(text(plan(LONE).model, { parent: "west" })).toBe('"porter" has the parent "atlas" already.');
    expect(text(LONE, { child: "north" })).toBe('"north" is not a join.');
    expect(text(LONE, { child: "west" })).toBe('"west" is not a workspace.');
    expect(text(LONE, { parent: "garden" })).toBe('"garden" is a workspace already. Give a new id.');
    expect(text(LONE, { parent: "No id" })).toContain("must be small letters");
    expect(text({ ...LONE, removed: ["atlas"] })).toBe('"atlas" is the id of a removed workspace. Give a new id.');
    expect(text(LONE, { title: " ", why: "" })).toBe("give the workspace a title. tell why in one line.");
    expect(text(LONE, { approvals: [{ person: "cy", at: AT }] })).toBe('"cy" is not an owner of a side, so the approval does not count.');
    // The parser refuses such a time, so a plan with it gives a model that no read takes
    expect(text(LONE, { approvals: [{ person: "ann", at: "yesterday" }] })).toBe('the approval of "ann" needs "at" as an ISO time in UTC.');
  });
});

describe("the people who can change each of some workspaces", () => {
  it("are the owners of each of them, and never the owners of only one", () => {
    const both: PendingModel = { ...MODEL, workspaces: MODEL.workspaces.map((one) => (one.id === "south" ? { ...one, members: [...one.members, { person: "ann", role: "owner" as const }, { person: "cy", role: "member" as const }] } : one)) };
    expect(adminsOf(MODEL, ["north"])).toEqual(["ann"]);
    expect(adminsOf(MODEL, ["north", "south"])).toEqual([]);
    expect(adminsOf(both, ["south"])).toEqual(["ann", "bo"]);
    expect(adminsOf(both, ["north", "south"])).toEqual(["ann"]);
    expect(adminsOf(both, ["north", "west"])).toEqual([]);
  });
});
