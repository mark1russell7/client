// Workspaces as a policy of the engine: the lists, the subjects, default deny, and the checks of a host.
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Access, subjectOf, type AccessLists } from "../index.js";
import {
  ALL,
  canAccess,
  canFlow,
  canIn,
  canRead,
  canReadDoc,
  canWrite,
  canWriteDoc,
  countLabels,
  flowPaths,
  flowTable,
  isSoundModel,
  labelOf,
  linkView,
  memberships,
  mixedLabels,
  modelProblems,
  newReaders,
  ownersOf,
  personOf,
  personSubject,
  pickWorkspace,
  PRIVATE_ITEM,
  reach,
  readable,
  readersOf,
  ROLE_RIGHTS,
  selectionOf,
  soundModel,
  WORKSPACE_POLICY,
  workspaceAccess,
  workspaceLists,
  workspaceScope,
  workspaceSubject,
  writable,
  writeChoices,
  type BuiltInRole,
  type Workspace,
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

describe("the model check", () => {
  // Each case changes one part of the good model. A bad shape that the types refuse is cast, because the data of a caller is not checked by types.
  const withPeople = (...people: readonly unknown[]): WorkspaceModel => ({ ...MODEL, people: [...MODEL.people, ...people] as WorkspaceModel["people"] });
  const withHome = (id: string, home: string): WorkspaceModel => ({ ...MODEL, people: MODEL.people.map((person) => (person.id === id ? { ...person, home } : person)) });
  const withWorkspace = (id: string, change: Record<string, unknown>): WorkspaceModel => ({
    ...MODEL,
    workspaces: MODEL.workspaces.map((workspace) => (workspace.id === id ? ({ ...workspace, ...change } as Workspace) : workspace)),
  });
  const withGrant = (grant: unknown): WorkspaceModel => ({ ...MODEL, grants: [...MODEL.grants, grant] as WorkspaceModel["grants"] });
  const withRule = (rule: unknown): WorkspaceModel => ({ ...MODEL, labels: { ...MODEL.labels, rules: [...MODEL.labels.rules, rule] as WorkspaceModel["labels"]["rules"] } });
  const ada = { person: "ada", role: "owner" };

  const cases: readonly (readonly [string, WorkspaceModel, readonly string[]])[] = [
    ["a bad person id", withPeople({ id: "Dee X", title: "Dee", identities: ["dee"] }), ['person "Dee X": the id must be small letters']],
    ["a person id two times", withPeople({ id: "cai", title: "Cai 2", identities: ["cai-2"] }), ['person "cai": the id is used two times']],
    ["a person with no title", withPeople({ id: "dee", title: " ", identities: ["dee"] }), ['person "dee": give the person a title.']],
    ["an empty identity", withPeople({ id: "dee", title: "Dee", identities: [" "] }), ['person "dee": an identity is empty.']],
    ["an identity of two people", withPeople({ id: "dee", title: "Dee", identities: ["DEE", "dee", "ben@example.test"] }), ['identity "ben@example.test": it is of "ben" and of "dee".']],
    ["a bad workspace id", withWorkspace("tools", { id: "Tools!" }), ['workspace "Tools!": the id must be small letters']],
    ["a workspace id two times", withWorkspace("tools", { id: "lab" }), ['workspace "lab": the id is used two times']],
    ["a workspace with no title", withWorkspace("tools", { title: "" }), ['workspace "tools": give the workspace a title.']],
    ["a member who is not a person", withWorkspace("tools", { members: [ada, { person: "zed", role: "reader" }] }), ['workspace "tools": the member "zed" is not a person of the model.']],
    ["a member two times", withWorkspace("tools", { members: [ada, { person: "ben", role: "reader" }, { person: "ben", role: "member" }] }), ['workspace "tools": the member "ben" is there two times.']],
    ["a role that is not a role", withWorkspace("tools", { members: [ada, { person: "ben", role: "admin" }] }), ['workspace "tools": the role "admin" of "ben" is not owner, member, reader.']],
    ["a workspace with no owner", withWorkspace("tools", { members: [{ person: "ada", role: "reader" }] }), ['workspace "tools": give the workspace at least one owner.']],
    ["a priority who is not a member", withWorkspace("tools", { priority: "cai" }), ['workspace "tools": the priority "cai" is not a member.']],
    ["a share over 100", withWorkspace("tools", { budget: { share: 101 } }), ['workspace "tools": the share must be a number from 0 to 100.']],
    ["a share plus a flex over 100", withWorkspace("lab", { budget: { share: 50, flex: 60 } }), ['workspace "lab": the flex must be 0 or more, and the share plus the flex 100 or less.']],
    ["shares that do not add up to 100", withWorkspace("tools", { budget: { share: 5 } }), ["The shares add up to 105, not 100."]],
    ["a grant from an unknown workspace", withGrant({ from: "gone", to: "shop", access: ["read"] }), ['grant "gone" to "shop": "gone" is not a workspace.']],
    ["a grant to an unknown workspace", withGrant({ from: "lab", to: "gone", access: ["read"] }), ['grant "lab" to "gone": "gone" is not a workspace.']],
    ["a grant of a workspace to itself", withGrant({ from: "lab", to: "lab", access: ["read"] }), ['grant "lab" to "lab": a workspace always reads and writes itself.']],
    ["a pair two times", withGrant({ from: "shop-lab", to: "shop", access: ["write"] }), ['grant "shop-lab" to "shop": the pair is there two times.']],
    ["a grant with no access", withGrant({ from: "lab", to: "shop", access: [] }), ['grant "lab" to "shop": give at least one access (read, write)']],
    ["an access that is not an access", withGrant({ from: "lab", to: "shop", access: ["admin"] }), ['grant "lab" to "shop": the access "admin" is not read or write.']],
    ["an access two times", withGrant({ from: "lab", to: "shop", access: ["read", "read"] }), ['grant "lab" to "shop": an access is there two times.']],
    ["a home that is not a workspace", withHome("ben", "gone"), ['person "ben": the home "gone" is not a workspace.']],
    ["a home that the person only reads", withHome("cai", "lab"), ['person "cai": the person does not write the home "lab".']],
    ["a fallback that is not a workspace", { ...MODEL, labels: { ...MODEL.labels, fallback: "gone" } }, ['The fallback "gone" of the label rules is not a workspace.']],
    ["a fallback with two members", withWorkspace("vault", { members: [ada, { person: "ben", role: "reader" }] }), ['The fallback "vault" of the label rules has 2 members.']],
    ["a fallback with one reader", withWorkspace("vault", { members: [{ person: "ada", role: "reader" }] }), ['workspace "vault": give the workspace at least one owner.', 'The fallback "vault" of the label rules has 1 reader.']],
    [
      "a fallback with one member and no role",
      withWorkspace("vault", { members: [{ person: "ada" }] }),
      ["workspaces[6].members[0].role: give a text."],
    ],
    ["a grant to the fallback", withGrant({ from: "lab", to: "vault", access: ["read"] }), ['grant "lab" to "vault": no grant can reach the fallback']],
    ["a rule of an unknown workspace", withRule({ when: { type: "doc" }, workspace: "gone", why: "x" }), ['label rule 4: "gone" is not a workspace.']],
    ["a rule with no attribute", withRule({ when: {}, workspace: "lab", why: "x" }), ['label rule 4: give at least one attribute in "when".']],
    [
      "a rule with empty patterns",
      withRule({ when: { folder: "", role: [] }, workspace: "lab", why: "x" }),
      ['label rule 4: the attribute "folder" needs a pattern with text.', 'label rule 4: the attribute "role" needs a pattern with text.'],
    ],
    ["a workspace with the id of each workspace", withWorkspace("tools", { id: "all" }), ['workspace "all":']],
    ["a rule with a pattern of many stars and a group", withRule({ when: { folder: "*a*b*c*{d,e}" }, workspace: "lab", why: "x" }), ['label rule 4: the attribute "folder"']],
    ["a person who is not a record", withPeople(null), ["people[3]: give a record."]],
    ["a workspace with no members", withWorkspace("tools", { members: undefined }), ["workspaces[5].members: give a list."]],
    ["a mark that is not a boolean", withWorkspace("tools", { everywhere: "yes" }), ["workspaces[5].everywhere: give true or false."]],
    ["a model with no labels", { ...MODEL, labels: undefined } as unknown as WorkspaceModel, ["labels: give a record."]],
    ["a value that is not a model", null as unknown as WorkspaceModel, ["model: give a record."]],
    ["a record grant of an unknown home", { ...MODEL, recordGrants: [{ record: { kind: "table", id: "t" }, home: "gone", grantee: "shop", access: ["read"], by: "ada", at: "2026-12-20T10:00:00Z" }] } as WorkspaceModel, ['"gone" is not a workspace.']],
    ["a record grant of the fallback", { ...MODEL, recordGrants: [{ record: { kind: "table", id: "t" }, home: "vault", grantee: "shop", access: ["read"], by: "ada", at: "2026-12-20T10:00:00Z" }] } as WorkspaceModel, ["no grant can open a record of the fallback"]],
    ["shares of 100.01", withWorkspace("tools", { budget: { share: 0.01 } }), ["The shares add up to 100.01, not 100."]],
    ["a rule with no reason", withRule({ when: { type: "doc" }, workspace: "lab", why: " " }), ['label rule 4: tell why in "why".']],
  ];

  it.each(cases)("finds %s, and only that", (_name, model, expected) => {
    const problems = modelProblems(model);
    expect(problems).toHaveLength(expected.length);
    expected.forEach((part, index) => expect(problems[index]).toContain(part));
  });

  it("accepts a priority who is a member, a flex inside 100, a home that the person writes and an identity two times for one person", () => {
    const good: WorkspaceModel = {
      ...MODEL,
      people: MODEL.people.map((person) => (person.id === "ben" ? { ...person, identities: ["ben@example.test", "BEN@example.test"], home: "lab" } : person)),
      workspaces: MODEL.workspaces.map((workspace) => (workspace.id === "lab" ? { ...workspace, priority: "ben", budget: { share: 50, flex: 10 } } : workspace)),
    };
    expect(modelProblems(good)).toEqual([]);
  });

  it("accepts shares that add up to 100 with a rounding of the numbers", () => {
    const shares = new Map([["ada", 33.3], ["ben", 33.3], ["lab", 33.4], ["shop", 0]]);
    expect(modelProblems({ ...MODEL, workspaces: MODEL.workspaces.map((workspace) => ({ ...workspace, budget: { share: shares.get(workspace.id) ?? 0 } })) })).toEqual([]);
  });

  it("gives problem lines and throws no error for a random value in the place of a part of the model", () => {
    const parts = ["people", "memberRoles", "workspaces", "grants", "labels", "recordGrants"] as const;
    fc.assert(
      fc.property(fc.constantFrom(...parts), fc.anything(), (part, value) => {
        expect(Array.isArray(modelProblems({ ...MODEL, [part]: value } as WorkspaceModel))).toBe(true);
      }),
      { seed: seedOf("access/workspaces/any-form"), numRuns: 500 },
    );
  });

  it("checks a sound model one time and freezes it, and gives the problems of another model", () => {
    const model = structuredClone(MODEL) as WorkspaceModel;
    expect(isSoundModel(model)).toBe(false);
    const result = soundModel(model);
    expect(result).toEqual({ ok: true, model });
    expect(isSoundModel(model)).toBe(true);
    expect(soundModel(model)).toMatchObject({ ok: true });
    // A change in place cannot keep an old right, because it throws
    expect(() => (model.workspaces[2]?.members as unknown[]).pop()).toThrow(TypeError);
    expect(soundModel(withHome("ben", "gone"))).toEqual({ ok: false, problems: [expect.stringContaining('the home "gone"')] });
  });

  it("freezes each part of a sound model that is frozen only at its top", () => {
    const model = Object.freeze(structuredClone(MODEL)) as WorkspaceModel;
    expect(soundModel(model).ok).toBe(true);
    expect(() => (model.workspaces[2]?.members as unknown[]).pop()).toThrow(TypeError);
  });

  it("finds no person for an identity with no text, also when a person has an empty identity", () => {
    const model = withPeople({ id: "dee", title: "Dee", identities: [""] });
    expect(personOf(model, "")).toBeUndefined();
    expect(personOf(model, " ")).toBeUndefined();
  });

  it("does not take the Kelvin sign for the letter k in an identity", () => {
    const model = withPeople({ id: "kim", title: "Kim", identities: ["kim@example.test"] });
    expect(personOf(model, "KIM@example.test")?.id).toBe("kim");
    expect(personOf(model, "\u212Aim@example.test")).toBeUndefined();
  });

  it("gives the owners of a workspace in the order of the model", () => {
    expect(ownersOf(MODEL, "lab")).toEqual(["ada"]);
    expect(ownersOf(MODEL, "gone")).toEqual([]);
  });

  it("finds the person of an identity with no regard to case and spaces, and no person for an empty identity", () => {
    expect(personOf(MODEL, " ADA@example.TEST ")?.id).toBe("ada");
    expect(personOf(MODEL, "zed")).toBeUndefined();
    expect(personOf(MODEL, "  ")).toBeUndefined();
  });

  it("counts the labels by workspace and by source", () => {
    const rule = labelOf(MODEL, { type: "folder", folder: "journal" });
    const labels = [labelOf(MODEL, { type: "doc" }, { explicit: "shop" }), rule, labelOf(MODEL, { type: "doc" }, { parent: rule }), labelOf(MODEL, { type: "doc", folder: "a" }), labelOf(MODEL, { type: "doc" }, { explicit: "gone" })];
    expect(countLabels(labels)).toEqual({ byWorkspace: { shop: 1, ada: 2, vault: 2 }, bySource: { explicit: 1, rule: 1, parent: 1, fallback: 2 } });
    expect(countLabels([])).toEqual({ byWorkspace: {}, bySource: { explicit: 0, rule: 0, parent: 0, fallback: 0 } });
  });

  it("counts a workspace whose id is a name of each object", () => {
    const label = { workspace: "constructor", by: "explicit", why: "x" } as const;
    expect(countLabels([label, label]).byWorkspace["constructor"]).toBe(2);
  });

  it("gives the fallback for an explicit label of each type", () => {
    for (const explicit of [Symbol("x"), { toString: null }, Object.create(null) as unknown, [1n], 7, false]) {
      const label = labelOf(MODEL, { type: "doc" }, { explicit: explicit as string });
      expect(label).toMatchObject({ workspace: "vault", by: "fallback" });
    }
    expect(labelOf(MODEL, {}, { explicit: 7 as unknown as string }).why).toContain('"7"');
    expect(labelOf(MODEL, {}, { explicit: {} as unknown as string }).why).toContain("a value that is not a text");
  });

  it("gives the memberships of a person once for each model, with the first membership of a pair, and none for no person", () => {
    const doubled: WorkspaceModel = withWorkspace("shop", { members: [{ person: "ben", role: "owner" }, { person: "ada", role: "member" }, ada] });
    expect(memberships(doubled, "ada").get("shop")).toBe("member");
    expect(memberships(doubled, "ada")).toBe(memberships(doubled, "ada"));
    expect(memberships(MODEL, undefined).size).toBe(0);
    expect(memberships(MODEL, "zed").size).toBe(0);
  });
});

describe("the work of the checks", () => {
  /** A model with one workspace of `count` members, and a grant list with no entry. */
  const sized = (count: number): WorkspaceModel => {
    const people = Array.from({ length: count }, (_, at) => `p${at}`);
    return {
      people: people.map((id) => ({ id, title: id, identities: [id] })),
      workspaces: [{ id: "big", title: "Big", members: people.map((person, at) => ({ person, role: at === 0 ? "owner" : "reader" })), budget: { share: 100 } }],
      grants: [],
      labels: { rules: [], fallback: "big" },
    };
  };
  /** This function counts the entries of the access list that the questions of one person read, after the first question. */
  const readsOf = (count: number): number => {
    const model = sized(count);
    let reads = 0;
    for (const entry of workspaceLists(model).get(workspaceScope("big"))?.access ?? []) {
      const { principal } = entry;
      Object.defineProperty(entry, "principal", { get: () => ((reads += 1), principal) });
    }
    expect(canIn(model, "admin", "big", personSubject("p0"))).toBe(true);
    reads = 0;
    for (const person of ["p0", `p${count - 1}`, "nobody"]) canIn(model, "read", "big", personSubject(person));
    return reads;
  };

  it("reads no more entries for a person of a workspace with 1000 members than with 10 members", () => {
    expect(readsOf(1000)).toBeLessThanOrEqual(readsOf(10));
  });

  it("takes the first of two grants of one workspace, as the engine does", () => {
    const grant = MODEL.grants[0]!;
    const model = { ...MODEL, grants: [{ ...grant, access: ["read"] as const }, { ...grant, access: ["write"] as const }] };
    for (const right of ["read", "write"]) expect(canIn(model, right, grant.to, { workspace: grant.from } as never)).toBe(workspaceAccess.can(right, workspaceScope(grant.to), { workspace: grant.from } as never, workspaceLists(model)));
    expect(canIn(model, "read", "gone", personSubject("ada"))).toBe(false);
  });

  it("gives the same answer as the engine for each person, right and workspace", () => {
    for (const person of [...MODEL.people.map((one) => one.id), "zed"]) {
      for (const workspace of MODEL.workspaces) {
        for (const right of ["read", "write", "share", "admin"]) expect(canIn(MODEL, right, workspace.id, personSubject(person))).toBe(workspaceAccess.can(right, workspaceScope(workspace.id), personSubject(person), lists));
      }
    }
  });

  it("reads the members of a workspace for the flow table no more often in a model with more workspaces", () => {
    const readsIn = (count: number): number => {
      let reads = 0;
      const space = (id: string) => ({ id, title: id, members: [{ person: "ada", role: "owner" }], budget: { share: 0 } });
      const first = { ...space("s0"), get members() {
        reads += 1;
        return [{ person: "ada", role: "owner" }];
      } };
      const workspaces = [first, ...Array.from({ length: count - 1 }, (_, at) => space(`s${at + 1}`))];
      const grants = workspaces.slice(1).flatMap((_, at) => workspaces.filter((to) => to.id !== `s${at + 1}`).map((to) => ({ from: `s${at + 1}`, to: to.id, access: ["read", "write"] as const })));
      expect(flowTable({ people: [{ id: "ada", title: "Ada", identities: [] }], workspaces, grants, labels: { rules: [], fallback: "s0" } }).length).toBeGreaterThan(count);
      return reads;
    };
    expect(readsIn(12)).toBe(readsIn(4));
  });

  it("gives the new readers of a move as the readers of the target who do not read each source", () => {
    expect(newReaders(MODEL, ["shop"], "lab")).toEqual(["cai"]);
    expect(newReaders(MODEL, ["lab"], "shop")).toEqual([]);
    for (const row of flowTable(MODEL)) {
      const before = new Set(readersOf(MODEL, [row.source]));
      expect(row.widens).toEqual([...readersOf(MODEL, [row.target])].filter((person) => !before.has(person)));
      expect(row.paths).toEqual(flowPaths(MODEL, row.source, row.target));
    }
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
      { seed: seedOf("access/workspaces/principals"), numRuns: 200 },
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
          const member = model.workspaces.some((space) => space.id === id && space.members.some((one) => one.person === person && Object.hasOwn(ROLE_RIGHTS, one.role) && ROLE_RIGHTS[one.role as BuiltInRole].length > 0));
          if (!member) expect(sorted(workspaceAccess.rightsOn(scope, { user: person }, lists))).toEqual([]);
        }
      }),
      { seed: seedOf("access/workspaces/no-stranger"), numRuns: 200 },
    );
  });
});
