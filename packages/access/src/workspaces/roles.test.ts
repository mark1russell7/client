// Roles as data: the built-in roles, the custom roles of a model, their checks, and the rights that they give through the engine.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  canRead,
  canWrite,
  DEFAULT_ROLES,
  MEMBER_ROLES,
  memberships,
  modelProblems,
  readable,
  ROLE_RIGHTS,
  roleProblems,
  roleRights,
  rolesOf,
  WORKSPACE_RIGHTS,
  workspaceAccess,
  workspaceLists,
  workspaceScope,
  writable,
  type Role,
  type Workspace,
  type WorkspaceModel,
} from "./index.js";

/** A made-up model: Ada owns each workspace, and Ben and Cai get roles of the model in the lab and the shop. */
const MODEL: WorkspaceModel = {
  people: [
    { id: "ada", title: "Ada", identities: ["ada"], home: "lab" },
    { id: "ben", title: "Ben", identities: ["ben"] },
    { id: "cai", title: "Cai", identities: ["cai"] },
  ],
  memberRoles: [
    { id: "dropbox", title: "Drop box", rights: ["write"] },
    { id: "editor", title: "Editor", rights: ["share"], includes: ["reader", "dropbox"] },
    { id: "shop-clerk", title: "Clerk of the shop", rights: ["read", "write"], workspaces: ["shop"] },
  ],
  workspaces: [
    { id: "lab", title: "Lab", members: [{ person: "ada", role: "owner" }, { person: "ben", role: "editor" }, { person: "cai", role: "dropbox" }], budget: { share: 60 } },
    { id: "shop", title: "Shop", members: [{ person: "ada", role: "owner" }, { person: "cai", role: "shop-clerk" }], budget: { share: 40 } },
    { id: "vault", title: "Vault", members: [{ person: "ada", role: "owner" }], budget: { share: 0 } },
  ],
  grants: [],
  labels: { rules: [], fallback: "vault" },
};

const withRoles = (...roles: unknown[]): WorkspaceModel => ({ ...MODEL, memberRoles: [...(MODEL.memberRoles ?? []), ...(roles as Role[])] });
const withWorkspace = (id: string, change: Partial<Workspace>): WorkspaceModel => ({ ...MODEL, workspaces: MODEL.workspaces.map((space) => (space.id === id ? { ...space, ...change } : space)) });
const rightsOf = (model: WorkspaceModel, person: string, id: string): string[] => [...workspaceAccess.rightsOn(workspaceScope(id), { user: person }, workspaceLists(model))].sort();

describe("the built-in roles", () => {
  it("are data, with the rights of before, in each model", () => {
    expect(DEFAULT_ROLES.map((role) => [role.id, role.rights])).toEqual([
      ["owner", ["admin"]],
      ["member", ["read", "write"]],
      ["reader", ["read"]],
    ]);
    expect(DEFAULT_ROLES.map((role) => role.id)).toEqual([...MEMBER_ROLES]);
    const { memberRoles: _roles, ...bare } = MODEL;
    expect([...rolesOf(bare).keys()]).toEqual([...MEMBER_ROLES]);
    expect([...rolesOf(MODEL).keys()]).toEqual([...MEMBER_ROLES, "dropbox", "editor", "shop-clerk"]);
    expect(rolesOf(MODEL)).toBe(rolesOf(MODEL));
  });

  it("keep their rights when a model tries to change one, and the check refuses that model", () => {
    const changed = withRoles({ id: "reader", title: "Reader", rights: ["admin"] });
    expect(roleRights(changed, "reader", "lab")).toEqual(["read"]);
    expect(modelProblems(changed)).toEqual(['role "reader": the role is built in, and a model cannot change it. Give your role another id.']);
  });
});

describe("the rights of a custom role", () => {
  it("passes the model check and reaches the engine, with the rights of each included role", () => {
    expect(modelProblems(MODEL)).toEqual([]);
    expect(rightsOf(MODEL, "ben", "lab")).toEqual(["read", "share", "write"]);
    expect(rightsOf(MODEL, "cai", "lab")).toEqual(["write"]);
    expect([...readable(MODEL, "cai")]).toEqual(["shop"]);
    expect([...writable(MODEL, "cai")]).toEqual(["lab", "shop"]);
    expect(canRead(MODEL, "ben", ["lab"])).toBe(true);
    expect(canWrite(MODEL, "ben", "shop")).toBe(false);
    expect(memberships(MODEL, "cai").get("shop")).toBe("shop-clerk");
  });

  it("gives no right in a workspace where the role does not apply, and the check refuses the member", () => {
    const wrong = withWorkspace("lab", { members: [{ person: "ada", role: "owner" }, { person: "cai", role: "shop-clerk" }] });
    expect(rightsOf(wrong, "cai", "lab")).toEqual([]);
    expect(modelProblems(wrong)).toEqual(['workspace "lab": the role "shop-clerk" of "cai" does not apply in this workspace. Give another role, or apply the role here.']);
  });

  it("takes the rights of an included role only where that role applies", () => {
    const wide = withRoles({ id: "wide", title: "Wide", rights: [], includes: ["shop-clerk"] });
    expect(roleRights(wide, "wide", "shop")).toEqual(["read", "write"]);
    expect(roleRights(wide, "wide", "lab")).toEqual([]);
  });

  it("lets a person have a home where a custom role writes, and refuses a home where it only reads", () => {
    const home = (id: string): WorkspaceModel => ({ ...MODEL, people: MODEL.people.map((person) => (person.id === "cai" ? { ...person, home: id } : person)) });
    expect(modelProblems(home("lab"))).toEqual([]);
    const reads: WorkspaceModel = { ...home("lab"), memberRoles: [...(MODEL.memberRoles ?? []), { id: "looker", title: "Looker", rights: ["read"] }], workspaces: withWorkspace("lab", { members: [{ person: "ada", role: "owner" }, { person: "cai", role: "looker" }] }).workspaces };
    expect(modelProblems(reads)).toEqual(['person "cai": the person does not write the home "lab". Make the person an owner or a member, or change the home.']);
    const admin: WorkspaceModel = { ...reads, memberRoles: [...(MODEL.memberRoles ?? []), { id: "looker", title: "Looker", rights: ["admin"] }] };
    expect(modelProblems(admin)).toEqual([]);
  });

  it("does not make an owner: a workspace whose only admin has a custom role still has no owner", () => {
    const chief = { ...withRoles({ id: "chief", title: "Chief", rights: ["admin"] }), workspaces: withWorkspace("shop", { members: [{ person: "ada", role: "chief" }] }).workspaces };
    expect(modelProblems(chief)).toEqual(['workspace "shop": give the workspace at least one owner.']);
  });
});

describe("the checks of the roles", () => {
  const role = (change: Record<string, unknown>): Record<string, unknown> => ({ id: "extra", title: "Extra", rights: ["read"], ...change });
  const cases: readonly (readonly [name: string, model: WorkspaceModel, expected: readonly string[]])[] = [
    ["a bad id", withRoles(role({ id: "Extra Role" })), ['role "Extra Role": the id must be small letters, digits and "-", 1 to 40 characters.']],
    ["an id two times", withRoles(role({ id: "editor" })), ['role "editor": the id is used two times. Give each role one record.']],
    ["an empty title", withRoles(role({ title: " " })), ['role "extra": give the role a title.']],
    ["no right and no included role", withRoles(role({ rights: [] })), ['role "extra": give at least one right (read, write, share, admin), or include a role.']],
    ["an unknown right", withRoles(role({ rights: ["read", "delete"] })), ['role "extra": the right "delete" is not read, write, share, admin.']],
    ["a right of the prototype", withRoles(role({ rights: ["constructor"] })), ['role "extra": the right "constructor" is not read, write, share, admin.']],
    ["a right two times", withRoles(role({ rights: ["read", "read"] })), ['role "extra": the right "read" is there two times.']],
    ["an included role two times", withRoles(role({ includes: ["reader", "reader"] })), ['role "extra": it includes "reader" two times.']],
    ["an unknown included role", withRoles(role({ includes: ["ghost"] })), ['role "extra": the included role "ghost" is not a role. Add the role, or remove the inclusion.']],
    ["no workspace", withRoles(role({ workspaces: [] })), ['role "extra": it applies in no workspace. Name a workspace, or remove "workspaces" to apply it in each one.']],
    ["an unknown workspace", withRoles(role({ workspaces: ["lab", "gone"] })), ['role "extra": "gone" is not a workspace.']],
    ["a workspace two times", withRoles(role({ workspaces: ["lab", "lab"] })), ['role "extra": the workspace "lab" is there two times.']],
    ["an included role that applies in fewer workspaces", withRoles(role({ includes: ["shop-clerk"] })), ['role "extra": the included role "shop-clerk" does not apply in lab, vault. Apply "shop-clerk" there, or name fewer workspaces in "extra".']],
    ["a role that includes itself", withRoles(role({ includes: ["extra"] })), ["The roles extra include each other in a loop. Remove one inclusion."]],
    ["a loop of two roles, once", withRoles(role({ includes: ["other"] }), role({ id: "other", includes: ["extra"] }), role({ id: "outside", includes: ["extra"] })), ["The roles extra, other include each other in a loop. Remove one inclusion."]],
    ["a member with a role that nobody defines", withWorkspace("shop", { members: [{ person: "ada", role: "owner" }, { person: "cai", role: "ghost" }] }), ['workspace "shop": the role "ghost" of "cai" is not owner, member, reader, dropbox, editor, shop-clerk.']],
  ];

  it.each(cases)("finds %s, and only that", (_name, model, expected) => {
    expect(modelProblems(model)).toEqual(expected);
  });
});

describe("the properties of the roles", () => {
  /** A fixed seed: each run draws the same models, so a red run is the same on each machine. */
  const seed = 1218;
  const ids = ["owner", "member", "reader", "a", "b", "c", "d", "ghost"];
  const places = ["lab", "shop", "vault"];
  const rights = ["read", "write", "share", "admin", "delete", "__proto__"];
  const anyRole: fc.Arbitrary<Role> = fc.record(
    { id: fc.constantFrom("a", "b", "c", "d", "reader"), title: fc.constant("Role"), rights: fc.subarray(rights), includes: fc.subarray(ids), workspaces: fc.subarray(places) },
    { requiredKeys: ["id", "title", "rights"] },
  );
  const anyRoles = fc.array(anyRole, { maxLength: 5 });
  const withMember = (roles: readonly Role[] | undefined, role: string): WorkspaceModel => ({
    ...MODEL,
    ...(roles === undefined ? { memberRoles: undefined } : { memberRoles: roles }),
    workspaces: MODEL.workspaces.map((space) => ({ ...space, members: space.id === "vault" ? space.members : [{ person: "ada", role: "owner" }, { person: "ben", role }] })),
  });

  /** The rights of a role, computed another way: a set that grows until no inclusion adds a role. */
  function reference(roles: readonly Role[], id: string, place: string): string[] {
    const first = new Map<string, Role>();
    for (const role of [...roles].reverse()) first.set(role.id, role);
    for (const name of MEMBER_ROLES) first.set(name, { id: name, title: name, rights: ROLE_RIGHTS[name] });
    const live = new Map([...first].filter(([, role]) => role.workspaces === undefined || role.workspaces.includes(place)));
    let reached = new Set([id].filter((name) => live.has(name)));
    for (let size = -1; size !== reached.size; ) {
      size = reached.size;
      reached = new Set([...reached, ...[...reached].flatMap((name) => live.get(name)?.includes ?? []).filter((name) => live.has(name))]);
    }
    const named = new Set([...reached].flatMap((name) => live.get(name)?.rights ?? []));
    if (named.has("admin")) return ["admin", "read", "share", "write"];
    return ["read", "share", "write"].filter((right) => named.has(right));
  }

  it("gives a member exactly the rights that the role and its inclusions name, also in a broken model with loops", () => {
    fc.assert(
      fc.property(anyRoles, fc.constantFrom(...ids), (roles, id) => {
        const model = withMember(roles, id);
        for (const place of ["lab", "shop"]) expect(rightsOf(model, "ben", place)).toEqual(reference(roles, id, place));
      }),
      { seed, numRuns: 500 },
    );
  });

  it("changes no right of a member with a built-in role, whatever the custom roles are", () => {
    fc.assert(
      fc.property(anyRoles, fc.constantFrom(...MEMBER_ROLES), (roles, id) => {
        expect([...workspaceLists(withMember(roles, id))]).toEqual([...workspaceLists(withMember(undefined, id))]);
      }),
      { seed },
    );
  });

  it("refuses each model in which a role names an unknown right, and each model with a workspace that has no owner", () => {
    fc.assert(
      fc.property(anyRoles, fc.constantFrom(...ids.filter((id) => id !== "owner")), (roles, id) => {
        const unknown = roles.some((role) => role.rights.some((right) => !WORKSPACE_RIGHTS.all.includes(right)));
        expect(roleProblems(withMember(roles, "reader")).some((line) => line.includes(": the right ") && line.includes(" is not "))).toBe(unknown);
        const model = withMember(roles, id);
        const orphan = { ...model, workspaces: model.workspaces.map((space) => (space.id === "shop" ? { ...space, members: [{ person: "ben", role: id }] } : space)) };
        expect(modelProblems(orphan)).toContain('workspace "shop": give the workspace at least one owner.');
      }),
      { seed },
    );
  });

  it("finds a loop exactly when a role reaches itself through the inclusions", () => {
    const unique = fc.uniqueArray(anyRole, { selector: (role) => role.id, maxLength: 5 });
    fc.assert(
      fc.property(unique, (roles) => {
        const next = new Map(roles.filter((role) => role.id !== "reader").map((role) => [role.id, role.includes ?? []]));
        const reaches = (from: string): boolean => {
          let found = new Set(next.get(from) ?? []);
          for (let size = -1; size !== found.size; ) {
            size = found.size;
            found = new Set([...found, ...[...found].flatMap((id) => next.get(id) ?? [])]);
          }
          return found.has(from);
        };
        expect(roleProblems(withMember(roles, "reader")).some((line) => line.includes("in a loop"))).toBe([...next.keys()].some(reaches));
      }),
      { seed, numRuns: 500 },
    );
  });

  it("gives a role of an accepted model the same rights in each workspace where the role applies", () => {
    const valid = anyRoles.filter((roles) => roleProblems(withMember(roles, "reader")).length === 0);
    fc.assert(
      fc.property(valid, (roles) => {
        const model = withMember(roles, "reader");
        for (const role of roles) {
          const sets = places.filter((place) => role.workspaces === undefined || role.workspaces.includes(place)).map((place) => roleRights(model, role.id, place).join(" "));
          expect(new Set(sets).size).toBe(1);
        }
      }),
      { seed },
    );
  });
});

describe("the work of the role check", () => {
  it("finds the repeated values of a long list in one walk", () => {
    // With a search of the full list for each value, this test does not end in its time
    const places = Array.from({ length: 200_000 }, (_, at) => `place-${at}`);
    const model: WorkspaceModel = {
      people: [{ id: "ada", title: "Ada", identities: [] }],
      memberRoles: [{ id: "clerk", title: "Clerk", rights: ["read"], workspaces: [...places, "place-7", "place-7"] }],
      workspaces: [{ id: "lab", title: "Lab", members: [{ person: "ada", role: "owner" }], budget: { share: 100 } }],
      grants: [],
      labels: { rules: [], fallback: "lab" },
    };
    expect(roleProblems(model).filter((line) => line.includes("two times"))).toEqual(['role "clerk": the workspace "place-7" is there two times.']);
  });
});
