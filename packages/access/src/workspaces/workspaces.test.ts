// Workspaces as a policy of the engine: the lists, the subjects, default deny, and the checks of a host.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Access, subjectOf, type AccessLists } from "../index.js";
import {
  ALL,
  canAccess,
  canFlow,
  canRead,
  canReadDoc,
  canWrite,
  canWriteDoc,
  flowTable,
  labelOf,
  linkView,
  memberships,
  mixedLabels,
  modelProblems,
  pickWorkspace,
  PRIVATE_ITEM,
  reach,
  readable,
  readersOf,
  ROLE_RIGHTS,
  selectionOf,
  WORKSPACE_POLICY,
  workspaceAccess,
  workspaceLists,
  workspaceScope,
  workspaceSubject,
  writable,
  writeChoices,
  type WorkspaceModel,
} from "./index.js";

/** A made-up model: two personal workspaces, two shared ones, a join, a workspace of tools for each selection and a vault. */
const MODEL: WorkspaceModel = {
  people: [
    { id: "ada", title: "Ada", identities: ["ada", "Ada@Example.test"], home: "ada" },
    { id: "ben", title: "Ben", identities: ["ben@example.test"] },
    { id: "cai", title: "Cai", identities: ["cai"] },
  ],
  workspaces: [
    { id: "ada", title: "Ada personal", members: [{ person: "ada", role: "owner" }], budget: { share: 10 } },
    { id: "ben", title: "Ben personal", members: [{ person: "ben", role: "owner" }], budget: { share: 10 } },
    { id: "lab", title: "Lab", members: [{ person: "ada", role: "owner" }, { person: "ben", role: "member" }, { person: "cai", role: "reader" }], budget: { share: 50 } },
    { id: "shop", title: "Shop", members: [{ person: "ben", role: "owner" }, { person: "ada", role: "member" }], budget: { share: 30 } },
    { id: "shop-lab", title: "Shop to Lab", members: [{ person: "ada", role: "owner" }, { person: "cai", role: "reader" }], budget: { share: 0 } },
    { id: "tools", title: "Tools", members: [{ person: "ada", role: "owner" }, { person: "ben", role: "reader" }], everywhere: true, budget: { share: 0 } },
    { id: "vault", title: "Vault", members: [{ person: "ada", role: "owner" }], budget: { share: 0 } },
  ],
  grants: [
    { from: "shop-lab", to: "shop", access: ["read"], why: "the feed reads the orders" },
    { from: "shop-lab", to: "lab", access: ["write"] },
  ],
  labels: {
    rules: [
      { when: { type: "folder", folder: ["notes-*", "journal"] }, workspace: "ada", why: "a personal folder" },
      { when: { type: "doc", folder: "mailbox", person: "ben" }, workspace: "shop", why: "the orders of Ben" },
      { when: { type: ["folder", "role"], role: "*" }, workspace: "lab", why: "the work of the lab" },
    ],
    fallback: "vault",
  },
};

const sorted = (values: Iterable<string>) => [...values].sort();
const lists = workspaceLists(MODEL);

describe("the access lists of the workspaces", () => {
  it("passes the model check", () => {
    expect(modelProblems(MODEL)).toEqual([]);
  });

  it("gives each workspace a list: itself, its members and the grants into it", () => {
    expect(lists.get(workspaceScope("lab"))).toEqual({
      access: [
        { principal: "workspace:lab", rights: ["read", "write"] },
        { principal: "user:ada", rights: ["admin"] },
        { principal: "user:ben", rights: ["read", "write"] },
        { principal: "user:cai", rights: ["read"] },
        { principal: "workspace:shop-lab", rights: ["write"] },
      ],
    });
    expect([...lists.keys()]).toEqual(MODEL.workspaces.map((workspace) => `workspace:${workspace.id}`));
    expect(workspaceLists(MODEL)).toBe(lists);
  });

  it("keeps the first membership of a pair and the first grant of a pair, and drops a grant of an unknown workspace", () => {
    const twice: WorkspaceModel = {
      ...MODEL,
      workspaces: MODEL.workspaces.map((workspace) => (workspace.id === "shop" ? { ...workspace, members: [...workspace.members, { person: "ada", role: "owner" as const }] } : workspace)),
      grants: [...MODEL.grants, { from: "shop-lab", to: "shop", access: ["write"] }, { from: "gone", to: "shop", access: ["read"] }],
    };
    expect(workspaceLists(twice).get("workspace:shop")?.access).toEqual([
      { principal: "workspace:shop", rights: ["read", "write"] },
      { principal: "user:ben", rights: ["admin"] },
      { principal: "user:ada", rights: ["read", "write"] },
      { principal: "workspace:shop-lab", rights: ["read"] },
    ]);
  });
});

describe("the subjects and the policy", () => {
  it("has no superuser: an agent with no user reads no private workspace", () => {
    const session = { agent: true };
    for (const id of ["vault", "ada", "lab"]) expect(sorted(workspaceAccess.rightsOn(workspaceScope(id), session, lists))).toEqual([]);
    // The default policy of the engine gives each right to the same subject. The workspace policy must not.
    expect(sorted(new Access().rightsOn(workspaceScope("vault"), session, lists))).toEqual(["admin", "read", "share", "write"]);
    expect(WORKSPACE_POLICY.superuser?.(session)).toBe(false);
  });

  it("gives an agent that acts for a person the rights of the person only", () => {
    expect(sorted(workspaceAccess.rightsOn(workspaceScope("lab"), { user: "cai", agent: true }, lists))).toEqual(["read"]);
  });

  it("denies a missing scope, an unknown person and the anonymous subject (default deny)", () => {
    expect(sorted(workspaceAccess.rightsOn("workspace:none", { user: "ada" }, lists))).toEqual([]);
    expect(sorted(workspaceAccess.rightsOn("board:1", { user: "ada" }, lists))).toEqual([]);
    expect(sorted(workspaceAccess.rightsOn(workspaceScope("lab"), { user: "zed" }, lists))).toEqual([]);
    expect(sorted(workspaceAccess.rightsOn(workspaceScope("lab"), {}, lists))).toEqual([]);
    expect(readable(MODEL, "zed").size).toBe(0);
    expect(readable(MODEL, undefined).size).toBe(0);
  });

  it("matches a workspace principal only for an agent with no user that runs as that workspace", () => {
    const shop = workspaceScope("shop");
    expect(workspaceAccess.can("read", shop, workspaceSubject("shop-lab"), lists)).toBe(true);
    // A person cannot use a grant, also with the field of a workspace.
    expect(workspaceAccess.can("read", shop, { user: "cai", workspace: "shop-lab" } as never, lists)).toBe(false);
    expect(workspaceAccess.can("read", shop, { agent: true, user: "cai", workspace: "shop-lab" } as never, lists)).toBe(false);
    // An agent with no workspace matches no workspace principal.
    expect(workspaceAccess.can("read", shop, { agent: true }, lists)).toBe(false);
    // A claim of a request cannot give the field: `subjectOf` never sets it.
    const claimed = subjectOf({ id: "cai", via: "session", claims: { workspace: "shop-lab", agent: true } } as never);
    expect(claimed).not.toHaveProperty("workspace");
    expect(workspaceAccess.can("read", shop, claimed, lists)).toBe(false);
  });

  it("gives `share` no other right, so a later meaning of share cannot widen a read or a write", () => {
    const shareOnly: AccessLists = new Map([[workspaceScope("lab"), { access: [{ principal: "user:cai", rights: ["share"] }] }]]);
    expect(sorted(workspaceAccess.rightsOn(workspaceScope("lab"), { user: "cai" }, shareOnly))).toEqual(["share"]);
    expect(workspaceAccess.can("read", workspaceScope("lab"), { user: "cai" }, shareOnly)).toBe(false);
    expect(workspaceAccess.can("write", workspaceScope("lab"), { user: "cai" }, shareOnly)).toBe(false);
    // No role gives share without admin, and admin gives read and write too.
    expect(Object.values(ROLE_RIGHTS).filter((rights) => rights.includes("share"))).toEqual([]);
    expect(sorted(workspaceAccess.implied(ROLE_RIGHTS.owner))).toEqual(["admin", "read", "share", "write"]);
  });
});

describe("the reads and the writes of people", () => {
  it("reads each membership and writes as an owner or a member, in the order of the model", () => {
    expect([...readable(MODEL, "ada")]).toEqual(["ada", "lab", "shop", "shop-lab", "tools", "vault"]);
    expect([...writable(MODEL, "ben")]).toEqual(["ben", "lab", "shop"]);
    expect([...readable(MODEL, "cai")]).toEqual(["lab", "shop-lab"]);
    expect(writable(MODEL, "cai").size).toBe(0);
    expect([...memberships(MODEL, "cai")]).toEqual([
      ["lab", "reader"],
      ["shop-lab", "reader"],
    ]);
  });

  it("gives a person no right through a grant: a reader of the join does not read its sides", () => {
    expect(canRead(MODEL, "cai", ["shop-lab"])).toBe(true);
    expect(canRead(MODEL, "cai", ["shop"])).toBe(false);
    expect(canWrite(MODEL, "cai", "lab")).toBe(false);
  });

  it("reads a record of several workspaces only when the person reads each label", () => {
    const mixed = mixedLabels(["shop"], ["lab", "shop"]);
    expect(mixed).toEqual(["lab", "shop"]);
    expect(canRead(MODEL, "ben", mixed)).toBe(true);
    expect(canRead(MODEL, "cai", mixed)).toBe(false);
    expect(canRead(MODEL, "ada", [])).toBe(false);
    expect(sorted(readersOf(MODEL, mixed))).toEqual(["ada", "ben"]);
  });

  it("narrows by the selection, and keeps each workspace for each selection", () => {
    expect([...selectionOf(MODEL, "ben", "shop")]).toEqual(["shop", "tools"]);
    expect([...selectionOf(MODEL, "ben", ALL)]).toEqual(["ben", "lab", "shop", "tools"]);
    expect([...selectionOf(MODEL, "ben", "vault")]).toEqual(["ben", "lab", "shop", "tools"]);
    expect(canRead(MODEL, "ben", ["lab"], selectionOf(MODEL, "ben", "shop"))).toBe(false);
  });

  it("gives the choices of a new record, the preset and the problem of a pick", () => {
    expect(writeChoices(MODEL, "ada")).toEqual({ choices: ["ada", "lab", "shop", "shop-lab", "tools", "vault"], preset: "ada" });
    expect(writeChoices(MODEL, "ben", "shop")).toEqual({ choices: ["ben", "lab", "shop"], preset: "shop" });
    expect(writeChoices(MODEL, "ben")).toEqual({ choices: ["ben", "lab", "shop"], preset: null });
    expect(pickWorkspace(MODEL, "ben", "tools")).toEqual({ problem: 'You do not write the workspace "tools". Pick one of ben, lab, shop.' });
    expect(pickWorkspace(MODEL, "cai", "lab")).toEqual({ problem: 'You do not write the workspace "lab".' });
    expect(pickWorkspace(MODEL, "ben", "lab")).toEqual({ workspace: "lab" });
    expect(pickWorkspace(MODEL, "ada", undefined)).toEqual({ workspace: "ada" });
  });

  it("lets a document label narrow its folder, never widen it, for a read and for a write", () => {
    expect(canReadDoc(MODEL, "cai", "lab", "lab")).toBe(true);
    expect(canReadDoc(MODEL, "cai", "lab", "shop")).toBe(false);
    expect(canReadDoc(MODEL, "cai", "shop", "lab")).toBe(false);
    expect(canReadDoc(MODEL, "ben", "lab", "shop", new Set(["lab"]))).toBe(false);
    expect(canReadDoc(MODEL, "ben", "lab", "shop", new Set(["shop"]))).toBe(true);
    expect(canWriteDoc(MODEL, "ben", "lab", "shop")).toBe(true);
    expect(canWriteDoc(MODEL, "ben", "tools", "shop")).toBe(false);
    expect(canWriteDoc(MODEL, "ben", "shop", "tools")).toBe(false);
    expect(canWriteDoc(MODEL, "cai", "lab", "lab")).toBe(false);
  });

  it("shows a link to a record that the reader does not read as a private item", () => {
    const target = { title: "Order 7", href: "/a/shop/#7", labels: ["shop"] };
    expect(linkView(MODEL, "ben", target)).toEqual({ private: false, title: "Order 7", href: "/a/shop/#7" });
    expect(linkView(MODEL, "cai", target)).toEqual({ private: true, title: PRIVATE_ITEM, href: null });
  });
});

describe("the access between workspaces", () => {
  it("lets a workspace read and write itself, and another workspace only through a grant", () => {
    expect(canAccess(MODEL, "lab", "write", "lab")).toEqual({ ok: true, why: "A workspace writes itself." });
    expect(canAccess(MODEL, "shop-lab", "read", "shop")).toEqual({ ok: true, why: 'The grant of "shop-lab" in "shop" gives read: the feed reads the orders', grant: MODEL.grants[0] });
    expect(canAccess(MODEL, "shop-lab", "write", "shop")).toEqual({ ok: false, why: 'The grant of "shop-lab" in "shop" gives read, not write.', grant: MODEL.grants[0] });
    expect(canAccess(MODEL, "lab", "read", "shop")).toEqual({ ok: false, why: '"lab" has no grant in "shop".' });
    expect(canAccess(MODEL, "gone", "read", "shop")).toEqual({ ok: false, why: '"gone" is not a workspace.' });
    expect(canAccess(MODEL, "lab", "read", "gone")).toEqual({ ok: false, why: '"gone" is not a workspace.' });
  });

  it("gives no read through a grant of write only", () => {
    expect(canAccess(MODEL, "shop-lab", "write", "lab").ok).toBe(true);
    expect(canAccess(MODEL, "shop-lab", "read", "lab")).toEqual({ ok: false, why: 'The grant of "shop-lab" in "lab" gives write, not read.', grant: MODEL.grants[1] });
    expect(reach(MODEL, "shop-lab")).toEqual({ read: new Set(["shop-lab", "shop"]), write: new Set(["shop-lab", "lab"]) });
    expect([...reach(MODEL, "shop-lab").read]).toEqual(["shop-lab", "shop"]);
    expect(reach(MODEL, "gone")).toEqual({ read: new Set(), write: new Set() });
  });

  it("does not chain grants", () => {
    const chain: WorkspaceModel = { ...MODEL, grants: [...MODEL.grants, { from: "lab", to: "shop-lab", access: ["read"] }] };
    expect(canAccess(chain, "lab", "read", "shop-lab").ok).toBe(true);
    expect(canAccess(chain, "lab", "read", "shop").ok).toBe(false);
  });

  it("moves data only through a workspace that reads the source and writes the target", () => {
    expect(canFlow(MODEL, "shop-lab", "shop", "lab").ok).toBe(true);
    expect(canFlow(MODEL, "lab", "shop", "lab").ok).toBe(false);
    const row = flowTable(MODEL).find((one) => one.source === "shop" && one.target === "lab");
    expect(row?.paths.map((path) => path.via)).toEqual(["shop-lab"]);
    expect(row?.widens).toEqual(["cai"]);
  });
});

describe("the label of a record", () => {
  it("takes the explicit label, then the rules, then the parent, then the fallback", () => {
    expect(labelOf(MODEL, { type: "doc" }, { explicit: "shop" })).toMatchObject({ workspace: "shop", by: "explicit" });
    expect(labelOf(MODEL, { type: "doc" }, { explicit: "gone" })).toMatchObject({ workspace: "vault", by: "fallback" });
    expect(labelOf(MODEL, { type: "folder", folder: "Notes-2026" })).toMatchObject({ workspace: "ada", by: "rule", rule: 0 });
    expect(labelOf(MODEL, { type: "doc", folder: "mailbox", person: "ben" })).toMatchObject({ workspace: "shop", by: "rule", rule: 1 });
    const parent = labelOf(MODEL, { type: "folder", folder: "board", role: "lab-lead" });
    expect(parent).toMatchObject({ workspace: "lab", by: "rule", rule: 2 });
    expect(labelOf(MODEL, { type: "doc", folder: "board" }, { parent })).toMatchObject({ workspace: "lab", by: "parent" });
    expect(labelOf(MODEL, { type: "doc", folder: "a/b" })).toMatchObject({ workspace: "vault", by: "fallback" });
  });

  it("gives a missed record to the fallback, which only its owner reads", () => {
    const label = labelOf(MODEL, { type: "folder", folder: "unknown" });
    expect(label.workspace).toBe("vault");
    expect(sorted(readersOf(MODEL, [label.workspace]))).toEqual(["ada"]);
  });
});

describe("the pins of the policy", () => {
  it("has no parent and no implicit rights, so no scope inherits a right from another scope", () => {
    expect(WORKSPACE_POLICY.parent).toBeUndefined();
    expect(WORKSPACE_POLICY.implicit).toBeUndefined();
    const lists = workspaceLists(MODEL);
    // A scope under the scope of lab has no list, so it gives no right, also to the owner of lab.
    expect(sorted(workspaceAccess.rightsOn(`${workspaceScope("lab")}/notes`, { user: "ada" }, lists))).toEqual([]);
    expect(sorted(workspaceAccess.rightsOn(`${workspaceScope("lab")}/notes`, workspaceSubject("lab"), lists))).toEqual([]);
  });

  // The engine gives each right to "anyone", to "signed-in" and to the owner of a list. A list with one of them opens a workspace.
  const ids = fc.constantFrom("a", "b", "c", "d", "anyone", "signed-in", "");
  const roles = fc.constantFrom("owner", "member", "reader", "admin", "");
  const accessKinds = fc.subarray(["read", "write", "share", "admin", "anyone"]);
  const models = fc
    .record({
      workspaces: fc.array(fc.record({ id: ids, members: fc.array(fc.record({ person: ids, role: roles }), { maxLength: 4 }) }), { maxLength: 5 }),
      grants: fc.array(fc.record({ from: ids, to: ids, access: accessKinds }), { maxLength: 6 }),
    })
    .map(
      ({ workspaces, grants }) =>
        ({
          people: [],
          workspaces: workspaces.map((space) => ({ ...space, title: space.id, budget: { share: 0 } })),
          grants,
          labels: { rules: [], fallback: "a" },
        }) as unknown as WorkspaceModel,
    );

  it("gives lists of user and workspace principals only, with no owner, no condition and no right but read, write and admin", () => {
    fc.assert(
      fc.property(models, (model) => {
        for (const [scope, list] of workspaceLists(model)) {
          expect(scope.startsWith("workspace:")).toBe(true);
          expect(list.owner).toBeUndefined();
          for (const entry of list.access ?? []) {
            expect(entry.principal).toMatch(/^(?:user|workspace):/);
            expect(entry.when).toBeUndefined();
            for (const right of entry.rights ?? []) expect(["read", "write", "admin"]).toContain(right);
          }
        }
      }),
    );
  });

  it("gives no right to an anonymous subject, to an agent with no user and to a person who is not a member", () => {
    fc.assert(
      fc.property(models, ids, (model, person) => {
        const lists = workspaceLists(model);
        for (const scope of [...lists.keys(), workspaceScope("unknown")]) {
          expect(sorted(workspaceAccess.rightsOn(scope, {}, lists))).toEqual([]);
          expect(sorted(workspaceAccess.rightsOn(scope, { agent: true }, lists))).toEqual([]);
          const id = scope.slice("workspace:".length);
          const member = model.workspaces.some((space) => space.id === id && space.members.some((one) => one.person === person && Object.hasOwn(ROLE_RIGHTS, one.role) && ROLE_RIGHTS[one.role].length > 0));
          if (!member) expect(sorted(workspaceAccess.rightsOn(scope, { user: person }, lists))).toEqual([]);
        }
      }),
    );
  });
});
