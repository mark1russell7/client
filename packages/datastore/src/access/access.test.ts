/** Tests of the access rules of a store: their form, the reach of a person, the names, and the bridge to a catalog and to a draft. */

import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/index.js";
import { readablePart } from "../define/index.js";
import { checkDraft } from "../migrate/draft.js";
import { draftReachOf, keyedRules, MAX_STORE_RULES, namedRules, reachInCatalog, readsOfReach, readStoreRules, ruleContainers, STORE_RIGHTS, storeReach, storeRuleProblems, type StorePerson, type StoreRight, type StoreRule } from "./index.js";

const member: StorePerson = { holders: ["member", "person:ada"], most: STORE_RIGHTS };
const reader: StorePerson = { holders: ["reader", "person:eva"], most: ["read"] };
const PART_RIGHTS = ["read", "write", "define"];
const give = (who: string, ...rights: StoreRight[]): StoreRule["access"][number] => ({ who, rights });
const rightsOf = (rules: readonly StoreRule[], person: StorePerson, ...part: string[]): StoreRight[] => STORE_RIGHTS.filter((right) => storeReach(rules, person).can(right, ...part));

describe("storeReach", () => {
  it("gives the rights of the host when the store has no rule", () => {
    expect(storeReach([], member).bound).toBe(false);
    expect(rightsOf([], member)).toEqual(STORE_RIGHTS);
    expect(rightsOf([], member, "pay", "sum")).toEqual(PART_RIGHTS);
    expect(rightsOf([], reader)).toEqual(["read"]);
    expect(rightsOf([], { holders: [], most: ["write"] })).toEqual(["read", "write"]);
  });

  it("gives a part with a rule only its rule, and a part with no rule the rule of its parent", () => {
    const rules = [{ access: [give("member", "read")] }, { container: "pay", access: [give("person:ada", "write")] }, { container: "pay", field: "sum", access: [give("member", "read")] }];
    expect(storeReach(rules, member).bound).toBe(true);
    expect(rightsOf(rules, member)).toEqual(["read"]);
    expect(rightsOf(rules, member, "other", "name")).toEqual(["read"]);
    expect(rightsOf(rules, member, "pay")).toEqual(["read", "write"]);
    expect(rightsOf(rules, member, "pay", "name")).toEqual(["read", "write"]);
    expect(rightsOf(rules, member, "pay", "sum")).toEqual(["read"]);
  });

  it("gives the rights of the host in a part with no rule on it and on no parent", () => {
    const rules = [{ container: "pay", access: [] }];
    expect(rightsOf(rules, member, "pay")).toEqual([]);
    expect(rightsOf(rules, member, "other")).toEqual(PART_RIGHTS);
  });

  it("gives connect only for the full store, and only when no rule of a part takes a right from the person", () => {
    const connects = (rules: readonly StoreRule[], ...part: string[]): boolean => storeReach(rules, member).can("connect", ...part);
    expect(connects([])).toBe(true);
    expect(connects([], "pay")).toBe(false);
    expect(connects([{ container: "pay", access: [] }])).toBe(false);
    expect(connects([{ container: "pay", field: "sum", access: [give("member", "read")] }])).toBe(false);
    expect(connects([{ container: "pay", access: [give("member", "write", "define")] }])).toBe(true);
    expect(connects([{ access: [give("member", "connect")] }, { container: "pay", access: [give("member", "read")] }])).toBe(true);
    expect(connects([{ access: [give("member", "read")] }])).toBe(false);
  });

  it("gives no right in a field of a closed container", () => {
    expect(rightsOf([{ container: "pay", access: [] }, { container: "pay", field: "sum", access: [give("member", "write")] }], member, "pay", "sum")).toEqual([]);
  });

  it("gives a reader no more than read, also when a rule names the reader", () => {
    expect(rightsOf([{ container: "pay", access: [give("person:eva", "write", "define")] }], reader, "pay")).toEqual(["read"]);
  });

  it("gives an owner each right, and broken rules close the store to each other person", () => {
    const owner = { holders: [], most: [], owner: true };
    expect(storeReach("broken", owner).can("define", "pay")).toBe(true);
    expect(storeReach([{ access: [] }], owner)).toMatchObject({ bound: false });
    expect(storeReach("broken", member).bound).toBe(true);
    expect(STORE_RIGHTS.some((right) => storeReach("broken", member).can(right))).toBe(false);
  });

  it("does not give a rule of a field to a container with a / in its key", () => {
    const rules = [{ container: "a", field: "b", access: [] }, { container: "a%2Fc", access: [] }];
    expect(rightsOf(rules, member, "a", "b")).toEqual([]);
    expect(rightsOf(rules, member, "a/b")).toEqual(PART_RIGHTS);
    expect(rightsOf(rules, member, "a/c")).toEqual(PART_RIGHTS);
    expect(rightsOf([{ container: "a/b", access: [] }], member, "a/b")).toEqual([]);
  });

  const rightSet = fc.subarray([...STORE_RIGHTS]);
  const grants = fc.uniqueArray(fc.record({ who: fc.constantFrom("member", "reader", "person:ada"), rights: rightSet }), { selector: ({ who }) => who, maxLength: 3 });
  const key = fc.constantFrom("a", "b", "a/b");
  const rule = fc.oneof(fc.record({ access: grants }), fc.record({ container: key, access: grants }), fc.record({ container: key, field: key, access: grants }));
  const person = fc.record({ holders: fc.subarray(["member", "reader", "person:ada"]), most: rightSet });

  it("never widens the rights of the host, and a field never has more than its container", () => {
    fc.assert(
      fc.property(fc.array(rule, { maxLength: 6 }), person, key, key, (rules, who, container, field) => {
        const whole = rightsOf([], who);
        const inContainer = rightsOf(rules, who, container);
        const inField = rightsOf(rules, who, container, field);
        for (const rights of [rightsOf(rules, who), inContainer, inField]) {
          expect(whole).toEqual(expect.arrayContaining(rights));
          // Each right includes read
          expect(rights.length === 0 || rights.includes("read")).toBe(true);
        }
        expect(inContainer).toEqual(expect.arrayContaining(inField));
      }),
      { seed: 20261231 },
    );
  });
});

describe("the form of the rules", () => {
  it("reads correct rules, and a store with no document has no rules", () => {
    const rules = [{ access: [give("member", "connect")] }, { container: "pay", field: "sum", access: [] }];
    expect(readStoreRules(rules)).toEqual(rules);
    expect(readStoreRules(undefined)).toEqual([]);
  });

  it.each<[string, unknown, string]>([
    ["no list", {}, "rules"],
    ["null", null, "rules"],
    ["too many rules", Array.from({ length: MAX_STORE_RULES + 1 }, (_, index) => ({ container: `c${index}`, access: [] })), "rules"],
    ["a rule with no access", [{ container: "pay" }], "rules/0"],
    ["a field with a wrong name", [{ contaner: "pay", access: [] }], "rules/0"],
    ["a container that is not a text", [{ container: 1, access: [] }], "rules/0/container"],
    ["an empty container", [{ container: "", access: [] }], "rules/0/container"],
    ["a field with no container", [{ field: "sum", access: [] }], "rules/0/field"],
    ["a holder that is too long", [{ access: [{ who: "w".repeat(129), rights: [] }] }], "rules/0/access/0/who"],
    ["a kept rule with gone", [{ container: "pay", access: [], gone: true }], "rules/0"],
    ["two rules for one part", [{ container: "pay", access: [] }, { container: "pay", access: [] }], "rules/1"],
    ["a grant that is not a record", [{ access: ["member"] }], "rules/0/access/0/who"],
    ["a grant with a wrong name", [{ access: [{ who: "member", rights: [], until: 1 }] }], "rules/0/access/0"],
    ["a right that is not known", [{ access: [{ who: "member", rights: ["admin"] }] }], "rules/0/access/0/rights"],
    ["rights that are not a list", [{ access: [{ who: "member", rights: "read" }] }], "rules/0/access/0/rights"],
    ["one holder two times", [{ access: [give("member"), give("member", "read")] }], "rules/0/access/1/who"],
    ["connect on a container", [{ container: "pay", access: [give("member", "connect")] }], "rules/0/access/0/rights"],
  ])("refuses %s, and such rules are broken", (_name, rules, path) => {
    expect(storeRuleProblems(rules)).toEqual([{ path, problem: expect.stringMatching(/\.$/) }]);
    expect(readStoreRules(rules)).toBe("broken");
  });

  it("permits the most rules, the longest holder and a long name", () => {
    expect(storeRuleProblems(Array.from({ length: MAX_STORE_RULES }, (_, index) => ({ container: `c${index}`, access: [] })))).toEqual([]);
    expect(storeRuleProblems([{ container: "c".repeat(500), access: [give("w".repeat(128))] }])).toEqual([]);
  });
});

const PAY = "tbl-pay0000000";
const DOCS = "ctr-docs000000";
const column = (id: string, name: string, order: number, more: object = {}) => ({ id, table: PAY, name, title: name, stored: name, order, type: "number", ...more });
const SUM = "col-sum0000000";
const TWICE = "col-twice00000";
const FOUR = "col-four000000";
const formula = (id: string) => ({ type: "formula", program: { tag: "ref", path: [id] } });
const CATALOG = {
  workspace: "one",
  tables: [{ id: PAY, name: "pay", title: "Pay", stored: "pay" }],
  columns: [column("col-name000000", "name", 1, { type: "text" }), column(SUM, "sum", 2), { ...column("col-old0000000", "old", 5), dropped: true }],
  links: [],
  containers: [{ id: DOCS, shape: "document", name: "docs", title: "Docs", stored: "docs" }],
  fields: [
    { id: "fld-home000000", container: DOCS, kind: "field", name: "home", stored: "home", order: 1, value: { type: "object" } },
    { id: "fld-city000000", container: DOCS, parent: "fld-home000000", kind: "field", name: "city", stored: "city", order: 1, value: { type: "string" } },
  ],
} as unknown as Catalog;

describe("the names in the rules", () => {
  const parts = ruleContainers(CATALOG);

  it("gives the live containers of a catalog with their fields of the first level", () => {
    expect(parts).toEqual([
      { key: PAY, name: "pay", fields: [{ key: "col-name000000", name: "name" }, { key: SUM, name: "sum" }] },
      { key: DOCS, name: "docs", fields: [{ key: "fld-home000000", name: "home" }] },
    ]);
  });

  it("keeps a rule with the keys of its parts, so a rename opens nothing", () => {
    const made = keyedRules(parts, [{ container: "pay", field: "sum", access: [give("member", "write", "read")] }, { access: [] }], ["member"]);
    expect(made).toEqual({ ok: true, rules: [{ container: PAY, field: SUM, access: [give("member", "read", "write")] }, { access: [] }] });
    if (!made.ok) return;
    const renamed = ruleContainers({ ...CATALOG, tables: CATALOG.tables.map((table) => ({ ...table, name: "salary" })) });
    expect(namedRules(renamed, made.rules)).toEqual([{ container: "salary", field: "sum", access: [give("member", "read", "write")] }, { access: [] }]);
    expect(rightsOf([{ container: PAY, access: [] }], member, renamed[0]!.key)).toEqual([]);
  });

  it("gives the place of each part and each holder that is not known", () => {
    const rules = [{ container: "no", access: [] }, { container: "pay", field: "no", access: [give("member"), give("person:no")] }];
    expect(keyedRules(parts, rules, ["member"])).toMatchObject({ ok: false, problems: [{ path: "rules/0/container" }, { path: "rules/1/access/1/who", problem: 'There is no holder "person:no".' }, { path: "rules/1/field" }] });
    expect(keyedRules(parts, [{ access: [give("person:no")] }])).toMatchObject({ ok: true });
    expect(keyedRules(parts, {})).toMatchObject({ ok: false, problems: [{ path: "rules" }] });
  });

  it("refuses two rules for one part, one with its name and one with its key", () => {
    expect(keyedRules(parts, [{ container: "pay", access: [] }, { container: PAY, access: [] }])).toMatchObject({ ok: false, problems: [{ path: "rules/1" }] });
  });

  it("does not guess between two parts with one name", () => {
    const two = [{ key: "one", name: "pay", fields: [] }, { key: "two", name: "pay", fields: [] }, { key: "pay2", name: "one", fields: [] }];
    expect(keyedRules(two, [{ container: "pay", access: [] }])).toEqual({ ok: false, problems: [{ path: "rules/0/container", problem: 'Two parts have the name "pay". Give the key of the container.' }] });
    const rules = [{ container: "two", access: [] }, { container: "pay2", access: [] }];
    // The name of the last part is the key of the first one, so the rule has its key
    expect(namedRules(two, rules)).toEqual(rules);
    expect(keyedRules(two, namedRules(two, rules))).toEqual({ ok: true, rules });
  });

  it("marks a rule of a dropped part, and keeps its keys", () => {
    const rules = [{ container: "tbl-gone", access: [] }, { container: PAY, field: "col-old0000000", access: [] }];
    expect(namedRules(parts, rules)).toEqual(rules.map((rule) => ({ ...rule, gone: true })));
  });

  it("gives the kept rules again after a change of names, also the rules of dropped parts", () => {
    const rules = [{ container: "tbl-gone", field: "col-gone", access: [] }, { container: PAY, field: "col-old0000000", access: [] }, { container: PAY, access: [] }];
    expect(keyedRules(parts, namedRules(parts, rules))).toEqual({ ok: true, rules });
    expect(keyedRules(parts, [rules[0]])).toMatchObject({ ok: false, problems: [{ path: "rules/0/container" }] });
    // The word gone does not hide a name that is not clear
    const two = [{ key: "one", name: "pay", fields: [] }, { key: "two", name: "pay", fields: [] }];
    expect(keyedRules(two, [{ container: "pay", access: [], gone: true }])).toMatchObject({ ok: false, problems: [{ path: "rules/0/container" }] });
  });
});

describe("the reach in a catalog", () => {
  const withFormulas = { ...CATALOG, columns: [...CATALOG.columns, column(TWICE, "twice", 3, formula(SUM)), column(FOUR, "four", 4, formula(TWICE))] } as unknown as Catalog;
  const noSum = storeReach([{ container: PAY, field: SUM, access: [] }], member);

  it("hides a field, and each formula that reads it", () => {
    expect(readablePart(withFormulas, readsOfReach(storeReach([], member))).columns.map(({ name }) => name)).toEqual(["name", "sum", "twice", "four"]);
    expect(readablePart(withFormulas, readsOfReach(noSum)).columns.map(({ name }) => name)).toEqual(["name"]);
  });

  it("gives no right in a formula that reads a hidden field, and the rights of the rules in each other part", () => {
    const { bound, can } = reachInCatalog(withFormulas, noSum);
    expect(bound).toBe(true);
    for (const field of [SUM, TWICE, FOUR]) expect(can("read", PAY, field)).toBe(false);
    expect([can("write", PAY, "col-name000000"), can("define", PAY), can("read", DOCS, "fld-city000000"), can("write")]).toEqual([true, true, true, true]);
    const noDocs = reachInCatalog(withFormulas, storeReach([{ container: DOCS, access: [] }], member));
    expect([noDocs.can("read", DOCS), noDocs.can("read", DOCS, "fld-home000000"), noDocs.can("read", PAY, FOUR)]).toEqual([false, false, true]);
    const free = storeReach([], member);
    expect(reachInCatalog(withFormulas, free)).toBe(free);
  });

  it("refuses a draft of a container that the person does not define, or does not read as a whole", () => {
    const rename = [{ op: "rename-table", table: PAY, name: "salary" }];
    const draft = (reach: ReturnType<typeof storeReach>) => checkDraft(CATALOG, rename, { reach: draftReachOf(reach) });
    const readOnly = storeReach([{ container: PAY, access: [give("member", "read")] }], member);
    expect(draft(readOnly)).toEqual({ ok: false, refused: "part" });
    expect(draft(noSum)).toEqual({ ok: false, refused: "part" });
    expect(draft(storeReach([{ container: DOCS, access: [] }], member))).toMatchObject({ ok: true });
  });
});
