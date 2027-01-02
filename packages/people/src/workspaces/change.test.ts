// A change of the set of workspaces: make, join and remove, with each grant of a join pending until its approval.
import { describe, expect, it } from "vitest";
import { modelProblems } from "@procedures/access/workspaces";
import { applyWorkspaceChange, canAccess, canRead, decideWorkspaceChange, grantApprovalGaps, isRoleId, parseModel, parseWorkspaceChange, pendingProblems, proposeWorkspaceChange, reach, removedProblems, rightsChangeOf, workspaceChangeProblems, workspaceChangeState, type PendingModel, type WorkspaceChange, type WorkspaceChangeRequest } from "./index.js";

const MODEL: PendingModel = {
  people: [
    { id: "ann", title: "Ann", identities: ["ann"] },
    { id: "bo", title: "Bo", identities: ["bo"], home: "garden" },
    { id: "cy", title: "Cy", identities: ["cy"] },
  ],
  workspaces: [
    { id: "vault", title: "Vault", members: [{ person: "ann", role: "owner" }], budget: { share: 10 } },
    { id: "north", title: "North", members: [{ person: "ann", role: "owner" }, { person: "bo", role: "member" }], budget: { share: 60 } },
    { id: "south", title: "South", members: [{ person: "bo", role: "owner" }], budget: { share: 30 } },
    { id: "garden", title: "Garden", members: [{ person: "bo", role: "owner" }, { person: "cy", role: "reader" }], budget: { share: 0 } },
  ],
  grants: [
    { from: "north", to: "garden", access: ["read"] },
    { from: "garden", to: "south", access: ["read"] },
  ],
  labels: {
    rules: [
      { when: { kind: "seed" }, workspace: "garden", why: "seeds live in the garden" },
      { when: { kind: "*" }, workspace: "north", why: "the rest goes north" },
    ],
    fallback: "vault",
  },
};

const AT = "2026-12-05T23:40:00Z";
const LATER = "2026-12-06T00:10:00Z";

function request(change: Partial<WorkspaceChangeRequest> & Pick<WorkspaceChangeRequest, "kind" | "workspace">): WorkspaceChangeRequest {
  return { id: "20261205-234000-ab12", by: "ann", at: AT, why: "a test change", ...change };
}

function proposed(change: WorkspaceChangeRequest): WorkspaceChange {
  const result = proposeWorkspaceChange(MODEL, change);
  if (!result.ok) throw new Error(result.problem);
  expect(result.state).toBe("open");
  return result.change;
}

function approved(change: WorkspaceChange): PendingModel {
  const result = decideWorkspaceChange(MODEL, change, { verdict: "approve", by: "ann", at: LATER });
  if (!result.ok || result.model === undefined) throw new Error(result.ok ? "no model" : result.problem);
  expect(result.state).toBe("approved");
  return result.model;
}

describe("a change of the set of workspaces", () => {
  it("starts from a good model with no pending grant", () => {
    expect(modelProblems(MODEL)).toEqual([]);
    expect(pendingProblems(MODEL)).toEqual([]);
  });

  it("makes a workspace with its maker as the owner and a share of 0", () => {
    const after = approved(proposed(request({ kind: "make", workspace: "lab", title: "Lab", by: "cy" })));
    expect(after.workspaces.at(-1)).toEqual({ id: "lab", title: "Lab", members: [{ person: "cy", role: "owner" }], budget: { share: 0 } });
    expect(after.grants).toEqual(MODEL.grants);
    expect(after.pending).toEqual([]);
    expect([...modelProblems(after), ...pendingProblems(after)]).toEqual([]);
  });

  it("makes a join with one pending grant to each side, and a pending grant gives no read", () => {
    const change = proposed(request({ kind: "join", workspace: "atlas", title: "Atlas", sides: ["north", "south", "garden"], by: "cy" }));
    const after = approved(change);
    expect(after.workspaces.at(-1)?.members).toEqual([{ person: "cy", role: "owner" }]);
    expect(after.pending).toEqual(
      ["north", "south", "garden"].map((to) => ({ from: "atlas", to, access: ["read"], why: "a test change", change: change.id })),
    );
    expect(after.grants).toEqual(MODEL.grants);
    expect([...modelProblems(after), ...pendingProblems(after)]).toEqual([]);
    // Default deny: the engine reads only `grants`, so the join reads none of its sides before the owners of each side approve.
    expect([...reach(after, "atlas").read]).toEqual(["atlas"]);
    for (const side of ["north", "south"]) {
      expect(canAccess(after, "atlas", "read", side).ok, side).toBe(false);
      expect(canRead(after, "cy", [side]), side).toBe(false);
    }
  });

  it("gives the join the access of the request", () => {
    const after = approved(proposed(request({ kind: "join", workspace: "atlas", title: "Atlas", sides: ["north", "south"], access: ["read", "write"] })));
    expect((after.pending ?? []).map((grant) => grant.access)).toEqual([["read", "write"], ["read", "write"]]);
  });

  it("refuses a join with fewer than 2 sides, a repeated side, an unknown side and the fallback as a side", () => {
    const problems = (sides: string[]): string[] => workspaceChangeProblems(MODEL, request({ kind: "join", workspace: "atlas", title: "Atlas", sides }));
    expect(problems(["north"])).toContain("a join reads 2 to 12 workspaces.");
    expect(problems(["north", "north"])).toContain("a side of the join is there two times.");
    expect(problems(["north", "west"])).toContain(`the side "west" is not a workspace.`);
    expect(problems(["north", "vault"])).toContain(`the side "vault" is the fallback of the label rules. No join can read it.`);
  });

  it("refuses a new id that is taken or bad, a bad title and a person who is not in the model", () => {
    expect(workspaceChangeProblems(MODEL, request({ kind: "make", workspace: "north", title: "North" }))).toContain(`"north" is a workspace already. Give a new id.`);
    expect(workspaceChangeProblems(MODEL, request({ kind: "make", workspace: "Big Lab", title: "Lab" })).join(" ")).toContain("small letters");
    expect(workspaceChangeProblems(MODEL, request({ kind: "make", workspace: "lab", title: " " })).join(" ")).toContain("title");
    expect(workspaceChangeProblems(MODEL, request({ kind: "make", workspace: "lab", title: "Lab", by: "dee" }))).toContain(`"dee" is not a person of the model.`);
    expect(workspaceChangeProblems(MODEL, request({ kind: "make", workspace: "lab", title: "Lab", sides: ["north", "south"] }))).toContain("a new workspace has no sides or access. Make a join for that.");
  });

  it("removes a workspace: its grants and pending grants go, its rules name the fallback, and the homes that name it go", () => {
    const joined = approved(proposed(request({ kind: "join", workspace: "atlas", title: "Atlas", sides: ["garden", "south"] })));
    const change = request({ kind: "remove", workspace: "garden", by: "bo" });
    expect(workspaceChangeProblems(joined, change)).toEqual([]);
    const after = applyWorkspaceChange(joined, change);
    expect(after.workspaces.map((workspace) => workspace.id)).toEqual(["vault", "north", "south", "atlas"]);
    expect(after.grants).toEqual([]);
    expect(after.pending).toEqual([{ from: "atlas", to: "south", access: ["read", "write"], why: "a test change", change: "20261205-234000-ab12" }]);
    expect(after.labels.rules[0]?.workspace).toBe("vault");
    expect(after.labels.rules[0]?.when).toEqual({ kind: "seed" });
    expect(after.labels.rules[1]).toEqual(MODEL.labels.rules[1]);
    expect(after.people.find((person) => person.id === "bo")).toEqual({ id: "bo", title: "Bo", identities: ["bo"] });
    expect(after.removed).toEqual(["garden"]);
    expect([...modelProblems(after), ...pendingProblems(after), ...removedProblems(after)]).toEqual([]);
  });

  it("keeps a removed id, so no make or join takes it again and its records do not go to a new owner", () => {
    const after = applyWorkspaceChange(MODEL, request({ kind: "remove", workspace: "garden", by: "bo" }));
    const again = `"garden" is the id of a removed workspace. Records can still name it, so give a new id.`;
    expect(workspaceChangeProblems(after, request({ kind: "make", workspace: "garden", title: "Garden", by: "cy" }))).toEqual([again]);
    expect(workspaceChangeProblems(after, request({ kind: "join", workspace: "garden", title: "Garden", sides: ["north", "south"], access: ["read", "write"], by: "cy" }))).toEqual([again]);
    // A later removal adds its id to the list, and keeps the ids of before.
    const lab = applyWorkspaceChange(after, request({ kind: "make", workspace: "lab", title: "Lab", by: "cy" }));
    const second = applyWorkspaceChange(lab, request({ kind: "remove", workspace: "lab", by: "cy" }));
    expect(second.removed).toEqual(["garden", "lab"]);
    expect(workspaceChangeProblems(second, request({ kind: "make", workspace: "lab", title: "Lab" }))).toContain(`"lab" is the id of a removed workspace. Records can still name it, so give a new id.`);
  });

  it("refuses to remove the fallback, a workspace with a share, a workspace of a role, and a removal by a person who is not an owner", () => {
    expect(workspaceChangeProblems(MODEL, request({ kind: "remove", workspace: "vault" })).join(" ")).toContain("is the fallback of the label rules");
    expect(workspaceChangeProblems(MODEL, request({ kind: "remove", workspace: "north" })).join(" ")).toContain("Move its share to the other workspaces with a split first.");
    expect(workspaceChangeProblems(MODEL, request({ kind: "remove", workspace: "garden", by: "cy" }))).toContain(`"cy" is not an owner of "garden". An owner proposes its removal.`);
    const placed: PendingModel = { ...MODEL, placed: { gardener: "garden", other: "north" } };
    expect(workspaceChangeProblems(placed, request({ kind: "remove", workspace: "garden", by: "bo" }))).toEqual([`"gardener" still runs in "garden". Move each of them to another workspace first.`]);
    expect(workspaceChangeProblems(MODEL, request({ kind: "remove", workspace: "west" }))).toContain(`"west" is not a workspace.`);
  });

  it("decides a change once, a reject needs a reason, and an approval checks the model of now", () => {
    const change = proposed(request({ kind: "make", workspace: "lab", title: "Lab" }));
    expect(decideWorkspaceChange(MODEL, change, { verdict: "reject", by: "ann", at: LATER })).toEqual({ ok: false, problem: "tell why you reject, in one line." });
    const rejected = decideWorkspaceChange(MODEL, change, { verdict: "reject", by: "ann", at: LATER, why: "not now" });
    expect(rejected).toMatchObject({ ok: true, state: "rejected" });
    if (!rejected.ok) return;
    expect(rejected.model).toBeUndefined();
    expect(workspaceChangeState(rejected.change)).toBe("rejected");
    expect(decideWorkspaceChange(MODEL, rejected.change, { verdict: "approve", by: "ann", at: LATER })).toMatchObject({ ok: false });
    // The model changed after the proposal: an approval of a make whose id is taken now gives nothing.
    const taken: PendingModel = { ...MODEL, workspaces: [...MODEL.workspaces, { id: "lab", title: "Lab", members: [{ person: "bo", role: "owner" }], budget: { share: 0 } }] };
    const late = decideWorkspaceChange(taken, change, { verdict: "approve", by: "ann", at: LATER });
    expect(late.ok).toBe(false);
    if (!late.ok) expect(late.problem).toContain("the change no longer fits the model");
  });

  it("reads a change back from JSON, and gives undefined for a bad value", () => {
    const change = proposed(request({ kind: "join", workspace: "atlas", title: "Atlas", sides: ["north", "south"], access: ["read", "write"] }));
    const decided = decideWorkspaceChange(MODEL, change, { verdict: "approve", by: "ann", at: LATER });
    if (!decided.ok) throw new Error(decided.problem);
    const json = JSON.parse(JSON.stringify(decided.change)) as unknown;
    expect(parseWorkspaceChange(json)).toEqual(decided.change);
    expect(parseWorkspaceChange({ ...(json as object), kind: "merge" })).toBeUndefined();
    expect(parseWorkspaceChange({ ...(json as object), access: ["admin"] })).toBeUndefined();
    expect(parseWorkspaceChange({ ...(json as object), decision: { verdict: "maybe", by: "ann", at: LATER } })).toBeUndefined();
    expect(parseWorkspaceChange("atlas")).toBeUndefined();
  });
});

describe("the pending grants in the model file", () => {
  const file = (pending: unknown, grants: unknown = MODEL.grants): unknown => JSON.parse(JSON.stringify({ ...MODEL, grants, pending }));

  it("reads the pending grants, and a file with no pending list has none", () => {
    const parsed = parseModel(file([{ from: "south", to: "north", access: ["read"], change: "20261205-234000-ab12" }]));
    expect(parsed.problems).toEqual([]);
    expect(parsed.model?.pending).toEqual([{ from: "south", to: "north", access: ["read"], why: undefined, change: "20261205-234000-ab12" }]);
    const plain = parseModel(JSON.parse(JSON.stringify(MODEL)));
    expect(plain.problems).toEqual([]);
    expect(plain.model !== undefined && "pending" in plain.model).toBe(false);
  });

  it("refuses a pair that is pending and also in the grants: it reads before its approval", () => {
    const parsed = parseModel(file([{ from: "north", to: "garden", access: ["read"] }]));
    expect(parsed.model).toBeUndefined();
    expect(parsed.problems.join(" ")).toContain("so it reads before its approval");
  });

  it("refuses a pending grant to the fallback, to itself, to an unknown workspace, with no access and a repeated pair", () => {
    const problems = (pending: unknown[]): string => parseModel(file(pending)).problems.join(" ");
    expect(problems([{ from: "north", to: "vault", access: ["read"] }])).toContain("no grant can reach the fallback");
    expect(problems([{ from: "north", to: "north", access: ["read"] }])).toContain("a workspace always reads and writes itself");
    expect(problems([{ from: "north", to: "west", access: ["read"] }])).toContain(`"west" is not a workspace`);
    expect(problems([{ from: "south", to: "north", access: [] }])).toContain("give at least one access");
    expect(problems([{ from: "south", to: "north", access: ["admin"] }])).toContain(`the access "admin" is not read or write`);
    expect(problems([{ from: "south", to: "north", access: ["read"] }, { from: "south", to: "north", access: ["write"] }])).toContain("the pair is there two times");
    expect(parseModel(file("north")).problems).toContain(`Give "pending" as a list.`);
    expect(problems([{ from: "south" }])).toContain(`pending[0]: give "from" and "to" as texts`);
  });
});

describe("the approvals of the target owners for a grant", () => {
  const approved = (person: string, at = AT): { person: string; at: string } => ({ person, at });
  const withGrants = (grants: unknown): unknown => JSON.parse(JSON.stringify({ ...MODEL, grants }));

  it("reads the approvals of a grant, and a grant with no approvals has no field", () => {
    const parsed = parseModel(withGrants([{ from: "north", to: "garden", access: ["read"], approvals: [approved("bo")] }, { from: "garden", to: "south", access: ["read"] }]));
    expect(parsed.problems).toEqual([]);
    expect(parsed.model?.grants[0]?.approvals).toEqual([{ person: "bo", at: AT }]);
    expect(parsed.model !== undefined && "approvals" in (parsed.model.grants[1] ?? {})).toBe(false);
  });

  it("refuses approvals that are not a list, an approval with no person and an approval with a time that is not ISO in UTC", () => {
    const problems = (approvals: unknown): string => parseModel(withGrants([{ from: "north", to: "garden", access: ["read"], approvals }])).problems.join(" ");
    expect(problems("bo")).toContain(`grants[0] approvals: give a list of { "person", "at" }.`);
    expect(problems([{ at: AT }])).toContain(`grants[0] approvals[0]: give "person" as a text and "at" as an ISO time in UTC.`);
    expect(problems([approved("bo", "2026-12-05 23:40")])).toContain("grants[0] approvals[0]");
    expect(problems([approved("bo"), "bo"])).toContain("grants[0] approvals[1]");
    expect(parseModel(withGrants([{ from: "north", to: "garden", access: ["read"], approvals: "bo" }])).model).toBeUndefined();
  });

  it("gives a gap for each owner of the target with no approval, and none when each owner approved", () => {
    expect(grantApprovalGaps(MODEL)).toEqual([
      `grant "north" to "garden": the owner "bo" of "garden" has no approval in it.`,
      `grant "garden" to "south": the owner "bo" of "south" has no approval in it.`,
    ]);
    const full: PendingModel = { ...MODEL, grants: MODEL.grants.map((grant) => ({ ...grant, approvals: [approved("bo")] })) };
    expect(grantApprovalGaps(full)).toEqual([]);
  });

  it("does not count the approval of a person who is not an owner of the target, also a reader or a member", () => {
    const grants = [{ from: "north", to: "garden", access: ["read"] as const, approvals: [approved("cy"), approved("ann")] }];
    expect(grantApprovalGaps({ ...MODEL, grants })).toEqual([
      `grant "north" to "garden": the owner "bo" of "garden" has no approval in it.`,
      `grant "north" to "garden": "cy" is not an owner of "garden", so the approval does not count.`,
      `grant "north" to "garden": "ann" is not an owner of "garden", so the approval does not count.`,
    ]);
  });

  it("needs the approval of each owner of a target with two owners", () => {
    const workspaces = MODEL.workspaces.map((workspace) => (workspace.id === "garden" ? { ...workspace, members: [...workspace.members, { person: "ann", role: "owner" as const }] } : workspace));
    const grants = [{ from: "north", to: "garden", access: ["read"] as const, approvals: [approved("bo")] }];
    expect(grantApprovalGaps({ ...MODEL, workspaces, grants })).toEqual([`grant "north" to "garden": the owner "ann" of "garden" has no approval in it.`]);
  });

  it("gives a gap and no problem, so the model still parses and each grant reads as before (the warning comes first)", () => {
    const parsed = parseModel(JSON.parse(JSON.stringify(MODEL)));
    expect(parsed.problems).toEqual([]);
    expect(grantApprovalGaps(parsed.model as PendingModel)).toHaveLength(2);
    const full: PendingModel = { ...MODEL, grants: MODEL.grants.map((grant) => ({ ...grant, approvals: [approved("bo")] })) };
    expect(reach(full, "north")).toEqual(reach(MODEL, "north"));
    expect(modelProblems(full)).toEqual([]);
  });
});

describe("the removed ids in the model file", () => {
  const file = (removed: unknown): unknown => JSON.parse(JSON.stringify({ ...MODEL, removed }));

  it("reads the removed ids, and a file with no removed list has none", () => {
    const parsed = parseModel(file(["orchard", "shed"]));
    expect(parsed.problems).toEqual([]);
    expect(parsed.model?.removed).toEqual(["orchard", "shed"]);
    const plain = parseModel(JSON.parse(JSON.stringify(MODEL)));
    expect(plain.model !== undefined && "removed" in plain.model).toBe(false);
  });

  it("refuses a removed id that a workspace has again, a repeated id, a bad id and a list that is not texts", () => {
    expect(parseModel(file(["garden"])).problems).toEqual([`removed "garden": a workspace has this removed id, so the records of the old workspace go to it. Give the workspace a new id.`]);
    expect(parseModel(file(["shed", "shed"])).problems).toEqual([`removed "shed": the id is there two times.`]);
    expect(parseModel(file(["Big Shed"])).problems.join(" ")).toContain(`removed "Big Shed": an id is small letters`);
    expect(parseModel(file([7])).problems).toContain(`Give "removed" as a list of texts.`);
    expect(parseModel(file("shed")).model).toBeUndefined();
  });
});

describe("a member change", () => {
  const member = (change: Partial<WorkspaceChangeRequest>): WorkspaceChangeRequest => request({ kind: "member", workspace: "north", ...change });
  const roleOf = (model: PendingModel, workspace: string, person: string): string | undefined =>
    model.workspaces.find((one) => one.id === workspace)?.members.find((one) => one.person === person)?.role;

  it("gives a person a role, and the person then reads the workspace", () => {
    expect(canRead(MODEL, "cy", ["north"])).toBe(false);
    const after = approved(proposed(member({ person: "cy", role: "reader" })));
    expect(roleOf(after, "north", "cy")).toBe("reader");
    expect(canRead(after, "cy", ["north"])).toBe(true);
    expect(modelProblems(after)).toEqual([]);
  });

  it("changes a role, and removes a person with the role none", () => {
    expect(roleOf(approved(proposed(member({ person: "bo", role: "reader" }))), "north", "bo")).toBe("reader");
    const without = approved(proposed(member({ person: "bo", role: "none" })));
    expect(roleOf(without, "north", "bo")).toBeUndefined();
    expect(canRead(without, "bo", ["north"])).toBe(false);
  });

  it("takes a proposal from an owner, or from the person for the person", () => {
    expect(proposeWorkspaceChange(MODEL, member({ by: "cy", person: "cy", role: "member" })).ok).toBe(true);
    expect(workspaceChangeProblems(MODEL, member({ by: "cy", person: "bo", role: "reader" }))).toEqual([
      `"cy" is not an owner of "north". An owner proposes a member change, or the person proposes it for the person.`,
    ]);
  });

  it("refuses a change that changes nothing", () => {
    expect(workspaceChangeProblems(MODEL, member({ person: "bo", role: "member" }))).toEqual([`"bo" has the role member in "north" already.`]);
    expect(workspaceChangeProblems(MODEL, member({ person: "cy", role: "none" }))).toEqual([`"cy" is not a member of "north".`]);
  });

  it("keeps one owner at least", () => {
    const problems = workspaceChangeProblems(MODEL, member({ by: "bo", workspace: "south", person: "bo", role: "reader" }));
    expect(problems.join(" ")).toContain(`after the change: workspace "south": give the workspace at least one owner`);
  });

  it("refuses a missing or unknown person, a bad role, a missing workspace and the fields of other kinds", () => {
    expect(workspaceChangeProblems(MODEL, member({ role: "member" }))).toEqual(["give the person of the change: a person of the model."]);
    expect(workspaceChangeProblems(MODEL, member({ person: "zed", role: "member" }))).toEqual(["give the person of the change: a person of the model."]);
    expect(workspaceChangeProblems(MODEL, member({ person: "cy", role: "boss" as never }))).toEqual(["give the role of the change: owner, member, reader, none."]);
    expect(workspaceChangeProblems(MODEL, member({ workspace: "east", person: "cy", role: "member" }))).toEqual([`"east" is not a workspace.`]);
    expect(workspaceChangeProblems(MODEL, member({ person: "cy", role: "member", title: "North" }))).toEqual(["a member change has no title, sides or access."]);
    expect(workspaceChangeProblems(MODEL, request({ kind: "make", workspace: "east", title: "East", person: "cy" }))).toEqual(["only a member change has a person or a role."]);
  });

  it("clears the priority and the home of a person that leaves, and keeps each field that the package does not read", () => {
    const placed = {
      ...MODEL,
      people: MODEL.people.map((person) => (person.id === "bo" ? { ...person, home: "north", color: "blue" } : person)),
      workspaces: MODEL.workspaces.map((workspace) => (workspace.id === "north" ? { ...workspace, priority: "bo", color: "green" } : workspace)),
    };
    const leave = member({ person: "bo", role: "none" });
    expect(workspaceChangeProblems(placed, leave)).toEqual([]);
    const after = applyWorkspaceChange(placed, leave);
    const north = after.workspaces.find((one) => one.id === "north");
    expect(north).not.toHaveProperty("priority");
    expect(north).toMatchObject({ color: "green" });
    expect(after.people.find((one) => one.id === "bo")).not.toHaveProperty("home");
    expect(after.people.find((one) => one.id === "bo")).toMatchObject({ color: "blue" });
  });

  it("keeps the place of a member whose role changes", () => {
    const after = applyWorkspaceChange(MODEL, member({ person: "ann", role: "member" }));
    expect(after.workspaces.find((one) => one.id === "north")?.members.map((one) => one.person)).toEqual(["ann", "bo"]);
  });

  it("gives a member change as the change of the access engine, and no other kind", () => {
    expect(rightsChangeOf(member({ person: "bo", role: "reader" }))).toEqual({ kind: "member.set", workspace: "north", person: "bo", role: "reader" });
    expect(rightsChangeOf(member({ person: "bo", role: "none" }))).toEqual({ kind: "member.remove", workspace: "north", person: "bo" });
    expect(rightsChangeOf(request({ kind: "make", workspace: "east" }))).toBeUndefined();
  });

  it("reads a member change back from its document", () => {
    const change = proposed(member({ person: "cy", role: "reader" }));
    expect(parseWorkspaceChange(JSON.parse(JSON.stringify(change)))).toEqual(change);
    expect(parseWorkspaceChange({ ...change, role: "boss" })).toBeUndefined();
    // A model with its own roles gives the test of a role id, so a stored change with such a role still reads.
    expect(parseWorkspaceChange({ ...change, role: "boss" }, isRoleId)).toEqual({ ...change, role: "boss" });
    expect(parseWorkspaceChange({ ...change, role: "Not an id" }, isRoleId)).toBeUndefined();
    expect(parseWorkspaceChange({ ...change, person: 7 })).toBeUndefined();
    expect(applyWorkspaceChange(MODEL, change).workspaces.find((one) => one.id === "north")?.members).toContainEqual({ person: "cy", role: "reader" });
  });
});

describe("an act of an agent under a grant of a person", () => {
  const UNDER = { grant: "g1", agent: "builder", session: "s1" };
  const act = { ...request({ kind: "member", workspace: "north", person: "bo", role: "reader", reverts: "c0" }), decision: { verdict: "approve", by: "ann", at: LATER, why: "yes", under: UNDER, before: "member" } };

  it("keeps the change that it reverts, the grant, the agent and the role of before", () => {
    const change = proposed(request({ kind: "make", workspace: "lab", title: "Lab", reverts: "c0" }));
    expect(change.reverts).toBe("c0");
    const decided = decideWorkspaceChange(MODEL, change, { verdict: "approve", by: "ann", at: LATER, under: UNDER });
    expect(decided.ok && decided.change.decision?.under).toEqual(UNDER);
    expect(parseWorkspaceChange(JSON.parse(JSON.stringify(act)))).toStrictEqual(act);
  });

  it("is no change with a bad grant, a bad role or a bad id, so an act never reads as a decision of the person alone", () => {
    for (const parts of [{ under: "g1" }, { under: null }, { under: { grant: "g1" } }, { under: { agent: "builder" } }, { before: "boss" }, { before: null }]) {
      expect(parseWorkspaceChange({ ...act, decision: { ...act.decision, ...parts } }), JSON.stringify(parts)).toBeUndefined();
    }
    expect(parseWorkspaceChange({ ...act, reverts: 7 })).toBeUndefined();
    expect(parseWorkspaceChange({ ...act, decision: { ...act.decision, before: "boss" } }, isRoleId)?.decision?.before).toBe("boss");
    expect(parseWorkspaceChange({ ...act, decision: { ...act.decision, under: { ...UNDER, session: 7 } } })?.decision?.under).toStrictEqual({ grant: "g1", agent: "builder" });
  });
});
