// The typed changes of members and grants: the guard, the step-up, the next model, the explanation, the view and the event.
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  applyChange,
  canIn,
  CHANGE_KINDS,
  changeEvent,
  changeWorkspaces,
  checkChange,
  explainRight,
  MEMBER_ROLES,
  memberships,
  modelProblems,
  peopleView,
  personSubject,
  recordGrantState,
  STEP_UP_MAX_AGE_MS,
  STEP_UP_MAX_SKEW_MS,
  WORKSPACE_RIGHTS,
  type ChangeRequest,
  type MemberRole,
  type PeopleChange,
  type RecordGrantModel,
  type Role,
  type WorkspaceModel,
} from "./index.js";

/** A made-up model: two personal workspaces, a lab with three roles, a shop and a vault for the fallback. */
const MODEL: WorkspaceModel = {
  people: [
    { id: "ada", title: "Ada", identities: ["ada"] },
    { id: "ben", title: "Ben", identities: ["ben"] },
    { id: "cai", title: "Cai", identities: ["cai"] },
    { id: "dot", title: "Dot", identities: ["dot"] },
  ],
  workspaces: [
    { id: "ada", title: "Ada personal", members: [{ person: "ada", role: "owner" }], budget: { share: 20 } },
    { id: "lab", title: "Lab", members: [{ person: "ada", role: "owner" }, { person: "ben", role: "member" }, { person: "cai", role: "reader" }], budget: { share: 50 } },
    { id: "shop", title: "Shop", members: [{ person: "ben", role: "owner" }, { person: "ada", role: "member" }], budget: { share: 30 } },
    { id: "vault", title: "Vault", members: [{ person: "ada", role: "owner" }], budget: { share: 0 } },
  ],
  grants: [{ from: "lab", to: "shop", access: ["read"], why: "the lab reads the orders" }],
  labels: { rules: [{ when: { type: "doc" }, workspace: "lab", why: "the work of the lab" }], fallback: "vault" },
};

const NOW = Date.UTC(2026, 11, 21, 12, 0, 0);

/** This function gives a request of `actor` with a fresh passkey step-up of the actor. */
function asked(actor: string | undefined, change: PeopleChange, stepUp: Partial<NonNullable<ChangeRequest["stepUp"]>> | null = {}): ChangeRequest {
  return { actor, change, now: NOW, ...(stepUp === null || actor === undefined ? {} : { stepUp: { person: actor, method: "passkey", at: NOW - 1000, ...stepUp } }) };
}

describe("the guard of a change", () => {
  it("passes the model check", () => {
    expect(modelProblems(MODEL)).toEqual([]);
  });

  it("refuses a member who raises their own role", () => {
    expect(checkChange(MODEL, asked("ben", { kind: "member.set", workspace: "lab", person: "ben", role: "owner" }))).toMatchObject({ ok: false, code: "self-raise", workspace: "lab" });
    expect(checkChange(MODEL, asked("cai", { kind: "member.set", workspace: "lab", person: "cai", role: "member" }))).toMatchObject({ ok: false, code: "self-raise" });
    // A person who is not a member cannot add themselves
    expect(checkChange(MODEL, asked("dot", { kind: "member.set", workspace: "lab", person: "dot", role: "reader" }))).toMatchObject({ ok: false, code: "self-raise" });
  });

  it("refuses a change of a member without admin, and a change of a grant without share on the target", () => {
    expect(checkChange(MODEL, asked("ben", { kind: "member.set", workspace: "lab", person: "dot", role: "reader" }))).toMatchObject({ ok: false, code: "right", why: expect.stringContaining('"admin" on "lab"') });
    expect(checkChange(MODEL, asked("ben", { kind: "member.set", workspace: "lab", person: "cai", role: "reader" }))).toMatchObject({ ok: false, code: "right" });
    // Ada is a member of the shop, not an owner: she cannot open the shop to her lab
    expect(checkChange(MODEL, asked("ada", { kind: "grant.set", from: "lab", to: "shop", access: ["read", "write"] }))).toMatchObject({ ok: false, code: "right", why: expect.stringContaining('"share" on "shop"') });
    expect(checkChange(MODEL, asked("ada", { kind: "grant.revoke", from: "lab", to: "shop" }))).toMatchObject({ ok: false, code: "right" });
  });

  // No other built-in role has `admin` or `share`. Thus the check of the right refuses it, before the step-up
  it.each(MEMBER_ROLES)("accepts a confirmed change of a member or a grant only from an owner: %s", (role) => {
    const model = applyChange(MODEL, { kind: "member.set", workspace: "lab", person: "ben", role });
    const expected = role === "owner" ? { ok: true } : { ok: false, code: "right" };
    expect(checkChange(model, asked("ben", { kind: "member.set", workspace: "lab", person: "dot", role: "reader" }))).toMatchObject(expected);
    expect(checkChange(model, asked("ben", { kind: "grant.set", from: "shop", to: "lab", access: ["read"] }))).toMatchObject(expected);
  });

  it("refuses an actor that is not a person of the model", () => {
    expect(checkChange(MODEL, asked(undefined, { kind: "member.remove", workspace: "lab", person: "cai" }))).toMatchObject({ ok: false, code: "actor" });
    expect(checkChange(MODEL, asked("eve", { kind: "member.remove", workspace: "lab", person: "cai" }))).toMatchObject({ ok: false, code: "actor" });
  });

  it("needs a recent passkey step-up of the actor", () => {
    const change: PeopleChange = { kind: "member.set", workspace: "lab", person: "dot", role: "reader" };
    expect(checkChange(MODEL, asked("ada", change, null))).toMatchObject({ ok: false, code: "step-up", why: expect.stringContaining("needs a passkey step-up") });
    expect(checkChange(MODEL, asked("ada", change, { person: "ben" }))).toMatchObject({ ok: false, code: "step-up", why: expect.stringContaining("another person") });
    expect(checkChange(MODEL, asked("ada", change, { method: "password" as "passkey" }))).toMatchObject({ ok: false, code: "step-up", why: expect.stringContaining("not a passkey") });
    expect(checkChange(MODEL, asked("ada", change, { at: NOW - STEP_UP_MAX_AGE_MS - 1 }))).toMatchObject({ ok: false, code: "step-up", why: expect.stringContaining("older than 5 minutes") });
    expect(checkChange(MODEL, asked("ada", change, { at: NOW + 60_000 }))).toMatchObject({ ok: false, code: "step-up", why: expect.stringContaining("after the time") });
    expect(checkChange(MODEL, asked("ada", change, { at: Number.NaN }))).toMatchObject({ ok: false, code: "step-up" });
    expect(checkChange(MODEL, asked("ada", change, { at: NOW - STEP_UP_MAX_AGE_MS }))).toMatchObject({ ok: true });
  });

  it("accepts a step-up that is up to 30 seconds after the time of the check, and not one millisecond more", () => {
    const change: PeopleChange = { kind: "member.set", workspace: "lab", person: "dot", role: "reader" };
    expect(STEP_UP_MAX_SKEW_MS).toBe(30_000);
    expect(checkChange(MODEL, asked("ada", change, { at: NOW + 30_000 }))).toMatchObject({ ok: true });
    expect(checkChange(MODEL, asked("ada", change, { at: NOW + 30_001 }))).toMatchObject({ ok: false, code: "step-up" });
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])("refuses each step-up when the clock of the host gives %s", (now) => {
    const request = asked("ada", { kind: "member.set", workspace: "lab", person: "dot", role: "reader" }, { at: 0 });
    expect(checkChange(MODEL, { ...request, now })).toMatchObject({ ok: false, code: "step-up", why: expect.stringContaining("clock") });
  });

  it("refuses a source that the actor does not read and an unknown source with the same words, when the host asks for a readable source", () => {
    // Ben does not read the personal workspace of Ada
    const ask = (from: string, readableSource?: boolean) => checkChange(MODEL, { ...asked("ben", { kind: "grant.set", from, to: "shop", access: ["read"] }), readableSource });
    const words = (from: string) => {
      const decision = ask(from, true);
      return decision.ok ? "accepted" : JSON.stringify(decision).replaceAll(from, "SOURCE");
    };
    expect(words("ada")).toContain("not a workspace that you read");
    expect(words("gone")).toBe(words("ada"));
    expect(ask("lab", true)).toMatchObject({ ok: true });
    expect(ask("ada")).toMatchObject({ ok: true });
  });

  it("refuses a change that leaves a workspace without an owner", () => {
    const removal = checkChange(MODEL, asked("ada", { kind: "member.remove", workspace: "lab", person: "ada" }));
    expect(removal).toMatchObject({ ok: false, code: "model", problems: ['workspace "lab": give the workspace at least one owner.'] });
    // A lower role of the last owner is not a raise, but the next model has no owner
    expect(checkChange(MODEL, asked("ada", { kind: "member.set", workspace: "lab", person: "ada", role: "member" }))).toMatchObject({ ok: false, code: "model" });
    // With a second owner, the first owner can go
    const two = applyChange(MODEL, { kind: "member.set", workspace: "lab", person: "ben", role: "owner" });
    expect(checkChange(two, asked("ada", { kind: "member.remove", workspace: "lab", person: "ada" }))).toMatchObject({ ok: true, changed: true });
  });

  it("refuses each change that gives the model a new problem", () => {
    // No grant can reach the fallback, and the fallback has one member
    expect(checkChange(MODEL, asked("ada", { kind: "grant.set", from: "lab", to: "vault", access: ["read"] }))).toMatchObject({ ok: false, code: "model" });
    expect(checkChange(MODEL, asked("ada", { kind: "member.set", workspace: "vault", person: "ben", role: "reader" }))).toMatchObject({ ok: false, code: "model" });
    expect(checkChange(MODEL, asked("ada", { kind: "member.set", workspace: "lab", person: "eve", role: "reader" }))).toMatchObject({ ok: false, code: "model", problems: [expect.stringContaining('"eve" is not a person')] });
  });

  it("refuses each change on a model with a problem", () => {
    const bad: WorkspaceModel = { ...MODEL, labels: { ...MODEL.labels, fallback: "none" } };
    expect(checkChange(bad, asked("ada", { kind: "member.remove", workspace: "lab", person: "cai" }))).toMatchObject({ ok: false, code: "model" });
  });

  it("checks the actor before the model, so a stranger learns nothing about the model", () => {
    const bad: WorkspaceModel = { ...MODEL, labels: { ...MODEL.labels, fallback: "none" } };
    for (const actor of [undefined, "eve"]) {
      const decision = checkChange(bad, asked(actor, { kind: "member.remove", workspace: "lab", person: "cai" }));
      expect(decision).toMatchObject({ ok: false, code: "actor" });
      // The refusal holds no problem of the model
      expect(decision).not.toHaveProperty("problems");
      expect(JSON.stringify(decision)).not.toContain("none");
    }
  });

  it("accepts a change of an owner with a step-up, and gives the next model and the state before", () => {
    const added = checkChange(MODEL, asked("ada", { kind: "member.set", workspace: "lab", person: "dot", role: "reader" }));
    expect(added).toMatchObject({ ok: true, changed: true, workspace: "lab", right: "admin", before: null });
    if (!added.ok) throw new Error("accepted");
    expect(memberships(added.model, "dot").get("lab")).toBe("reader");
    expect(memberships(MODEL, "dot").get("lab")).toBeUndefined();
    const raised = checkChange(MODEL, asked("ada", { kind: "member.set", workspace: "lab", person: "cai", role: "member" }));
    expect(raised).toMatchObject({ ok: true, before: { person: "cai", role: "reader" } });
    if (!raised.ok) throw new Error("accepted");
    // The member keeps its place in the list
    expect(raised.model.workspaces[1]?.members.map((member) => member.person)).toEqual(["ada", "ben", "cai"]);
    const granted = checkChange(MODEL, asked("ben", { kind: "grant.set", from: "lab", to: "shop", access: ["read", "write"], why: "the lab writes the orders" }));
    expect(granted).toMatchObject({ ok: true, right: "share", before: { from: "lab", to: "shop", access: ["read"] } });
    if (!granted.ok) throw new Error("accepted");
    expect(granted.model.grants).toEqual([{ from: "lab", to: "shop", access: ["read", "write"], why: "the lab writes the orders" }]);
    expect(checkChange(MODEL, asked("ben", { kind: "grant.revoke", from: "lab", to: "shop" }))).toMatchObject({ ok: true, changed: true });
  });

  it("keeps the reason of a grant when the change gives none", () => {
    const wider = checkChange(MODEL, asked("ben", { kind: "grant.set", from: "lab", to: "shop", access: ["read", "write"] }));
    expect(wider.ok && wider.model.grants).toEqual([{ from: "lab", to: "shop", access: ["read", "write"], why: "the lab reads the orders" }]);
  });

  it("marks a change with the same access in another order as a change with no effect", () => {
    const both = applyChange(MODEL, { kind: "grant.set", from: "lab", to: "shop", access: ["read", "write"] });
    expect(checkChange(both, asked("ben", { kind: "grant.set", from: "lab", to: "shop", access: ["write", "read"] }))).toMatchObject({ ok: true, changed: false });
    expect(checkChange(both, asked("ben", { kind: "grant.set", from: "lab", to: "shop", access: ["write"] }))).toMatchObject({ ok: true, changed: true });
  });

  it("revokes a grant of a join that then has the sides of another join, and nests the one under the other", () => {
    const join = (id: string) => ({ id, title: id, members: [{ person: "ada", role: "owner" }], budget: { share: 0 } });
    const model: WorkspaceModel = {
      ...MODEL,
      workspaces: [...MODEL.workspaces, join("narrow"), join("wide")],
      grants: [
        ...(["ada", "lab"] as const).map((to) => ({ from: "narrow", to, access: ["read", "write"] as const })),
        ...(["ada", "lab", "shop"] as const).map((to) => ({ from: "wide", to, access: ["read"] as const })),
      ],
    };
    expect(modelProblems(model)).toEqual([]);
    const decision = checkChange(model, asked("ben", { kind: "grant.revoke", from: "wide", to: "shop" }));
    expect(decision).toMatchObject({ ok: true, changed: true });
    if (!decision.ok) return;
    expect(decision.model.workspaces.find((workspace) => workspace.id === "wide")?.parent).toBe("narrow");
    expect(decision.model.grants.some((grant) => grant.from === "wide" && grant.to === "shop")).toBe(false);
  });

  it("nests the other join when it reaches less, and refuses when no join of the two reaches as much as the other one", () => {
    const join = (id: string) => ({ id, title: id, members: [{ person: "ada", role: "owner" }], budget: { share: 0 } });
    const model = (narrow: readonly ("read" | "write")[], wide: readonly ("read" | "write")[]): WorkspaceModel => ({
      ...MODEL,
      workspaces: [...MODEL.workspaces, join("narrow"), join("wide")],
      grants: [...["ada", "lab"].map((to) => ({ from: "narrow", to, access: narrow })), ...["ada", "lab", "shop"].map((to) => ({ from: "wide", to, access: wide }))],
    });
    const revoke = asked("ben", { kind: "grant.revoke", from: "wide", to: "shop" });
    const wider = checkChange(model(["read"], ["read", "write"]), revoke);
    expect(wider.ok && wider.model.workspaces.find((workspace) => workspace.id === "narrow")?.parent).toBe("wide");
    expect(checkChange(model(["read"], ["write"]), revoke)).toMatchObject({ ok: false, code: "model" });
  });

  it("gives the record grants whose state changes with the owners of their home", () => {
    const two = applyChange(MODEL, { kind: "member.set", workspace: "lab", person: "ben", role: "owner" });
    const grant = { record: { kind: "table", id: "orders" }, home: "lab", grantee: "shop", access: ["read"], by: "ada", at: "2026-12-20T10:00:00Z", approvals: [{ person: "ada", at: "2026-12-20T10:00:00Z" }] } as const;
    const model: RecordGrantModel = { ...two, recordGrants: [grant] };
    expect(modelProblems(model)).toEqual([]);
    expect(recordGrantState(model, grant)).toBe("waiting");
    // Ben did not approve the grant. His removal makes it active, so the change tells it
    const change: PeopleChange = { kind: "member.remove", workspace: "lab", person: "ben" };
    const decision = checkChange(model, asked("ada", change));
    const expected = [{ record: grant.record, home: "lab", grantee: "shop", before: "waiting", after: "active" }];
    expect(decision).toMatchObject({ ok: true, recordGrants: expected });
    if (!decision.ok) return;
    expect(changeEvent({ actor: "ada", change, now: NOW }, decision.before, undefined, undefined, decision.recordGrants).recordGrants).toEqual(expected);
    // A change with no effect on a record grant has no such field
    expect(checkChange(model, asked("ada", { kind: "member.remove", workspace: "lab", person: "cai" }))).not.toHaveProperty("recordGrants");
  });

  it("marks a change with no effect", () => {
    expect(checkChange(MODEL, asked("ada", { kind: "member.set", workspace: "lab", person: "cai", role: "reader" }))).toMatchObject({ ok: true, changed: false });
    expect(checkChange(MODEL, asked("ben", { kind: "grant.revoke", from: "ada", to: "shop" }))).toMatchObject({ ok: true, changed: false });
    expect(checkChange(MODEL, asked("ada", { kind: "member.remove", workspace: "lab", person: "dot" }))).toMatchObject({ ok: true, changed: false });
  });
});

describe("the handover of an owner", () => {
  const handover = (workspace: string, from: string, person: string): PeopleChange => ({ kind: "owner.handover", workspace, from, person });

  it("is a kind of change", () => {
    expect(CHANGE_KINDS).toContain("owner.handover");
  });

  it("gives the fallback, which has one member, another owner in one step", () => {
    const decision = checkChange(MODEL, asked("ada", handover("vault", "ada", "dot")));
    expect(decision).toMatchObject({ ok: true, changed: true, workspace: "vault", right: "admin", before: { person: "ada", role: "owner" } });
    if (!decision.ok) return;
    expect(decision.model.workspaces.find((workspace) => workspace.id === "vault")?.members).toEqual([{ person: "dot", role: "owner" }]);
  });

  it("moves the priority, takes the old membership of the person away and removes the home of the owner who leaves", () => {
    const model: WorkspaceModel = {
      ...MODEL,
      people: MODEL.people.map((person) => (person.id === "ada" ? { ...person, home: "lab" } : person)),
      workspaces: MODEL.workspaces.map((workspace) => (workspace.id === "lab" ? { ...workspace, priority: "ada" } : workspace)),
    };
    const decision = checkChange(model, asked("ada", handover("lab", "ada", "ben")));
    expect(decision).toMatchObject({ ok: true, changed: true });
    if (!decision.ok) return;
    const lab = decision.model.workspaces.find((workspace) => workspace.id === "lab");
    expect(lab).toMatchObject({ priority: "ben", members: [{ person: "ben", role: "owner" }, { person: "cai", role: "reader" }] });
    expect(decision.model.people.find((person) => person.id === "ada")).not.toHaveProperty("home");
  });

  it("refuses a person who is not an owner, a person who takes the place for themself, and a place that is not of an owner", () => {
    expect(checkChange(MODEL, asked("ben", handover("lab", "ada", "dot")))).toMatchObject({ ok: false, code: "right" });
    expect(checkChange(custom("chief"), asked("ben", handover("lab", "ada", "dot")))).toMatchObject({ ok: false, code: "owner" });
    expect(checkChange(custom("chief"), asked("ben", handover("lab", "ada", "ben")))).toMatchObject({ ok: false, code: "self-raise" });
    expect(checkChange(MODEL, asked("ada", handover("lab", "ben", "dot")))).toMatchObject({ ok: false, code: "model", why: expect.stringContaining('"ben" is not an owner') });
    expect(checkChange(MODEL, asked("ada", handover("lab", "ada", "dot"), null))).toMatchObject({ ok: false, code: "step-up" });
    expect(checkChange(MODEL, asked("ada", handover("lab", "ada", "ada")))).toMatchObject({ ok: true, changed: false });
  });
});

/** Roles as data: two ways to get `admin`, a role between member and admin, and a role that applies only in the shop. */
const CUSTOM: readonly Role[] = [
  { id: "chief", title: "Chief", rights: ["admin"] },
  { id: "deputy", title: "Deputy", rights: [], includes: ["chief"] },
  { id: "editor", title: "Editor", rights: ["share"], includes: ["member"] },
  { id: "looker", title: "Looker", rights: ["read"] },
  { id: "dropbox", title: "Drop box", rights: ["write"] },
  { id: "clerk", title: "Clerk of the shop", rights: ["read", "write"], workspaces: ["shop"] },
];

/** This function gives the made-up model with the custom roles, where Ben has the role `role` in the lab. */
const custom = (role: MemberRole): WorkspaceModel => applyChange({ ...MODEL, memberRoles: CUSTOM }, { kind: "member.set", workspace: "lab", person: "ben", role });
const setRole = (person: string, role: MemberRole): PeopleChange => ({ kind: "member.set", workspace: "lab", person, role });

describe("the guard of a change with custom roles", () => {
  it.each(["chief", "deputy"])("refuses a person with the custom admin role %s who makes themself an owner", (role) => {
    expect(modelProblems(custom(role))).toEqual([]);
    expect(checkChange(custom(role), asked("ben", setRole("ben", "owner")))).toMatchObject({ ok: false, code: "self-raise" });
  });

  it.each(["chief", "deputy"])("refuses a person with the custom admin role %s who makes another person an owner", (role) => {
    for (const person of ["cai", "dot"]) {
      expect(checkChange(custom(role), asked("ben", setRole(person, "owner")))).toMatchObject({ ok: false, code: "owner", why: 'Only an owner of "lab" can confirm a change of its rights.' });
    }
  });

  it("accepts no other change from a custom role with admin or share, with or without a passkey", () => {
    const share: PeopleChange = { kind: "grant.set", from: "shop", to: "lab", access: ["read"] };
    const refused = { ok: false, code: "owner", why: expect.stringContaining("Only an owner") };
    for (const change of [setRole("dot", "reader"), setRole("ben", "reader"), { kind: "member.remove", workspace: "lab", person: "ada" } as const, share]) {
      for (const stepUp of [{}, null]) expect(checkChange(custom("chief"), asked("ben", change, stepUp))).toMatchObject(refused);
    }
    expect(checkChange(custom("editor"), asked("ben", share))).toMatchObject(refused);
    expect(checkChange(custom("editor"), asked("ben", setRole("dot", "reader")))).toMatchObject({ ok: false, code: "right" });
  });

  it("lets an owner make an owner of a person with a custom role, and give a custom role", () => {
    expect(checkChange(custom("chief"), asked("ada", setRole("ben", "owner")))).toMatchObject({ ok: true, changed: true, before: { person: "ben", role: "chief" } });
    const given = checkChange(custom("reader"), asked("ada", setRole("dot", "chief")));
    expect(given).toMatchObject({ ok: true, changed: true, before: null });
    if (!given.ok) throw new Error("accepted");
    expect(memberships(given.model, "dot").get("lab")).toBe("chief");
  });

  it("refuses a role that the model does not define, and a role that does not apply in the workspace", () => {
    expect(checkChange(custom("reader"), asked("ada", setRole("ben", "ghost")))).toMatchObject({ ok: false, code: "model", problems: [expect.stringContaining('the role "ghost"')] });
    expect(checkChange(custom("reader"), asked("ada", setRole("ben", "clerk")))).toMatchObject({ ok: false, code: "model", problems: [expect.stringContaining("does not apply in this workspace")] });
  });

  // The rank of a custom role is the rank of the highest standard role below `owner` whose rights it holds
  it.each([
    ["looker", "member", "self-raise"],
    ["looker", "editor", "self-raise"],
    ["looker", "reader", "right"],
    ["reader", "looker", "right"],
    ["dropbox", "reader", "self-raise"],
    ["editor", "member", "right"],
    ["member", "chief", "right"],
    ["editor", "owner", "self-raise"],
    ["chief", "member", "owner"],
    // A role that does not apply in the workspace gives no right there, so it is no raise
    ["looker", "clerk", "right"],
  ])("compares the own role %s with %s by the standard role that each one holds: %s", (from, to, code) => {
    expect(checkChange(custom(from), asked("ben", setRole("ben", to)))).toMatchObject({ ok: false, code });
  });
});

/** The made-up model with the custom roles, where Ben is also an owner of the lab and Ada is also an owner of the shop. */
const shared = [
  { kind: "member.set", workspace: "lab", person: "ben", role: "owner" },
  { kind: "member.set", workspace: "shop", person: "ada", role: "owner" },
].reduce<WorkspaceModel>((model, change) => applyChange(model, change as PeopleChange), { ...MODEL, memberRoles: CUSTOM });
const AUDITOR: Role = { id: "auditor", title: "Auditor", rights: ["read"], workspaces: ["lab"] };
const define = (role: Role, workspace = "lab"): PeopleChange => ({ kind: "role.set", workspace, role });
const drop = (role: string, workspace = "lab"): PeopleChange => ({ kind: "role.remove", workspace, role });

describe("the guard of a change of a role", () => {
  it("lets an owner define a role, change it and remove it, and gives the state before", () => {
    const added = checkChange(MODEL, asked("ada", define(AUDITOR)));
    expect(added).toMatchObject({ ok: true, changed: true, workspace: "lab", right: "admin", before: null });
    if (!added.ok) throw new Error("accepted");
    expect(added.model.memberRoles).toEqual([AUDITOR]);
    expect(MODEL.memberRoles).toBeUndefined();
    const wider: Role = { ...AUDITOR, rights: ["read", "write"] };
    const changed = checkChange(added.model, asked("ada", define(wider)));
    expect(changed).toMatchObject({ ok: true, changed: true, before: AUDITOR });
    if (!changed.ok) throw new Error("accepted");
    expect(changed.model.memberRoles).toEqual([wider]);
    const removed = checkChange(changed.model, asked("ada", drop("auditor")));
    expect(removed).toMatchObject({ ok: true, changed: true, before: wider });
    if (!removed.ok) throw new Error("accepted");
    expect(removed.model.memberRoles).toEqual([]);
  });

  it("keeps the place of a role that changes, and copies the role", () => {
    const next = applyChange({ ...MODEL, memberRoles: CUSTOM }, define({ id: "looker", title: "Looks", rights: ["read"] }));
    expect(next.memberRoles?.map((role) => role.id)).toEqual(CUSTOM.map((role) => role.id));
    expect(next.memberRoles?.[3]).toEqual({ id: "looker", title: "Looks", rights: ["read"] });
  });

  it("marks a role change with no effect", () => {
    const clerk = CUSTOM.find((role) => role.id === "clerk")!;
    // The order of the fields of the record makes no change
    const same = { workspaces: clerk.workspaces, rights: clerk.rights, title: clerk.title, id: clerk.id } as Role;
    expect(checkChange(shared, asked("ben", define(same, "shop")))).toMatchObject({ ok: true, changed: false });
    expect(checkChange(MODEL, asked("ada", drop("ghost")))).toMatchObject({ ok: true, changed: false, before: null });
  });

  it("needs admin in each workspace where the role applies, before and after the change", () => {
    // Ada is an owner of the lab, and only a member of the shop
    expect(checkChange(MODEL, asked("ada", define({ ...AUDITOR, workspaces: ["lab", "shop"] })))).toMatchObject({ ok: false, code: "right" });
    // A role with no list of workspaces applies in each one, also in the personal workspace of Ada and in the shop of Ben
    const { workspaces: _none, ...everywhere } = AUDITOR;
    expect(checkChange(MODEL, asked("ada", define(everywhere)))).toMatchObject({ ok: false, code: "right" });
    expect(checkChange(MODEL, asked("ben", define(AUDITOR)))).toMatchObject({ ok: false, code: "right" });
    // The clerk applies in the shop: an owner of the lab cannot move it into the lab, and cannot remove it
    const model: WorkspaceModel = { ...MODEL, memberRoles: CUSTOM };
    const clerk = CUSTOM.find((role) => role.id === "clerk")!;
    expect(checkChange(model, asked("ada", define({ ...clerk, workspaces: ["lab"] })))).toMatchObject({ ok: false, code: "right" });
    expect(checkChange(model, asked("ada", drop("clerk")))).toMatchObject({ ok: false, code: "right" });
    // The refusal names no workspace that the actor did not name
    expect(JSON.stringify(checkChange(model, asked("ada", drop("clerk"))))).not.toContain("shop");
    // An owner of the two workspaces can move it
    expect(checkChange(shared, asked("ada", define({ ...clerk, workspaces: ["lab"] })))).toMatchObject({ ok: true, changed: true });
  });

  it("needs an owner of each workspace, and not a custom role with admin", () => {
    expect(checkChange(custom("chief"), asked("ben", define(AUDITOR)))).toMatchObject({ ok: false, code: "owner", why: 'Only an owner of "lab" can confirm a change of its rights.' });
    // Ben is an owner of the shop, but only a chief of the lab
    expect(checkChange(custom("chief"), asked("ben", define({ ...AUDITOR, workspaces: ["shop", "lab"] }, "shop")))).toMatchObject({ ok: false, code: "owner" });
    expect(checkChange(MODEL, asked("ada", define(AUDITOR), null))).toMatchObject({ ok: false, code: "step-up", why: expect.stringContaining("needs a passkey step-up") });
    expect(checkChange(MODEL, asked("eve", define(AUDITOR)))).toMatchObject({ ok: false, code: "actor" });
  });

  it("refuses a person who raises their own role through its definition, also through an inclusion", () => {
    expect(checkChange(custom("looker"), asked("ben", define({ id: "looker", title: "Looker", rights: ["read", "write"], workspaces: ["lab"] })))).toMatchObject({ ok: false, code: "self-raise" });
    // The editor has share and includes no chief. The deputy gets its rights from the chief
    const part: WorkspaceModel = { ...custom("deputy"), memberRoles: [{ id: "chief", title: "Chief", rights: ["read"] }, ...CUSTOM.slice(1)] };
    expect(modelProblems(part)).toEqual([]);
    expect(checkChange(part, asked("ben", define({ id: "chief", title: "Chief", rights: ["admin"] })))).toMatchObject({ ok: false, code: "self-raise" });
    // A lower role is no raise: the right refuses it
    expect(checkChange(custom("editor"), asked("ben", define({ id: "editor", title: "Editor", rights: ["read"] })))).toMatchObject({ ok: false, code: "right" });
  });

  it("refuses a role that gives the model a problem", () => {
    const problem = (change: PeopleChange) => checkChange(shared, asked("ada", change));
    expect(problem(define({ ...AUDITOR, rights: ["fly"] }))).toMatchObject({ ok: false, code: "model", problems: [expect.stringContaining('the right "fly"')] });
    expect(problem(define({ ...AUDITOR, workspaces: ["lab", "none"] }))).toMatchObject({ ok: false, code: "model", problems: [expect.stringContaining('"none" is not a workspace')] });
    expect(problem(define({ ...AUDITOR, includes: ["clerk"] }))).toMatchObject({ ok: false, code: "model", problems: [expect.stringContaining('"clerk" does not apply in lab')] });
    // A role of no workspace, and a role that does not apply in the workspace of the change
    expect(problem(define({ ...AUDITOR, workspaces: [] }))).toMatchObject({ ok: false, code: "model" });
    expect(problem(define({ ...AUDITOR, workspaces: ["shop"] }))).toMatchObject({ ok: false, code: "model", why: expect.stringContaining('does not apply in "lab"') });
  });

  it("refuses the removal of a role in use, and each change of a built-in role", () => {
    const used = applyChange(shared, { kind: "member.set", workspace: "shop", person: "cai", role: "clerk" });
    expect(checkChange(used, asked("ben", drop("clerk", "shop")))).toMatchObject({ ok: false, code: "model", problems: [expect.stringContaining('the role "clerk"')] });
    // Ada is an owner of each workspace of this model
    const all = applyChange(MODEL, { kind: "member.set", workspace: "shop", person: "ada", role: "owner" });
    expect(checkChange(all, asked("ada", define({ id: "reader", title: "Reader", rights: ["admin"] })))).toMatchObject({ ok: false, code: "model" });
    expect(checkChange(all, asked("ada", drop("reader")))).toMatchObject({ ok: false, code: "model", why: expect.stringContaining("built in") });
  });

  it("names each workspace of a role in the event of its change", () => {
    const change = define({ ...AUDITOR, workspaces: ["lab", "shop"] });
    const event = changeEvent({ actor: "ada", change, now: NOW }, AUDITOR);
    expect(event).toMatchObject({ type: "access.role.set", workspace: "lab", before: AUDITOR, change });
    expect(changeWorkspaces(shared, drop("clerk", "shop"))).toEqual(["shop"]);
    expect(changeWorkspaces(shared, change)).toEqual(["lab", "shop"]);
    expect(changeWorkspaces(shared, { kind: "grant.revoke", from: "lab", to: "shop" })).toEqual(["shop"]);
  });
});

describe("the explanation of a right", () => {
  it("names a custom role with the rights of its included roles, and a role that gives no right", () => {
    expect(explainRight(custom("editor"), "ben", "share", "lab")).toEqual({
      person: "ben",
      right: "share",
      workspace: "lab",
      ok: true,
      role: "editor",
      roleRights: ["read", "write", "share"],
      rights: ["read", "write", "share"],
      why: '"ben" has the role "editor" in "lab". The role "editor" gives read and write and share. Thus "ben" has "share".',
    });
    expect(explainRight(custom("deputy"), "ben", "write", "lab")).toMatchObject({ ok: true, roleRights: ["admin"], rights: ["admin", "share", "write", "read"] });
    expect(explainRight(custom("clerk"), "ben", "read", "lab")).toMatchObject({ ok: false, roleRights: [], rights: [], why: '"ben" has the role "clerk" in "lab". The role "clerk" gives no right in "lab".' });
  });

  it("names the role and the rights that it gives", () => {
    expect(explainRight(MODEL, "ada", "share", "lab")).toEqual({
      person: "ada",
      right: "share",
      workspace: "lab",
      ok: true,
      role: "owner",
      roleRights: ["admin"],
      rights: ["admin", "share", "write", "read"],
      why: '"ada" is an owner of "lab". The role "owner" gives admin, which gives share, write, read. Thus "ada" has "share".',
    });
    expect(explainRight(MODEL, "cai", "write", "lab")).toMatchObject({ ok: false, role: "reader", why: expect.stringContaining('"write" is not one of them') });
  });

  it("tells that a grant gives a person no right", () => {
    expect(explainRight(MODEL, "cai", "read", "shop")).toMatchObject({ ok: false, why: expect.stringContaining("A grant gives a person no right") });
    expect(explainRight(MODEL, "eve", "read", "lab")).toMatchObject({ ok: false, why: '"eve" is not a person of the model.' });
    expect(explainRight(MODEL, "ada", "read", "none")).toMatchObject({ ok: false, why: '"none" is not a workspace of the model.' });
  });
});

describe("the explanation for a viewer", () => {
  it("gives a person who is not in the model and a person who is not a member the same words", () => {
    const words = (person: string) => JSON.stringify(explainRight(MODEL, person, "read", "lab", "cai")).replaceAll(person, "PERSON");
    expect(words("eve")).toBe(words("dot"));
    expect(words("dot")).toContain("is not a member of");
  });
});

describe("the view of the people", () => {
  it("gives the grants out of a workspace only from that workspace", () => {
    const model: WorkspaceModel = { ...MODEL, grants: [...MODEL.grants, { from: "shop", to: "ada", access: ["read"] }] };
    const lab = peopleView(model, "cai").workspaces[0];
    expect(lab?.grantsOut.map((grant) => `${grant.from} ${grant.to}`)).toEqual(["lab shop"]);
    expect(lab?.grantsIn).toEqual([]);
  });

  it("lets only an owner change the members and the grants, because only an owner can confirm a change", () => {
    const labOf = (role: MemberRole) => peopleView(custom(role), "ben").workspaces.find((workspace) => workspace.id === "lab");
    expect(labOf("chief")).toMatchObject({ canAdmin: false, canShare: false });
    expect(labOf("editor")).toMatchObject({ canAdmin: false, canShare: false });
    expect(labOf("owner")).toMatchObject({ canAdmin: true, canShare: true });
  });

  it("shows only the workspaces that the viewer reads, and the people of them", () => {
    const view = peopleView(MODEL, "cai");
    expect(view.workspaces.map((workspace) => workspace.id)).toEqual(["lab"]);
    expect(view.people.map((person) => person.id)).toEqual(["ada", "ben", "cai"]);
    expect(view.workspaces[0]).toMatchObject({ canAdmin: false, canShare: false, grantsOut: [{ from: "lab", to: "shop" }], grantsIn: [] });
    expect(peopleView(MODEL, "ben").workspaces.find((workspace) => workspace.id === "shop")).toMatchObject({ canAdmin: true, canShare: true, grantsIn: [{ from: "lab" }] });
    expect(peopleView(MODEL, undefined)).toEqual({ people: [], workspaces: [] });
    expect(JSON.stringify(peopleView(MODEL, "ada"))).not.toContain("identities");
  });
});

describe("the event of a change", () => {
  it("has the type of the kind, the workspace, the time, the actor and the trace", () => {
    const change: PeopleChange = { kind: "grant.revoke", from: "lab", to: "shop" };
    expect(changeEvent({ actor: "ben", change, now: NOW }, MODEL.grants[0] ?? null, "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01")).toEqual({
      type: "access.grant.revoke",
      workspace: "shop",
      time: "2026-12-21T12:00:00.000Z",
      actor: "ben",
      change,
      before: MODEL.grants[0],
      traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01",
    });
  });
});

/** The rank of a built-in role. No role has the rank -1. */
const rank = (role: MemberRole | undefined): number => ["reader", "member", "owner"].indexOf(role ?? "");

const PEOPLE = ["ada", "ben", "cai", "dot", "eve"] as const;
const SPACES = ["ada", "lab", "shop", "vault", "none"] as const;
const changes: fc.Arbitrary<PeopleChange> = fc.oneof(
  fc.record({ kind: fc.constant("member.set" as const), workspace: fc.constantFrom(...SPACES), person: fc.constantFrom(...PEOPLE), role: fc.constantFrom(...MEMBER_ROLES) }),
  fc.record({ kind: fc.constant("member.remove" as const), workspace: fc.constantFrom(...SPACES), person: fc.constantFrom(...PEOPLE) }),
  fc.record({ kind: fc.constant("grant.set" as const), from: fc.constantFrom(...SPACES), to: fc.constantFrom(...SPACES), access: fc.subarray(["read", "write"] as ("read" | "write")[], { minLength: 1 }) }),
  fc.record({ kind: fc.constant("grant.revoke" as const), from: fc.constantFrom(...SPACES), to: fc.constantFrom(...SPACES) }),
  fc.record({ kind: fc.constant("owner.handover" as const), workspace: fc.constantFrom(...SPACES), from: fc.constantFrom(...PEOPLE), person: fc.constantFrom(...PEOPLE) }),
);
const roleChanges: fc.Arbitrary<PeopleChange> = fc.oneof(
  fc.record({
    kind: fc.constant("role.set" as const),
    workspace: fc.constantFrom(...SPACES),
    role: fc.record(
      { id: fc.constantFrom(...CUSTOM.map((role) => role.id), "fresh", "owner"), title: fc.constant("Role"), rights: fc.subarray([...WORKSPACE_RIGHTS.all]), includes: fc.subarray(["member", "chief", "fresh"]), workspaces: fc.subarray([...SPACES]) },
      { requiredKeys: ["id", "title", "rights"] },
    ),
  }),
  fc.record({ kind: fc.constant("role.remove" as const), workspace: fc.constantFrom(...SPACES), role: fc.constantFrom(...CUSTOM.map((role) => role.id), "ghost", "owner") }),
);
const steps = fc.array(fc.record({ actor: fc.constantFrom(...PEOPLE), change: changes, stepUp: fc.boolean() }), { maxLength: 30 });

/** This function freezes a value and each value in it. */
function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const item of Object.values(value)) deepFreeze(item);
    Object.freeze(value);
  }
  return value;
}

describe("the properties of the guard", () => {
  it("changes the rights of a person through a role only in the workspaces that the actor owns", () => {
    const start = [setRole("ben", "chief"), setRole("cai", "deputy")].reduce(applyChange, shared);
    fc.assert(
      fc.property(fc.array(fc.record({ actor: fc.constantFrom(...PEOPLE), change: roleChanges }), { maxLength: 20 }), (list) => {
        let model: WorkspaceModel = start;
        for (const step of list) {
          const decision = checkChange(model, asked(step.actor, step.change));
          if (!decision.ok) continue;
          expect(modelProblems(decision.model)).toEqual([]);
          for (const workspace of model.workspaces) {
            if (memberships(model, step.actor).get(workspace.id) === "owner") continue;
            for (const member of workspace.members) for (const right of WORKSPACE_RIGHTS.all) expect(canIn(decision.model, right, workspace.id, personSubject(member.person))).toBe(canIn(model, right, workspace.id, personSubject(member.person)));
          }
          model = decision.model;
        }
      }),
      { seed: seedOf("access/changes/role-scope"), numRuns: 300 },
    );
  });

  it("keeps a good model and an owner in each workspace after each accepted change", () => {
    fc.assert(
      fc.property(steps, (list) => {
        let model = MODEL;
        for (const step of list) {
          const decision = checkChange(model, asked(step.actor, step.change, step.stepUp ? {} : null));
          if (!decision.ok) continue;
          model = decision.model;
          expect(modelProblems(model)).toEqual([]);
          for (const workspace of model.workspaces) expect(workspace.members.some((member) => member.role === "owner")).toBe(true);
        }
      }),
      { seed: seedOf("access/changes/owner-stays"), numRuns: 200 },
    );
  });

  it("gives no actor a higher role of their own, and accepts a change only from an owner with a step-up", () => {
    fc.assert(
      fc.property(steps, (list) => {
        let model = MODEL;
        for (const step of list) {
          const decision = checkChange(model, asked(step.actor, step.change, step.stepUp ? {} : null));
          if (!step.stepUp) expect(decision.ok).toBe(false);
          if (!decision.ok) continue;
          expect(memberships(model, step.actor).get(decision.workspace)).toBe("owner");
          for (const workspace of model.workspaces) {
            expect(rank(memberships(decision.model, step.actor).get(workspace.id))).toBeLessThanOrEqual(rank(memberships(model, step.actor).get(workspace.id)));
          }
          model = decision.model;
        }
      }),
      { seed: seedOf("access/changes/no-self-raise"), numRuns: 200 },
    );
  });

  // An owner and a custom role with `admin` have the same rights in the engine, but only an owner confirms a change.
  // Thus the role `owner` counts as one more right here.
  it("gives no person more rights than the actor has, for random custom roles", () => {
    const rightsOf = (model: WorkspaceModel, person: string, workspace: string): string[] => {
      const rights = WORKSPACE_RIGHTS.all.filter((right) => canIn(model, right, workspace, personSubject(person)));
      return memberships(model, person).get(workspace) === "owner" ? [...rights, "owner"] : rights;
    };
    const spaces = MODEL.workspaces.map((workspace) => workspace.id);
    const people = MODEL.people.map((person) => person.id);
    const anyRole = fc.constantFrom("a", "b", "c", ...MEMBER_ROLES);
    // A role includes only the roles before it, so the inclusions make no loop
    const roleOf = (id: string, before: readonly string[]): fc.Arbitrary<Role> =>
      fc.record(
        { id: fc.constant(id), title: fc.constant("Role"), rights: fc.subarray([...WORKSPACE_RIGHTS.all], { minLength: 1 }), includes: fc.subarray([...before, ...MEMBER_ROLES]), workspaces: fc.subarray(spaces, { minLength: 1 }) },
        { requiredKeys: ["id", "title", "rights"] },
      );
    const models = fc
      .record({ memberRoles: fc.tuple(roleOf("a", []), roleOf("b", ["a"]), roleOf("c", ["a", "b"])), ben: anyRole, cai: anyRole })
      .map(({ memberRoles, ben, cai }): WorkspaceModel => ({
        ...MODEL,
        memberRoles,
        workspaces: MODEL.workspaces.map((workspace) => (workspace.id === "lab" ? { ...workspace, members: [{ person: "ada", role: "owner" }, { person: "ben", role: ben }, { person: "cai", role: cai }] } : workspace)),
      }))
      .filter((model) => modelProblems(model).length === 0);
    const anyChange: fc.Arbitrary<PeopleChange> = fc.oneof(
      fc.record({ kind: fc.constant("member.set" as const), workspace: fc.constantFrom("lab", "shop"), person: fc.constantFrom(...people), role: anyRole }),
      changes,
    );
    let accepted = 0;
    let customAdmins = 0;
    fc.assert(
      fc.property(models, fc.array(fc.tuple(fc.constantFrom(...people), anyChange), { minLength: 1, maxLength: 12 }), (first, list) => {
        let model = first;
        for (const [actor, change] of list) {
          const own = new Map(spaces.map((id) => [id, rightsOf(model, actor, id)]));
          if ([...own.values()].some((rights) => rights.includes("admin") && !rights.includes("owner"))) customAdmins += 1;
          const decision = checkChange(model, asked(actor, change));
          if (!decision.ok) continue;
          accepted += 1;
          for (const id of spaces) {
            for (const person of people) {
              const before = rightsOf(model, person, id);
              const gained = rightsOf(decision.model, person, id).filter((right) => !before.includes(right));
              expect(gained.filter((right) => !own.get(id)?.includes(right))).toEqual([]);
            }
          }
          model = decision.model;
        }
      }),
      { seed: seedOf("access/changes/custom-roles"), numRuns: 300 },
    );
    // The draws reach accepted changes, and actors whose custom role gives `admin`
    expect(accepted).toBeGreaterThan(50);
    expect(customAdmins).toBeGreaterThan(50);
  });

  it("changes no input model", () => {
    const frozen = deepFreeze(structuredClone(MODEL) as WorkspaceModel);
    fc.assert(
      fc.property(fc.constantFrom(...PEOPLE), changes, (actor, change) => {
        checkChange(frozen, asked(actor, change));
        expect(frozen).toEqual(MODEL);
      }),
      { seed: seedOf("access/changes/pure"), numRuns: 200 },
    );
  });
});
