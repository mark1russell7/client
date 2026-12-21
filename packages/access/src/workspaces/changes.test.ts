// The typed changes of members and grants: the guard, the step-up, the next model, the explanation, the view and the event.
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  applyChange,
  changeEvent,
  checkChange,
  explainRight,
  MEMBER_ROLES,
  memberships,
  modelProblems,
  peopleView,
  STEP_UP_MAX_AGE_MS,
  type ChangeRequest,
  type MemberRole,
  type PeopleChange,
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

  // The step-up does not check the role again. Thus this test fails when a role that is not `owner` gets `admin` or `share`.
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

  it("marks a change with no effect", () => {
    expect(checkChange(MODEL, asked("ada", { kind: "member.set", workspace: "lab", person: "cai", role: "reader" }))).toMatchObject({ ok: true, changed: false });
    expect(checkChange(MODEL, asked("ben", { kind: "grant.revoke", from: "ada", to: "shop" }))).toMatchObject({ ok: true, changed: false });
    expect(checkChange(MODEL, asked("ada", { kind: "member.remove", workspace: "lab", person: "dot" }))).toMatchObject({ ok: true, changed: false });
  });
});

describe("the explanation of a right", () => {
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

describe("the view of the people", () => {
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

/** The rank of a role. No role has the rank -1. */
const rank = (role: MemberRole | undefined): number => (role === undefined ? -1 : MEMBER_ROLES.length - 1 - MEMBER_ROLES.indexOf(role));

const PEOPLE = ["ada", "ben", "cai", "dot", "eve"] as const;
const SPACES = ["ada", "lab", "shop", "vault", "none"] as const;
const changes: fc.Arbitrary<PeopleChange> = fc.oneof(
  fc.record({ kind: fc.constant("member.set" as const), workspace: fc.constantFrom(...SPACES), person: fc.constantFrom(...PEOPLE), role: fc.constantFrom(...MEMBER_ROLES) }),
  fc.record({ kind: fc.constant("member.remove" as const), workspace: fc.constantFrom(...SPACES), person: fc.constantFrom(...PEOPLE) }),
  fc.record({ kind: fc.constant("grant.set" as const), from: fc.constantFrom(...SPACES), to: fc.constantFrom(...SPACES), access: fc.subarray(["read", "write"] as ("read" | "write")[], { minLength: 1 }) }),
  fc.record({ kind: fc.constant("grant.revoke" as const), from: fc.constantFrom(...SPACES), to: fc.constantFrom(...SPACES) }),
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
