/**
 * The full rights of a partition (`accessAdmitsAll`) and the key of the rows of a caller
 * (`accessRightsKey`). They read the same rules as the rule of the rows (`accessAdmitItem`), so
 * the property tests compare them with that rule on each document.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createCollectionProcedures, createEventBus, EventPublisher, invokeProcedure, minutes, ProcedureRegistry, type Clock, type CollectionChangeEvent, type CollectionStorage, type EventItem, type Invocation, type Principal, type RepositoryProvider } from "@procedures/client";
import { Access, accessAdmitItem, accessAdmitsAll, accessRightsKey, type AccessEntry, type AccessList, type AccessLists } from "./index.js";

/** A document: its scope and its kind. A condition `{ kind }` opens the documents of one kind. */
interface Doc {
  readonly _scope: string;
  readonly kind: string;
}

const KINDS = ["memo", "plan", "note"];
const SCOPES = ["space", "board:b1", "board:b2"];
const DOCS: Doc[] = SCOPES.flatMap((_scope) => KINDS.map((kind) => ({ _scope, kind })));

const access = new Access({
  evaluate: (condition, variables) => (variables["doc"] as Doc | null)?.kind === (condition as { kind: string }).kind,
  // A board without a list has the rights of the space
  parent: (scope) => (scope.startsWith("board:") ? "space" : undefined),
});

const ana: Principal = { id: "u_ana", via: "better-auth" };
const call = (principal?: Principal): Invocation => ({ principal }) as unknown as Invocation;

/** The three rules of the reads for some lists, with the same options. */
function rulesOf(lists: () => AccessLists, scopes: readonly string[] | undefined = SCOPES) {
  const options = { access, lists, scopesOf: () => scopes };
  return {
    admit: accessAdmitItem({ access, lists, scopeOf: (item) => (item as Doc)._scope }),
    admitsAll: accessAdmitsAll(options),
    rightsKey: accessRightsKey(options),
  };
}

/** The documents that the rule of the rows admits for a caller. */
async function admitted(lists: AccessLists, principal: Principal | undefined, scopes: readonly string[] = SCOPES): Promise<Doc[]> {
  const { admit } = rulesOf(() => lists);
  const kept: Doc[] = [];
  for (const doc of DOCS) if (scopes.includes(doc._scope) && (await admit(doc, call(principal)))) kept.push(doc);
  return kept;
}

const entryArb: fc.Arbitrary<AccessEntry> = fc.record(
  {
    principal: fc.constantFrom("user:u_ana", "user:u_bob", "signed-in", "anyone", "group:g1", "email:ana@example.com"),
    rights: fc.subarray(["read", "write", "share", "admin"]),
    when: fc.constantFrom(...KINDS.map((kind) => ({ kind }))),
  },
  { requiredKeys: ["principal", "rights"] },
);
const listArb: fc.Arbitrary<AccessList> = fc.record({ owner: fc.constantFrom("user:u_ana", "user:u_bob"), access: fc.array(entryArb, { maxLength: 4 }) }, { requiredKeys: [] });
const listsArb: fc.Arbitrary<AccessLists> = fc.dictionary(fc.constantFrom(...SCOPES), listArb).map((lists) => new Map(Object.entries(lists)));
const principalArb = fc.constantFrom<Principal | undefined>(undefined, ana, { ...ana, claims: { email: "ana@example.com", groups: [{ id: "g1" }] } }, { id: "agent", via: "agent-token" });
const scopesArb = fc.subarray(SCOPES);

describe("accessAdmitsAll", () => {
  it("is true only when the caller has the right on each scope of the partition with no condition", async () => {
    const open: AccessEntry = { principal: "user:u_ana", rights: ["write"] };
    const lists = (board: AccessEntry): AccessLists => new Map([["space", { access: [open] }], ["board:b1", { access: [board] }]]);
    expect(await rulesOf(() => lists(open)).admitsAll(call(ana), undefined)).toBe(true);
    expect(await rulesOf(() => lists(open)).admitsAll(call(), undefined)).toBe(false);
    // A condition opens a part of the documents, so the filter stays
    expect(await rulesOf(() => lists({ ...open, when: { kind: "memo" } })).admitsAll(call(ana), undefined)).toBe(false);
    expect(await rulesOf(() => lists({ ...open, rights: [] })).admitsAll(call(ana), undefined)).toBe(false);
  });

  it("is false for a partition whose scopes the app cannot name, and for no scope", async () => {
    const lists: AccessLists = new Map([["space", { owner: "user:u_ana" }]]);
    const options = { access, lists: () => lists };
    expect(await accessAdmitsAll({ ...options, scopesOf: () => undefined })(call(ana), "t1")).toBe(false);
    expect(await accessAdmitsAll({ ...options, scopesOf: () => [] })(call(ana), "t1")).toBe(false);
    // The scopes come from the partition
    const byPartition = accessAdmitsAll({ ...options, scopesOf: async (partition) => [partition === "t1" ? "space" : "closed"] });
    expect(await byPartition(call(ana), "t1")).toBe(true);
    expect(await byPartition(call(ana), "t2")).toBe(false);
  });

  it("never admits a caller that the rule of the rows refuses for one document", async () => {
    await fc.assert(
      fc.asyncProperty(listsArb, principalArb, scopesArb, async (lists, principal, scopes) => {
        const all = await rulesOf(() => lists, scopes).admitsAll(call(principal), undefined);
        if (!all) return;
        expect(await admitted(lists, principal, scopes)).toEqual(DOCS.filter((doc) => scopes.includes(doc._scope)));
      }),
      { seed: seedOf("access: admitsAll and admit"), numRuns: 500 },
    );
  });
});

describe("accessRightsKey", () => {
  it("gives another key when the rule of the rows admits other documents", async () => {
    await fc.assert(
      fc.asyncProperty(listsArb, listsArb, principalArb, async (one, two, principal) => {
        const keys = await Promise.all([one, two].map((lists) => rulesOf(() => lists).rightsKey(call(principal), undefined)));
        if (keys[0] !== keys[1]) return;
        expect(await admitted(one, principal)).toEqual(await admitted(two, principal));
      }),
      { seed: seedOf("access: rightsKey and admit"), numRuns: 500 },
    );
  });

  it("gives another key when an implicit result of the policy turns the conditions off", async () => {
    // The role of the group is not in the access lists: a suspended member has no right
    const roles = new Access({ evaluate: () => true, implicit: (_scope, subject) => (subject.groups?.some((group) => group.role === "suspended") ? [] : undefined) });
    const lists = (): AccessLists => new Map([["space", { access: [{ principal: "group:g1", rights: ["read"], when: { kind: "memo" } }] }]]);
    const keyOf = (role: string) => accessRightsKey({ access: roles, lists, scopesOf: () => ["space"], subjectOf: () => ({ user: "u_ana", groups: [{ id: "g1", role }] }) })(call(ana), undefined);
    expect(await keyOf("suspended")).not.toBe(await keyOf("member"));
    expect(await keyOf("lead")).toBe(await keyOf("member"));
  });

  it("gives another key for another email, and for another group, when a condition opens the scope", async () => {
    const lists = (): AccessLists => new Map([["space", { access: [{ principal: "signed-in", rights: ["read"], when: { kind: "memo" } }] }]]);
    const keyOf = (subject: { email?: string; groups?: { id: string; role: string }[] }) => accessRightsKey({ access, lists, scopesOf: () => ["space"], subjectOf: () => ({ user: "u_ana", ...subject }) })(call(ana), undefined);
    const group = (...ids: string[]) => ({ groups: ids.map((id) => ({ id, role: "member" })) });
    expect(await keyOf({ email: "ana@example.com" })).not.toBe(await keyOf({ email: "ana@example.org" }));
    expect(await keyOf(group("g1"))).not.toBe(await keyOf(group("g1", "g2")));
    expect(await keyOf(group("g2", "g1"))).toBe(await keyOf(group("g1", "g2")));
  });

  it("keeps the key at a change of the rights of another caller, and with the scopes in another order", async () => {
    const mine: AccessEntry = { principal: "user:u_ana", rights: ["read"], when: { kind: "memo" } };
    const before: AccessLists = new Map([["space", { access: [mine] }]]);
    const after: AccessLists = new Map([["space", { access: [{ principal: "user:u_bob", rights: ["admin"] }, mine] }]]);
    const key = await rulesOf(() => before).rightsKey(call(ana), undefined);
    expect(await rulesOf(() => after).rightsKey(call(ana), undefined)).toBe(key);
    expect(await rulesOf(() => before, [...SCOPES].reverse()).rightsKey(call(ana), undefined)).toBe(key);
  });

  it("gives no key when the app cannot name the scopes", async () => {
    expect(await accessRightsKey({ access, lists: () => new Map(), scopesOf: () => undefined })(call(ana), undefined)).toBeUndefined();
  });

  it("gives a subscriber a reset hint at the check after maxAge when its condition becomes narrower with no signal", async () => {
    const reads = (...kinds: string[]): AccessLists => new Map([["space", { access: kinds.map((kind) => ({ principal: "user:u_ana", rights: ["read"], when: { kind } })) }]]);
    let lists = reads("memo", "plan");
    const rules = rulesOf(() => lists);
    const procedures = createCollectionProcedures("docs", {
      admission: {
        admit: accessAdmitItem({ access, lists: () => lists, scopeOf: (row) => (row as { value: Doc }).value._scope, docOf: (row) => (row as { value: unknown }).value }),
        admitsAll: rules.admitsAll,
        rightsKey: rules.rightsKey,
      },
    });
    const registry = new ProcedureRegistry();
    registry.registerAll(procedures);
    const repository: RepositoryProvider = { getStorage: <T>() => ({}) as CollectionStorage<T>, hasCollection: (name) => name === "docs" };
    const bus = createEventBus();
    // The timer of the max age: the test runs it
    let check: () => void = () => undefined;
    const clock: Clock = {
      now: () => 0,
      after: (_ms, run) => {
        check = run;
        return () => undefined;
      },
    };
    const publisher = new EventPublisher({ bus, topics: ["collections.*"], clock, recheck: { maxAge: minutes(1) } });
    const controller = new AbortController();
    const output = await invokeProcedure(publisher.procedure, { topics: ["collections.docs"] }, { bus, repository, registry, signal: controller.signal, principal: ana });
    if (output.kind !== "stream") throw new Error("events.subscribe gives a stream");
    const items = output.items as AsyncGenerator<EventItem, void, undefined>;
    const received: CollectionChangeEvent[] = [];
    const reading = (async () => {
      for await (const item of items) if (item.type === "event") received.push(item.data as CollectionChangeEvent);
    })().catch(() => undefined);
    const settle = async (): Promise<void> => {
      for (let turn = 0; turn < 20; turn++) await new Promise((resolve) => setImmediate(resolve));
    };
    await settle();
    check();
    await settle();
    expect(received).toEqual([]);
    lists = reads("memo");
    check();
    await settle();
    expect(received).toEqual([{ changed: [], deleted: [], reset: true }]);
    controller.abort();
    await reading;
  });
});
