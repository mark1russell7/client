/**
 * The examples of the README. Each example is a marked part of this file, so the type check and the tests run it.
 * The first test holds each part equal to its block in the README.
 */
import { readFileSync } from "node:fs";
import { invokeProcedure, type CollectionStorage, type Invocation, type Principal, type ProcedureContext, type RepositoryProvider } from "@procedures/client";
import { describe, expect, it } from "vitest";
import type { PeopleStore } from "./index.js";
import type { StepUp, WorkspaceModel } from "./workspaces/index.js";

// README: policy
import { Access, DEFAULT_RIGHTS, subjectOf, type AccessLists } from "./index.js";

type Variables = Readonly<Record<string, unknown>>;
interface Condition {
  readonly $and?: readonly Condition[];
  readonly $or?: readonly Condition[];
  readonly $eq?: readonly [unknown, unknown];
}

// A small evaluator of the app. A text such as "$$doc.by" is a path into the variables
const valueOf = (value: unknown, variables: Variables): unknown => {
  if (typeof value !== "string" || !value.startsWith("$$")) return value;
  return value.slice(2).split(".").reduce<unknown>((at, name) => (at as Variables | null | undefined)?.[name], variables) ?? null;
};
const holds = ({ $and, $or, $eq }: Condition, variables: Variables): boolean => {
  if ($and) return $and.every((one) => holds(one, variables));
  if ($or) return $or.some((one) => holds(one, variables));
  return $eq !== undefined && valueOf($eq[0], variables) === valueOf($eq[1], variables);
};

const access = new Access({
  // The owner of a personal scope has each right, before its list
  implicit: (scope, subject) => (subject.user && scope === `user:${subject.user}` ? DEFAULT_RIGHTS.all : undefined),
  // A board without a list follows the space
  parent: (scope) => (scope.startsWith("board:") ? "space" : undefined),
  // The space without a list: the signed-in users read
  fallback: (scope, subject) => (scope === "space" && subject.user ? ["read"] : []),
  // The conditions use an expression language of the app
  evaluate: (condition, variables) => holds(condition as Condition, variables),
  // The host sees an error of the evaluator. The condition is then false
  onEvaluateError: (error) => process.emitWarning(String(error)),
});

// The documents of the caller: the new one is of the caller or there is none, and the stored one also
const mine: Condition = {
  $and: [
    { $or: [{ $eq: ["$$doc", null] }, { $eq: ["$$doc.by", "$$principal.user"] }] },
    { $or: [{ $eq: ["$$prev", null] }, { $eq: ["$$prev.by", "$$principal.user"] }] },
  ],
};
const lists: AccessLists = new Map([["board:b1", { owner: "user:u_mark", access: [{ principal: "signed-in", rights: ["write"], when: mine }] }]]);
const subject = subjectOf({ id: "u_ana", via: "better-auth" });

access.can("write", "board:b1", subject, lists, { op: "write", doc: { by: "u_ana" } }); // => true: a new document
access.can("write", "board:b1", subject, lists, { op: "write", doc: { by: "u_ana" }, prev: { by: "u_bob" } }); // => false
access.can("write", "board:b1", subject, lists, { op: "delete", prev: { by: "u_ana" } }); // => true: her own document
// README end

// README: host
import { accessAdmitItem } from "./index.js";
import { createProcedureServer } from "@procedures/client";

const server = createProcedureServer({
  // `lists` can read the lists of the tenant of the call
  admitItem: accessAdmitItem({ access, lists: () => lists, scopeOf: (item: { _scope?: string }) => item._scope ?? "space" }),
});
// README end

// README: rows
import { accessWriteGuard } from "./index.js";
import { createCollectionProcedures } from "@procedures/client";

interface Note {
  readonly _scope?: string;
  readonly by: string;
}

const procedures = createCollectionProcedures("notes", {
  admission: {
    // Each read gives only the rows that the subject can read
    admit: accessAdmitItem({ access, lists: () => lists, scopeOf: (row: { value: Note }) => row.value._scope ?? "space", docOf: (row) => row.value }),
    // Each set, patch and delete needs the right `write`
    guard: accessWriteGuard({ access, lists: () => lists, scopeOf: (doc: Note) => doc._scope ?? "space" }),
  },
});
// README end

// README: subscribers
import { accessAdmitsAll, accessRightsKey } from "./index.js";

const rules = { access, lists: () => lists, scopesOf: (partition: string | undefined) => (partition === undefined ? undefined : [partition]) };
const admission = {
  admit: accessAdmitItem({ access, lists: () => lists, scopeOf: (row: { value: Note }) => row.value._scope, docOf: (row) => row.value }),
  // True: the caller reads each row of the partition, so its events pass with no filter
  admitsAll: accessAdmitsAll(rules),
  // Another key at a re-check: the subscriber gets a reset hint
  rightsKey: accessRightsKey(rules),
};
// README end

// README: workspaces
import { canReadDoc, labelOf, modelProblems } from "./workspaces/index.js";

const model = {
  people: [{ id: "ada", title: "Ada", identities: ["ada@example.com"], home: "ada" }],
  workspaces: [
    { id: "ada", title: "Ada", members: [{ person: "ada", role: "owner" }], budget: { share: 60 } },
    { id: "vault", title: "Vault", members: [{ person: "ada", role: "owner" }], budget: { share: 40 } },
  ],
  grants: [],
  labels: { rules: [{ when: { folder: "notes-*" }, workspace: "ada", why: "Notes of Ada" }], fallback: "vault" },
};

modelProblems(model); // => []
const folder = labelOf(model, { folder: "notes-2026" }).workspace; // => "ada"
const doc = labelOf(model, { folder: "notes-2026", doc: "page-1" }).workspace; // => "ada"
canReadDoc(model, "ada", folder, doc); // => true
canReadDoc(model, undefined, folder, doc); // => false
// README end

// README: roles
import { roleRights } from "./workspaces/index.js";

const custom = {
  ...model,
  memberRoles: [
    { id: "dropbox", title: "Drop box", rights: ["write"] },
    { id: "editor", title: "Editor", rights: ["share"], includes: ["reader", "dropbox"] },
    { id: "clerk", title: "Clerk", rights: ["read", "write"], workspaces: ["ada"] },
  ],
};

modelProblems(custom); // => []
roleRights(custom, "editor", "ada"); // => ["read", "write", "share"]
roleRights(custom, "clerk", "vault"); // => []
// README end

const before = custom;
const after = { ...custom, grants: [{ from: "vault", to: "ada", access: ["read"] }] } satisfies WorkspaceModel;
// README: diff
import { decisionDiff, decisionsOf } from "./workspaces/index.js";

// `before` and `after` are the model before and after the change
const changes = decisionDiff(decisionsOf(before), decisionsOf(after));
// => [{ decision: "person ada: write in vault", before: false, after: true }]
// README end

const company = {
  ...model,
  workspaces: [...model.workspaces, ...["research", "product", "sales"].map((id) => ({ id, title: id, members: [{ person: "ada", role: "owner" }], budget: { share: 0 } }))],
};
// README: pipeline
import { pipelineFindings, pipelineMove, pipelinePlan, withPipelinePlan } from "./workspaces/index.js";

// `company` is a model with the workspaces `research`, `product` and `sales`
const pipeline = {
  id: "launch",
  title: "From research to sales",
  stages: [{ workspace: "research" }, { workspace: "product" }, { workspace: "sales" }],
  moves: [
    { from: "research", to: "product", via: "research-to-product" },
    { from: "product", to: "sales", via: "product-to-sales" },
  ],
};

const plan = pipelinePlan(company, pipeline, { members: [{ person: "ada", role: "owner" }] });
const next = withPipelinePlan(company, plan); // a copy: the model does not change
pipelineFindings(next, pipeline); // the problems first, then the notes
pipelineMove(next, pipeline, "research", "product", ["research"]); // => { ok: true, labels: ["product"], ... }
// README end

// README: app-rights
import { readRights, refusalOfCall, rightsOfProcedures } from "./app-rights.js";

const open = new Set(["datastore.rows", "datastore.rowSave", "workflows.list"]);
rightsOfProcedures(open); // => ["tables.read", "tables.write", "workflows.read"]

const needs = ["tables.read", "tables.write"]; // needs.rights of the manifest
refusalOfCall(needs, "datastore.rowSave", open); // => undefined: the call is permitted
refusalOfCall(needs, "workflows.list", open); // => '"workflows.list" needs the right "workflows.read", and this call does not have it.'
refusalOfCall(needs, "datastore.tables", open); // => 'No right of an app gives "datastore.tables".'
refusalOfCall(readRights(needs), "datastore.rowSave", open); // => a reason: the call writes
// README end

const store: PeopleStore = { read: () => ({ model, version: "1" }), commit: () => ({ ok: true, version: "2" }) };
const personOfCall = (_context: ProcedureContext): string => "ada";
const stepUpOfCall = (_context: ProcedureContext): StepUp => ({ person: "ada", method: "passkey", at: Date.now() });
// README: people
import { createPeopleModule } from "./index.js";
import { createRegistry } from "@procedures/client";

const registry = createRegistry(
  createPeopleModule({
    store, // read() gives { model, version }. commit() writes the model and appends the event in one step.
    callerOf: (context) => ({ person: personOfCall(context), stepUp: stepUpOfCall(context) }),
  }),
);
// README end

const read = (name: string): string => readFileSync(new URL(name, import.meta.url), "utf8");
const ana: Principal = { id: "u_ana", via: "better-auth" };
const bob: Principal = { id: "u_bob", via: "better-auth" };
const call = (principal?: Principal): Invocation => ({ principal }) as unknown as Invocation;

describe("the examples of the README", () => {
  it("are the marked parts of this file, and only the list of a scope has no part", () => {
    const parts = [...read("examples.test.ts").matchAll(/^\/\/ README: \S+\n([\s\S]*?)^\/\/ README end$/gmu)].map(([, code]) =>
      (code ?? "").replaceAll('"./workspaces/index.js"', '"@procedures/access/workspaces"').replaceAll('"./app-rights.js"', '"@procedures/access/app-rights"').replaceAll('"./index.js"', '"@procedures/access"'),
    );
    const blocks = [...read("../README.md").matchAll(/^```ts\n([\s\S]*?)^```$/gmu)].map(([, code]) => code ?? "");
    expect(blocks.filter((code) => !code.startsWith("const list = {"))).toEqual(parts);
  });

  it("give a user a new document, a change and a delete of their own, and no document of another user", () => {
    const write = (op: "write" | "delete", doc?: object, prev?: object) => access.can("write", "board:b1", subject, lists, { op, ...(doc ? { doc } : {}), ...(prev ? { prev } : {}) });
    const [hers, his] = [{ by: "u_ana" }, { by: "u_bob" }];
    expect([write("write", hers), write("write", hers, hers), write("delete", undefined, hers)]).toEqual([true, true, true]);
    expect([write("write", his), write("write", hers, his), write("write", his, hers), write("delete", undefined, his)]).toEqual([false, false, false, false]);
    // The engine refuses an anonymous caller, because the entry is for signed-in users
    expect(access.can("write", "board:b1", {}, lists, { op: "write", doc: {} })).toBe(false);
  });

  it("admit the rows and the items of a caller", async () => {
    const note = { _scope: "board:b1", by: "u_ana" };
    expect(server).toBeDefined();
    expect(await admission.admit({ id: "n1", value: note }, call(ana))).toBe(true);
    expect(await admission.admit({ id: "n1", value: note }, call(bob))).toBe(false);
    expect(await admission.admitsAll(call(ana), "board:b1")).toBe(false);
    expect(await admission.admitsAll(call(ana), "user:u_ana")).toBe(true);
    expect(await admission.rightsKey(call(ana), undefined)).toBeUndefined();
    const values = new Map<string, unknown>([["n1", note]]);
    const storage = { get: async (id: string) => values.get(id), delete: async (id: string) => values.delete(id) } as unknown as CollectionStorage<unknown>;
    const repository: RepositoryProvider = { getStorage: <T>() => storage as CollectionStorage<T>, hasCollection: () => true };
    const remove = procedures.find((procedure) => procedure.path[2] === "delete")!;
    await expect(invokeProcedure(remove, { id: "n1" }, { repository, principal: bob })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await invokeProcedure(remove, { id: "n1" }, { repository, principal: ana });
    expect(values.size).toBe(0);
  });

  it("give the answers of the comments for a model, a role and a pipeline", () => {
    expect([modelProblems(model), modelProblems(custom), modelProblems(company)]).toEqual([[], [], []]);
    expect([folder, doc, canReadDoc(model, "ada", folder, doc), canReadDoc(model, undefined, folder, doc)]).toEqual(["ada", "ada", true, false]);
    expect([roleRights(custom, "editor", "ada"), roleRights(custom, "clerk", "vault")]).toEqual([["read", "write", "share"], []]);
    expect(changes).toContainEqual({ decision: "workspace vault: read in ada", before: false, after: true });
    expect(pipelineFindings(next, pipeline).filter((finding) => finding.level === "problem")).toEqual([]);
    expect(pipelineMove(next, pipeline, "research", "product", ["research"])).toMatchObject({ ok: true, labels: ["product"] });
  });

  it("give the answers of the comments for the rights of an app", () => {
    expect(rightsOfProcedures(open)).toEqual(["tables.read", "tables.write", "workflows.read"]);
    expect(refusalOfCall(needs, "datastore.rowSave", open)).toBeUndefined();
    expect(refusalOfCall(needs, "workflows.list", open)).toBe('"workflows.list" needs the right "workflows.read", and this call does not have it.');
    expect(refusalOfCall(needs, "datastore.tables", open)).toBe('No right of an app gives "datastore.tables".');
    expect(refusalOfCall(readRights(needs), "datastore.rowSave", open)).toBeDefined();
  });

  it("make a registry with the procedures of a store", () => {
    expect(registry.get(["access", "people", "list"])).toBeDefined();
  });
});
