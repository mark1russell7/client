/**
 * The laws of the change algebra of an app manifest (`changes.ts`).
 *
 * - (a) The inverse law: when the changes `cs` apply to `m`, `inverseOf(cs)` applied to the result gives `m` again.
 * - (b) The diff law: `apply(a, diff(a, b))` gives `b`, and the inverse of the diff gives `a` back from `b`.
 * - (c) A change that does not fit the manifest gives a problem with the pointer of the change, and no manifest.
 * - (d) The algebra fits the entry `/versions` of coeval: the replay of the versions gives the manifest of each version.
 *
 * The seeds come from `rigor-generators`. `SEED=<n>` gives other seeds, and a failure prints its seed.
 */

import { decide, firstChanges, replayAt, type ChangeAlgebra } from "@mark1russell7/coeval/versions";
import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import { checkRelations, invariant } from "@mark1russell7/rigor-testkit/metamorphic";
import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { HEALTH } from "../test/code-samples.js";
import { APP_CHANGE_LIMIT, APP_CHANGES, APP_LIST_LIMIT, APP_VALUE_LIMIT, applyAppChanges, diffApps, emptyApp, inverseOf, isAppChange, readAppChange, readAppDoc, RENAMED_LISTS, type AppChange, type AppChangeProblem } from "./changes.js";
import { checkApp } from "./check.js";
import { AppsError } from "./errors.js";
import { SHAPE_VERSION_LIMIT } from "./schema.js";
import type { AppComponent, AppManifest, AppOperation, AppOwnProcedure, AppPowers, AppShape } from "./types.js";

const SEEDS = seedsFrom(process.env["SEED"], [seedOf("apps: the change algebra") | 0]);

// The sets of names are small, so two manifests often have the same item with other values, and a rename often meets a name in use.
const SHAPES = ["parts", "orders", "low-parts", "tools", "notes"];
const OPERATIONS = ["parts.low", "orders.add", "tools.find", "notes.add", "orders.weekly"];
const SCHEMAS = ["https://example.org/app-1.json", "./app.schema.json"];

/** Texts with lone surrogates: valid JSON, but RFC 8785 refuses them. A text field of a manifest can hold them. */
const textArb = (...plain: string[]): fc.Arbitrary<string> => fc.oneof(fc.constantFrom(...plain), fc.constantFrom("\uD800", "a\uDC00b", "\uDBFF\uDBFF"), fc.string({ unit: "binary", minLength: 1, maxLength: 4 }));
const ROLES = ["buyer", "reader", "owner"];

/** The app of the unit tests: two tables, one list, two operations, two roles, three power lines and one right. */
const STOCK: AppManifest = {
  format: "app/1",
  identity: { name: "stock", title: "Stock", owner: "ann", version: "1.2.0" },
  shapes: [
    { name: "parts", kind: "table", version: 1, stored: true, fields: [{ name: "name", type: "text" }] },
    { name: "orders", kind: "table", version: 1, stored: true },
    { name: "low-parts", kind: "list", version: 1 },
  ],
  operations: [
    { name: "parts.low", output: "low-parts", reads: ["parts"] },
    { name: "orders.weekly", description: "Orders the low parts each week.", writes: ["orders"] },
  ],
  access: {
    roles: [{ name: "buyer", description: "A person who orders parts." }, { name: "reader" }],
    grants: [
      { role: "buyer", operations: ["*"] },
      { role: "reader", operations: ["parts.low"] },
    ],
  },
  needs: { powers: { pages: ["parts", "low-parts"], search: ["parts"], schedules: ["orders.weekly"] }, apps: [], rights: ["tables.read"] },
  history: { keepDays: null },
  lifecycle: { upgrades: [], remove: "archive" },
};

/** This function keeps the first item of each key, so each list has each key one time, as `checkApp` asks. */
const unique = <T>(items: readonly T[], key: (item: T) => string): T[] => items.filter((item, index) => items.findIndex((other) => key(other) === key(item)) === index);

const shapeArb: fc.Arbitrary<AppShape> = fc.record(
  {
    name: fc.constantFrom(...SHAPES),
    kind: fc.constantFrom("table" as const, "list" as const, "record" as const, "stream" as const),
    version: fc.integer({ min: 1, max: 3 }),
    stored: fc.boolean(),
    fields: fc.array(fc.oneof(fc.record({ name: fc.constantFrom("name", "count"), type: fc.constant("text" as const) }), fc.record({ name: fc.constant("part"), type: fc.constant("link" as const), to: fc.constantFrom(...SHAPES) })), { maxLength: 2 }),
  },
  { requiredKeys: ["name", "kind", "version"] },
);
const operationArb: fc.Arbitrary<AppOperation> = fc.record(
  { name: fc.constantFrom(...OPERATIONS), description: textArb("One.", "Two."), input: fc.constantFrom(...SHAPES), output: fc.constantFrom(...SHAPES), reads: fc.uniqueArray(fc.constantFrom(...SHAPES), { maxLength: 3 }), writes: fc.uniqueArray(fc.constantFrom(...SHAPES), { maxLength: 2 }) },
  { requiredKeys: ["name"] },
);
const shapeLine = fc.uniqueArray(fc.constantFrom(...SHAPES), { minLength: 1, maxLength: 3 });
/** The power lines: known lines of shapes, the line of the schedules with operations, and the line of a power that waits. */
const powersArb: fc.Arbitrary<AppPowers> = fc.record(
  { pages: shapeLine, versions: shapeLine, search: shapeLine, events: shapeLine, schedules: fc.uniqueArray(fc.constantFrom(...OPERATIONS), { minLength: 1, maxLength: 2 }), exchange: shapeLine },
  { requiredKeys: [] },
) as fc.Arbitrary<AppPowers>;
const componentArb: fc.Arbitrary<AppComponent> = fc.record(
  {
    name: fc.constantFrom("card", "chart"),
    title: textArb("Card", "Chart"),
    module: fc.constantFrom("parts/card.ts", "parts/chart.ts"),
    export: fc.constant("part"),
    schema: fc.constantFrom({ type: "object" }, {}),
    props: fc.constantFrom({}, { size: 1 }),
    data: fc.constantFrom(...OPERATIONS),
    on: fc.dictionary(fc.constantFrom("open", "check"), fc.constantFrom(...OPERATIONS), { maxKeys: 2, noNullPrototype: true }),
  },
  { requiredKeys: ["name", "module", "export", "schema"] },
);
const procedureArb: fc.Arbitrary<AppOwnProcedure> = fc.record({ name: fc.constantFrom(...OPERATIONS), module: fc.constantFrom("parts/a.ts", "parts/b.ts"), export: fc.constant("make"), calls: fc.uniqueArray(fc.constantFrom("datastore.rows", "datastore.query"), { maxLength: 2 }) });
/** A list of code parts. No item gives no list, because an empty list has a problem of form. */
const codeList = <T extends { readonly name: string }>(items: readonly T[]): readonly T[] | undefined => (items.length === 0 ? undefined : unique(items, (item) => item.name));
const manifestArb: fc.Arbitrary<AppManifest> = fc
  .record({
    components: fc.array(componentArb, { maxLength: 2 }).map(codeList),
    procedures: fc.array(procedureArb, { maxLength: 3 }).map(codeList),
    schema: fc.option(fc.constantFrom(...SCHEMAS), { nil: undefined }),
    title: textArb("Stock", "Parts"),
    owner: fc.constantFrom("ann", "bo"),
    version: fc.constantFrom("1.0.0", "1.2.0"),
    shapes: fc.array(shapeArb, { minLength: 1, maxLength: 5 }),
    operations: fc.array(operationArb, { maxLength: 5 }),
    roles: fc.array(fc.record({ name: fc.constantFrom(...ROLES), description: textArb("A person.", "An agent.") }, { requiredKeys: ["name"] }), { minLength: 1, maxLength: 3 }),
    grants: fc.array(fc.record({ role: fc.constantFrom(...ROLES), operations: fc.uniqueArray(fc.constantFrom("*", ...OPERATIONS), { minLength: 1, maxLength: 3 }) }), { maxLength: 3 }),
    powers: powersArb,
    rights: fc.option(fc.uniqueArray(fc.constantFrom("tables.read", "pages.read", "pages.write"), { maxLength: 3 }), { nil: undefined }),
    apps: fc.uniqueArray(fc.constantFrom("seeds", "search-box"), { maxLength: 2 }).chain((names) => fc.tuple(...names.map((name) => fc.record({ name: fc.constant(name), version: fc.constantFrom("^1.0.0", "^2.0.0") })))),
    keepDays: fc.constantFrom(null, 30, 90),
    theme: fc.option(fc.record({ accent: fc.constantFrom("green" as const, "red" as const), font: fc.constant("mono" as const), corners: fc.constantFrom("square" as const, "round" as const) }, { requiredKeys: [] }).filter((theme) => Object.keys(theme).length > 0), { nil: undefined }),
    instructions: fc.option(textArb("Use short words.", "Keep each table small.").filter((text) => /\S/u.test(text)), { nil: undefined }),
    install: fc.option(fc.constantFrom(...OPERATIONS), { nil: undefined }),
    upgrades: fc.array(fc.record({ shape: fc.constantFrom(...SHAPES), from: fc.integer({ min: 1, max: 2 }), step: fc.constantFrom(...OPERATIONS) }), { maxLength: 3 }),
  })
  .map(
    (parts): AppManifest => ({
      ...(parts.schema === undefined ? {} : { $schema: parts.schema }),
      format: "app/1",
      identity: { name: "stock", title: parts.title, owner: parts.owner, version: parts.version },
      shapes: unique(parts.shapes, (shape) => shape.name),
      operations: unique(parts.operations, (operation) => operation.name),
      access: { roles: unique(parts.roles, (role) => role.name), grants: unique(parts.grants, (grant) => grant.role) },
      needs: { powers: parts.powers, apps: parts.apps, ...(parts.rights === undefined ? {} : { rights: parts.rights }) },
      history: { keepDays: parts.keepDays },
      ...(parts.theme === undefined ? {} : { theme: parts.theme }),
      ...(parts.instructions === undefined ? {} : { instructions: parts.instructions }),
      lifecycle: { ...(parts.install === undefined ? {} : { install: parts.install }), upgrades: unique(parts.upgrades, (upgrade) => `${upgrade.shape}@${upgrade.from}`).map((upgrade) => ({ ...upgrade, to: upgrade.from + 1 })), remove: "archive" },
      ...(parts.components === undefined ? {} : { components: parts.components }),
      ...(parts.procedures === undefined ? {} : { procedures: parts.procedures }),
    }),
  );

/** A rename of a name that the manifest has, to a name of the same set. It fits when the new name is not in use. */
const renameArb = (manifest: AppManifest): fc.Arbitrary<AppChange> =>
  fc.constantFrom(...RENAMED_LISTS).chain((list) => {
    const names = { shapes: SHAPES, operations: OPERATIONS, roles: ROLES }[list];
    const have = (list === "shapes" ? manifest.shapes : list === "operations" ? manifest.operations : manifest.access.roles).map((item) => item.name);
    return fc.record({ op: fc.constant("rename" as const), list: fc.constant(list), from: have.length > 0 ? fc.constantFrom(...have) : fc.constantFrom(...names), to: fc.constantFrom(...names, "renamed") });
  });

/** A manifest and a list of changes: the diff to a second manifest, with renames among its changes. Some lists do not fit. */
const caseArb = fc.tuple(manifestArb, manifestArb).chain(([a, b]) => fc.tuple(fc.constant(a), fc.constant(b), fc.array(renameArb(a), { maxLength: 2 }), fc.nat()));

const changesOf = (a: AppManifest, b: AppManifest, renames: readonly AppChange[], at: number): AppChange[] => {
  const diff = diffApps(a, b);
  const place = diff.length === 0 ? 0 : at % (diff.length + 1);
  return [...diff.slice(0, place), ...renames, ...diff.slice(place)];
};

const good = <T>(result: { readonly tag: "ok"; readonly value: T } | { readonly tag: "err"; readonly error: unknown }): T => {
  if (result.tag !== "ok") throw new Error(`the apply gave the problems ${JSON.stringify(result.error)}`);
  return result.value;
};

const ALGEBRA: ChangeAlgebra<AppManifest, AppChange, AppChangeProblem> = APP_CHANGES;

// 400 runs take about one second. A busy CI computer with coverage took more than the 5 seconds of the default.
describe.each(SEEDS)("the change algebra of an app, seed %i", { timeout: 30_000 }, (seed) => {
  const runs = { seed, numRuns: 400 };

  it("(a) gives the first manifest after the changes and their inverse", () => {
    let fits = 0;
    fc.assert(
      fc.property(caseArb, ([a, b, renames, at]) => {
        const changes = changesOf(a, b, renames, at);
        const applied = applyAppChanges(a, changes);
        if (applied.tag === "err") return;
        fits++;
        // Each change of the list is a value of JSON, so a store keeps it as it is.
        expect(JSON.parse(JSON.stringify(changes))).toEqual(changes);
        expect(good(applyAppChanges(applied.value, inverseOf(changes)))).toEqual(a);
        // One change and its inverse also give the first manifest, at each step of the list.
        let doc = a;
        for (const change of changes) {
          const next = good(applyAppChanges(doc, [change]));
          expect(good(applyAppChanges(next, inverseOf([change])))).toEqual(doc);
          doc = next;
        }
        // The steps one at a time end at the manifest of the whole list.
        expect(doc).toEqual(applied.value);
      }),
      runs,
    );
    // Many lists fit, so the law is not true only because no list fits. A rename to a name in use does not fit.
    expect(fits).toBeGreaterThan(runs.numRuns / 4);
  });

  it("(b) gives the second manifest from the diff, and the first one from its inverse", () => {
    fc.assert(
      fc.property(manifestArb, manifestArb, (a, b) => {
        const diff = diffApps(a, b);
        expect(diff.every(isAppChange)).toBe(true);
        const after = good(applyAppChanges(a, diff));
        expect(after).toEqual(b);
        expect(good(applyAppChanges(b, inverseOf(diff)))).toEqual(a);
        expect(diffApps(a, a)).toEqual([]);
      }),
      runs,
    );
  });

  it("(a) applies no change as the same manifest, and the inverse of no change is no change", () => {
    fc.assert(
      fc.property(manifestArb, (m) => {
        expect(good(applyAppChanges(m, []))).toEqual(m);
        expect(inverseOf([])).toEqual([]);
      }),
      { seed, numRuns: 100 },
    );
  });

  it("(a) applies two lists one after the other as their join, and inverts the join in the reverse order", () => {
    fc.assert(
      fc.property(manifestArb, manifestArb, manifestArb, (one, two, three) => {
        const xs = diffApps(one, two);
        const ys = diffApps(two, three);
        expect(good(applyAppChanges(one, [...xs, ...ys]))).toEqual(good(applyAppChanges(good(applyAppChanges(one, xs)), ys)));
        expect(inverseOf([...xs, ...ys])).toEqual([...inverseOf(ys), ...inverseOf(xs)]);
      }),
      { seed, numRuns: 200 },
    );
  });

  it("(b) gives the same diff after a round trip of the two manifests through JSON", () => {
    checkRelations(
      ([a, b]: readonly [AppManifest, AppManifest]) => diffApps(a, b),
      [invariant<readonly [AppManifest, AppManifest], AppChange[], null>("a round trip through JSON", { param: fc.constant(null), change: (pair) => JSON.parse(JSON.stringify(pair)) as readonly [AppManifest, AppManifest] })],
      fc.tuple(manifestArb, manifestArb),
      { numRuns: 200, parameters: { seed } },
    );
  });

  it("(b) reads each manifest that checkApp finds no fault of form in", () => {
    fc.assert(
      fc.property(manifestArb, (manifest) => {
        const form = checkApp(manifest).problems.filter((problem) => problem.code === "schema" || problem.code === "code-form");
        expect(form).toEqual([]);
        expect(good(readAppDoc(manifest))).toEqual(manifest);
      }),
      { seed, numRuns: 100 },
    );
  });

  it("(d) gives each version from the replay of coeval, and the decide keeps only the kept changes", () => {
    fc.assert(
      fc.property(manifestArb, manifestArb, manifestArb, (one, two, three) => {
        const versions = [
          { version: 1, changes: firstChanges(ALGEBRA, one) },
          { version: 2, changes: diffApps(one, two) },
          { version: 3, changes: diffApps(two, three) },
        ];
        expect(good(replayAt(ALGEBRA, versions, 1))).toEqual(one);
        expect(good(replayAt(ALGEBRA, versions, 2))).toEqual(two);
        expect(good(replayAt(ALGEBRA, versions, 3))).toEqual(three);
        // A decide that keeps each change gives the manifest of the proposal. A decide that keeps none gives the head.
        const proposal = { changes: diffApps(one, two) };
        expect(good(decide(ALGEBRA, one, proposal, proposal.changes.keys())).doc).toEqual(two);
        expect(good(decide(ALGEBRA, one, proposal, [])).doc).toEqual(one);
      }),
      { seed, numRuns: 200 },
    );
  });
});

describe("the changes of an app", () => {
  const roleChange: AppChange = { op: "rename", list: "roles", from: "buyer", to: "orderer" };

  it("passes the checks with the app of the tests", () => {
    expect(checkApp(STOCK)).toEqual({ ok: true, problems: [] });
  });

  it("renames a role in each grant, and the inverse gives the old name back", () => {
    const renamed = good(applyAppChanges(STOCK, [roleChange]));
    expect(renamed.access.roles.map((role) => role.name)).toEqual(["orderer", "reader"]);
    expect(renamed.access.grants.map((grant) => grant.role)).toEqual(["orderer", "reader"]);
    expect(good(applyAppChanges(renamed, inverseOf([roleChange])))).toEqual(STOCK);
  });

  it("renames a shape in each operation and each power line that names it", () => {
    const renamed = good(applyAppChanges(STOCK, [{ op: "rename", list: "shapes", from: "parts", to: "items" }]));
    expect(renamed.operations[0]).toEqual({ name: "parts.low", output: "low-parts", reads: ["items"] });
    expect(renamed.needs.powers).toEqual({ pages: ["items", "low-parts"], search: ["items"], schedules: ["orders.weekly"] });
    expect(checkApp(renamed).ok).toBe(true);
  });

  it("renames an operation in each grant and in the line of the schedules", () => {
    const renamed = good(applyAppChanges(STOCK, [{ op: "rename", list: "operations", from: "orders.weekly", to: "orders.each-week" }]));
    expect(renamed.needs.powers.schedules).toEqual(["orders.each-week"]);
    expect(checkApp(renamed).ok).toBe(true);
  });

  it("renames an operation in its procedure, and in the data and the events of each component", () => {
    const rename: AppChange = { op: "rename", list: "operations", from: "health.read", to: "health.check" };
    const renamed = good(applyAppChanges(HEALTH, [rename]));
    expect(renamed.procedures).toEqual([{ ...HEALTH.procedures![0], name: "health.check" }]);
    expect(renamed.components).toEqual([{ ...HEALTH.components![0], data: "health.check", on: { check: "health.check" } }]);
    expect(checkApp(renamed)).toEqual({ ok: true, problems: [] });
    expect(good(applyAppChanges(renamed, inverseOf([rename])))).toEqual(HEALTH);
  });

  it("adds the first code part with its list, and removes the list with the last code part", () => {
    const { components, procedures, ...plain } = HEALTH;
    const added = diffApps(plain, HEALTH);
    expect(added.map((change) => APP_CHANGES.changeText(change, plain))).toEqual(['Add the component "health-card".', 'Add the procedure "health.read".']);
    expect(good(applyAppChanges(plain, added))).toEqual(HEALTH);
    expect(good(applyAppChanges(HEALTH, inverseOf(added)))).toEqual(plain);
    expect(Object.keys(good(applyAppChanges(HEALTH, inverseOf(added))))).not.toContain("components");
  });

  it("reads a manifest with code parts, and refuses a bad form and an empty list", () => {
    expect(good(readAppDoc(HEALTH))).toEqual(HEALTH);
    // The schema of a component can have a problem in the middle of a history, as each other problem that is not of the form.
    const badSchema = { ...HEALTH, components: [{ ...HEALTH.components![0], schema: { type: "no-type" } }] };
    expect(good(readAppDoc(badSchema))).toEqual(badSchema);
    expect(readAppDoc({ ...HEALTH, components: [{ ...HEALTH.components![0], script: "x" }] })).toMatchObject({ tag: "err", error: [{ pointer: "/components/0/script" }] });
    expect(readAppDoc({ ...HEALTH, procedures: [] })).toMatchObject({ tag: "err", error: [{ pointer: "/procedures" }] });
    expect(() => diffApps(HEALTH, { ...HEALTH, procedures: [] })).toThrow(/The second manifest has no diff\. At "\/procedures": The list is empty/);
  });

  it("sets and removes a power line and the rights as single fields", () => {
    const changed = good(
      applyAppChanges(STOCK, [
        { op: "set", field: "powers.search", before: ["parts"], after: null },
        { op: "set", field: "powers.comments", before: null, after: ["orders"] },
        { op: "set", field: "rights", before: ["tables.read"], after: null },
      ]),
    );
    expect(changed.needs).toEqual({ powers: { pages: ["parts", "low-parts"], schedules: ["orders.weekly"], comments: ["orders"] }, apps: [] });
    expect(diffApps(STOCK, changed).map((change) => APP_CHANGES.changeText(change, STOCK))).toEqual([
      'Set the rights from ["tables.read"] to nothing.',
      'Set the line of the power search from ["parts"] to nothing.',
      'Set the line of the power comments from nothing to ["orders"].',
    ]);
  });

  it("keeps the prototype of the power lines for a line with the name __proto__", () => {
    const changed = good(applyAppChanges(STOCK, [{ op: "set", field: "powers.__proto__", before: null, after: { polluted: true } }]));
    expect(Object.getPrototypeOf(changed.needs.powers)).toBe(Object.prototype);
    expect(Object.hasOwn(changed.needs.powers, "__proto__")).toBe(true);
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    expect(good(applyAppChanges(changed, diffApps(changed, STOCK)))).toEqual(STOCK);
  });

  it("refuses a change that does not fit, with the pointer of the change", () => {
    const cases: [AppChange, string][] = [
      [{ op: "rename", list: "roles", from: "buyer", to: "reader" }, "exists already"],
      [{ op: "add", list: "roles", after: null, item: { name: "buyer" } }, "exists already"],
      [{ op: "remove", list: "shapes", after: null, item: { name: "orders", kind: "table", version: 1, stored: true } }, "moved"],
      [{ op: "edit", list: "roles", key: "buyer", before: { name: "buyer" }, after: { name: "buyer", description: "New." } }, "changed"],
      [{ op: "set", field: "title", before: "Old", after: "New" }, "is not"],
      [{ op: "set", field: "powers.pages", before: ["parts"], after: null }, "is not"],
      [{ op: "add", list: "apps", after: "seeds", item: { name: "tags", version: "^1.0.0" } }, "is not there"],
    ];
    for (const [change, words] of cases) {
      const result = applyAppChanges(STOCK, [{ op: "set", field: "owner", before: "ann", after: "bo" }, change]);
      expect(result.tag).toBe("err");
      const [problem] = result.tag === "err" ? result.error : [];
      expect(problem).toMatchObject({ pointer: "/changes/1", message: expect.stringContaining(words) });
    }
  });

  it("refuses more changes that do not fit, and gives the words of each kind of change and problem", () => {
    const refused: [AppChange, string][] = [
      [{ op: "add", list: "roles", after: null, item: { description: "No name." } }, "has no key"],
      [{ op: "add", list: "grants", after: null, item: "buyer" }, "has no key"],
      [{ op: "remove", list: "roles", after: null, item: { name: "nobody" } }, "is not there"],
      [{ op: "remove", list: "roles", after: null, item: { name: "buyer" } }, '"buyer" changed'],
      [{ op: "edit", list: "roles", key: "buyer", before: { name: "buyer", description: "A person who orders parts." }, after: { name: "orderer" } }, "keeps the key"],
      [{ op: "edit", list: "roles", key: "nobody", before: { name: "nobody" }, after: { name: "nobody" } }, "is not there"],
      [{ op: "rename", list: "roles", from: "nobody", to: "somebody" }, "is not there"],
      [{ op: "rename", list: "roles", from: "buyer", to: "buyer" }, "the old name"],
      [{ op: "rename", list: "shapes", from: "orders", to: "parts" }, "exists already"],
    ];
    for (const [change, words] of refused) {
      const result = applyAppChanges(STOCK, [change]);
      const problems = result.tag === "err" ? result.error : [];
      expect(problems[0]?.message).toContain(words);
      expect(APP_CHANGES.problemText(problems[0]!)).toBe(`/changes/0: ${problems[0]!.message}`);
    }
    expect(APP_CHANGES.problemText({ pointer: "", message: "No pointer." })).toBe("No pointer.");
    // A grant points at a role that is not there. A rename to that name cannot tell the two apart, so it does not fit.
    const dangling = { ...STOCK, access: { ...STOCK.access, grants: [...STOCK.access.grants, { role: "owner", operations: ["*"] }] } };
    expect(applyAppChanges(dangling, [{ op: "rename", list: "roles", from: "reader", to: "owner" }]).tag).toBe("err");
    const twice = { ...STOCK, access: { ...STOCK.access, roles: [...STOCK.access.roles, { name: "buyer" }] } };
    expect(applyAppChanges(twice, [roleChange]).tag).toBe("err");
    expect(APP_CHANGES.changeText({ op: "edit", list: "roles", key: "reader", before: { name: "reader" }, after: { name: "reader", description: "New." } }, STOCK)).toBe('Change the role "reader".');
    expect(APP_CHANGES.changeText(roleChange, STOCK)).toBe('Rename the role "buyer" to "orderer", and each reference to it.');
    expect(APP_CHANGES.changeText({ op: "set", field: "keepDays", before: null, after: 30 }, STOCK)).toBe("Set the keepDays from nothing to 30.");
  });

  it("refuses a value that is not a change", () => {
    expect(isAppChange("set")).toBe(false);
    expect(isAppChange({ op: "add", list: "roles", after: 3, item: {} })).toBe(false);
    expect(isAppChange({ op: "rename", list: "grants", from: "a", to: "b" })).toBe(false);
    expect(isAppChange({ op: "set", field: "format", before: "app/1", after: "app/2" })).toBe(false);
    expect(isAppChange({ op: "set", field: "powers.", before: null, after: ["a"] })).toBe(false);
    expect(applyAppChanges(STOCK, [{ op: "drop" } as unknown as AppChange]).tag).toBe("err");
  });

  it("reads the empty manifest, and gives the words of each change", () => {
    expect(good(readAppDoc(emptyApp()))).toEqual(emptyApp());
    expect(readAppDoc({ ...STOCK, shapes: [STOCK.shapes[0], STOCK.shapes[0]] }).tag).toBe("err");
    expect(readAppDoc({ ...STOCK, format: "app/2" }).tag).toBe("err");
    const words = diffApps(STOCK, good(applyAppChanges(STOCK, [roleChange, { op: "set", field: "title", before: "Stock", after: "Parts" }]))).map((change) => APP_CHANGES.changeText(change, STOCK));
    // The diff gives no rename: a rename is a remove and an add, of the role and of its grant.
    expect(words).toEqual(['Set the title from "Stock" to "Parts".', 'Remove the role "buyer".', 'Add the role "orderer".', 'Remove the grant of the role "buyer".', 'Add the grant of the role "orderer".']);
  });

  it("sets, changes and removes the root field $schema, and the diff law holds for it", () => {
    const withSchema = { ...STOCK, $schema: "https://example.org/app-1.json" } as AppManifest;
    expect(checkApp(withSchema).ok).toBe(true);
    const there = diffApps(STOCK, withSchema);
    expect(there).toEqual([{ op: "set", field: "$schema", before: null, after: "https://example.org/app-1.json" }]);
    expect(good(applyAppChanges(STOCK, there))).toEqual(withSchema);
    const back = good(applyAppChanges(withSchema, diffApps(withSchema, STOCK)));
    expect(back).toEqual(STOCK);
    expect(Object.hasOwn(back, "$schema")).toBe(false);
    expect(APP_CHANGES.changeText(there[0]!, STOCK)).toBe('Set the $schema from nothing to "https://example.org/app-1.json".');
  });

  it("refuses a power line with the value null, because a set to null removes the line", () => {
    const nullLine = { ...STOCK, needs: { ...STOCK.needs, powers: { ...STOCK.needs.powers, teleport: null } } };
    const read = readAppDoc(nullLine);
    expect(read).toEqual({ tag: "err", error: [{ pointer: "/needs/powers/teleport", message: expect.stringContaining("null") }] });
    expect(() => diffApps(nullLine as unknown as AppManifest, STOCK)).toThrow(AppsError);
    // An unknown line with a value that is not null stays a single field.
    const otherLine = { ...STOCK, needs: { ...STOCK.needs, powers: { ...STOCK.needs.powers, teleport: ["parts"] } } } as unknown as AppManifest;
    expect(good(readAppDoc(otherLine))).toEqual(otherLine);
    expect(good(applyAppChanges(otherLine, diffApps(otherLine, STOCK)))).toEqual(STOCK);
  });

  it("gives a problem, and never an error, for a value that is not JSON or that RFC 8785 refuses", () => {
    const surrogate = { ...STOCK, identity: { ...STOCK.identity, title: "Stock \uD800" } };
    expect(good(readAppDoc(surrogate))).toEqual(surrogate);
    expect(good(applyAppChanges(STOCK, diffApps(STOCK, surrogate)))).toEqual(surrogate);
    expect(good(applyAppChanges(surrogate, [{ op: "set", field: "title", before: "Stock \uD800", after: "\uDC00" }])).identity.title).toBe("\uDC00");
    const cycle: Record<string, unknown> = { ...STOCK };
    cycle["self"] = cycle;
    const big = { ...STOCK, history: { keepDays: 30n } };
    for (const data of [cycle, big]) {
      expect(readAppDoc(data)).toEqual({ tag: "err", error: [{ pointer: "", message: expect.stringContaining("not JSON") }] });
      expect(applyAppChanges(data as unknown as AppManifest, []).tag).toBe("err");
      expect(() => diffApps(data as unknown as AppManifest, STOCK)).toThrow(AppsError);
    }
    const bigChange = { op: "set", field: "keepDays", before: null, after: 30n } as unknown as AppChange;
    expect(applyAppChanges(STOCK, [bigChange])).toEqual({ tag: "err", error: [{ pointer: "/changes/0/after", message: expect.stringContaining("bigint") }] });
  });

  it("refuses a diff of a manifest with a key two times, with the path of the item", () => {
    const twoR = { ...STOCK, access: { roles: [{ name: "r" }, { name: "r", description: "Two." }], grants: [] } };
    // Before the check, the diff gave a list of changes whose apply did not give the second manifest.
    let thrown: unknown;
    try {
      diffApps(STOCK, twoR);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(AppsError);
    expect(thrown).toMatchObject({ code: "INVALID_MANIFEST", problems: [{ code: "duplicate", pointer: "/access/roles/1" }] });
    expect(() => diffApps(twoR, STOCK)).toThrow(/first manifest/);
    expect(readAppDoc(twoR)).toEqual({ tag: "err", error: [{ pointer: "/access/roles/1", message: expect.stringContaining("two times") }] });
  });

  it("refuses a remove that its inverse cannot undo: a key two times, or an item with no key before it", () => {
    // Two roles named r: the remove takes the first one, and the inverse add finds the second one and does not fit.
    const twoR = { ...STOCK, access: { roles: [{ name: "r" }, { name: "r" }], grants: [] } };
    const removeR: AppChange = { op: "remove", list: "roles", after: null, item: { name: "r" } };
    expect(applyAppChanges(twoR, [removeR])).toEqual({ tag: "err", error: [{ pointer: "/changes/0", message: expect.stringContaining("comes two times") }] });
    // An item with no key before r: the remove read its place as the start, so the inverse put r back at the start.
    const noKey = { ...STOCK, access: { roles: [{ description: "No name." }, { name: "r" }], grants: [] } } as unknown as AppManifest;
    expect(applyAppChanges(noKey, [removeR])).toEqual({ tag: "err", error: [{ pointer: "/changes/0", message: expect.stringContaining("has no key") }] });
  });

  it("reads a change with the path of its first bad field", () => {
    expect(readAppChange({ op: "add", list: "roles", after: null, item: { name: "r" }, extra: 1 })).toEqual({ tag: "ok", value: { op: "add", list: "roles", after: null, item: { name: "r" } } });
    expect(readAppChange("set")).toMatchObject({ tag: "err", error: { path: [], expected: "record" } });
    expect(readAppChange({ op: "drop" })).toMatchObject({ tag: "err", error: { path: ["op"], expected: "op of a change" } });
    expect(readAppChange({ op: "edit", list: "roles", key: "r", before: {} })).toMatchObject({ tag: "err", error: { path: ["after"], found: "undefined" } });
    expect(readAppChange({ op: "rename", list: "roles", from: "a", to: "" })).toMatchObject({ tag: "err", error: { path: ["to"] } });
    const changes = [...diffApps(STOCK, { ...STOCK, identity: { ...STOCK.identity, title: "Parts" } }), { op: "set", field: "owner", before: "ann", after: "bo" }, { op: "edit", list: "roles", key: "reader", before: { name: "reader" }, after: { name: "reader", description: "New." } }];
    const bad = [...changes, { op: "add", list: "tables", after: null, item: {} }] as unknown as AppChange[];
    expect(applyAppChanges(STOCK, bad)).toEqual({ tag: "err", error: [{ pointer: "/changes/3/list", message: expect.stringContaining("The change 4 is not a change of an app") }] });
  });

  /** A manifest with `count` shapes, and a second one with a block moved to the end, and with a block removed and a block of new shapes. */
  const largePair = (count: number): { readonly a: AppManifest; readonly b: AppManifest; readonly block: number } => {
    const block = count / 200;
    const shapes = Array.from({ length: count }, (_, index): AppShape => ({ name: `s${index}`, kind: "list", version: 1 }));
    const a: AppManifest = { ...STOCK, shapes, operations: [], access: { roles: [], grants: [] }, needs: { powers: {}, apps: [] } };
    const [quarter, half] = [count / 4, count / 2];
    const moved = [...shapes.slice(0, quarter), ...shapes.slice(quarter + block, half), ...shapes.slice(half + block), ...shapes.slice(quarter, quarter + block)];
    const b: AppManifest = { ...a, shapes: [...moved, ...Array.from({ length: block }, (_, index): AppShape => ({ name: `new${index}`, kind: "list", version: 1 }))] };
    return { a, b, block };
  };

  // No bound on the wall clock: a table of 20001 by 20001 numbers needs some GiB, so it stops the worker. The time-out is only for a slow runner.
  it("gives the diff of two lists of 20000 items, with no table of n by m", { timeout: 120_000 }, () => {
    const { a, b, block } = largePair(20_000);
    const diff = diffApps(a, b);
    expect(diff.filter((change) => change.op === "remove")).toHaveLength(2 * block);
    expect(diff.filter((change) => change.op === "add")).toHaveLength(2 * block);
    // A seeded order of the keys has no long common run, so its diff has about 2 times 20000 changes.
    const random = fc.sample(fc.shuffledSubarray([...a.shapes], { minLength: a.shapes.length, maxLength: a.shapes.length }), { seed: SEEDS[0]!, numRuns: 1 })[0]!;
    const many = diffApps(a, { ...a, shapes: random });
    expect(many.filter((change) => change.op === "remove").length).toBe(many.filter((change) => change.op === "add").length);
    expect(many.length).toBeGreaterThan(a.shapes.length);
  });

  it("applies the diff of two lists of 2000 items", { timeout: 30_000 }, () => {
    const { a, b } = largePair(2_000);
    expect(good(applyAppChanges(a, diffApps(a, b)))).toEqual(b);
  });

  /** `count` operations, each with its name only. */
  const operationsOf = (count: number): AppOperation[] => Array.from({ length: count }, (_, index) => ({ name: `o${index}` }));
  const afterOf = (index: number): string | null => (index === 0 ? null : `o${index - 1}`);
  const withOperations = (operations: readonly AppOperation[]): AppManifest => ({ ...STOCK, operations, access: { roles: [], grants: [] }, needs: { powers: {}, apps: [] } });

  /** This function counts the reads of a name of an item in a call. The call gets a function that makes a list whose reads count. */
  const nameReads = (call: (counted: <T extends object>(items: readonly T[]) => T[]) => void): number => {
    let reads = 0;
    const counted = <T extends object>(items: readonly T[]): T[] =>
      items.map((item) => new Proxy(item, { get: (target, key, receiver): unknown => (key === "name" && reads++, Reflect.get(target, key, receiver)) }));
    call(counted);
    return reads;
  };

  // The apply works on a copy that `JSON.parse` makes, so the reads of the operations of that copy count.
  const applyReads = (manifest: AppManifest, changes: readonly AppChange[], want: AppManifest): number =>
    nameReads((counted) => {
      const parse = JSON.parse;
      const spy = vi.spyOn(JSON, "parse").mockImplementation((text, reviver) => {
        const value = parse(text, reviver) as { operations?: AppOperation[] };
        if (Array.isArray(value?.operations)) value.operations = counted(value.operations);
        return value;
      });
      let result: ReturnType<typeof APP_CHANGES.apply>;
      try {
        result = APP_CHANGES.apply(manifest, changes);
      } finally {
        spy.mockRestore();
      }
      expect(good(result).operations.length).toBe(want.operations.length);
    });

  /** The reads for a list of a length, for each kind of change of a list, and for a diff. */
  const READS: Readonly<Record<string, (count: number) => number>> = {
    // The edits start at the end: an edited item is a new copy, and its reads do not count.
    edit: (count) => applyReads(withOperations(operationsOf(count)), operationsOf(count).map((item): AppChange => ({ op: "edit", list: "operations", key: item.name, before: item, after: item })).reverse(), withOperations(operationsOf(count))),
    remove: (count) => applyReads(withOperations(operationsOf(count)), operationsOf(count).map((item, index): AppChange => ({ op: "remove", list: "operations", after: afterOf(index), item })).reverse(), withOperations([])),
    // The first half is there, and the adds bring the second half.
    add: (count) => applyReads(withOperations(operationsOf(count / 2)), operationsOf(count).map((item, index): AppChange => ({ op: "add", list: "operations", after: afterOf(index), item })).slice(count / 2), withOperations(operationsOf(count))),
    diff: (count) => nameReads((counted) => void diffApps(withOperations(counted(operationsOf(count))), withOperations(counted(operationsOf(count).reverse())))),
  };

  // The count is exact, so no clock is necessary. Each change that reads the name of each item gives a curve, not a line.
  it.each(Object.keys(READS))("reads the names of a list in a straight line from 100 to 10000 items: %s", { timeout: 60_000 }, (kind) => {
    const [small, middle, large] = [100, 1_000, 10_000].map((count) => READS[kind]!(count)) as [number, number, number];
    expect(small).toBeGreaterThan(0);
    expect((large - middle) / 9_000).toBe((middle - small) / 900);
  });

  it("finds a key two times at the end of a long list", () => {
    const { a } = largePair(2_000);
    const twice: AppManifest = { ...a, shapes: [...a.shapes, a.shapes[0]!] };
    expect(() => diffApps(twice, a)).toThrow(expect.objectContaining({ code: "INVALID_MANIFEST", problems: [expect.objectContaining({ code: "duplicate", pointer: "/shapes/2000" })] }));
    const roles = Array.from({ length: APP_LIST_LIMIT }, (_, index) => ({ name: `r${index}` }));
    roles[APP_LIST_LIMIT - 1] = { name: `r${APP_LIST_LIMIT - 2}` };
    expect(readAppDoc({ ...STOCK, access: { roles, grants: [] } })).toEqual({ tag: "err", error: [{ pointer: `/access/roles/${APP_LIST_LIMIT - 1}`, message: expect.stringContaining("two times") }] });
  });

  it("refuses a list or the power lines with more items than the limit, before the checks", () => {
    const shapes = Array.from({ length: APP_LIST_LIMIT + 1 }, (_, index): AppShape => ({ name: `s${index}`, kind: "list", version: 1 }));
    expect(readAppDoc({ ...STOCK, shapes })).toEqual({ tag: "err", error: [{ pointer: "/shapes", message: `This part has ${APP_LIST_LIMIT + 1} items. The limit is ${APP_LIST_LIMIT}.` }] });
    const roles = Array.from({ length: APP_LIST_LIMIT + 1 }, (_, index) => ({ name: `r${index}` }));
    expect(readAppDoc({ ...STOCK, access: { roles, grants: [] } })).toMatchObject({ tag: "err", error: [{ pointer: "/access/roles" }] });
    const powers = Object.fromEntries(Array.from({ length: APP_LIST_LIMIT + 1 }, (_, index) => [`p${index}`, []]));
    expect(readAppDoc({ ...STOCK, needs: { ...STOCK.needs, powers } })).toMatchObject({ tag: "err", error: [{ pointer: "/needs/powers" }] });
    // A list at the limit passes the size rule.
    expect(readAppDoc({ ...STOCK, access: { roles: roles.slice(0, APP_LIST_LIMIT), grants: [] } })).toMatchObject({ tag: "ok" });
  });

  /** `count` names of shapes. */
  const names = (count: number): string[] => Array.from({ length: count }, (_, index) => `n${index}`);

  it("refuses each list of names in an item with more names than the limit, with the pointer of the list", () => {
    const long = names(APP_LIST_LIMIT + 1);
    const [shape, operation] = [STOCK.shapes[0]!, STOCK.operations[0]!];
    const fields = long.map((name) => ({ name, type: "text" as const }));
    const cases: [AppManifest, string][] = [
      [{ ...STOCK, operations: [{ ...operation, reads: long }] }, "/operations/0/reads"],
      [{ ...STOCK, operations: [{ ...operation, writes: long }] }, "/operations/0/writes"],
      [{ ...STOCK, shapes: [{ ...shape, fields }] }, "/shapes/0/fields"],
      [{ ...STOCK, access: { ...STOCK.access, grants: [{ role: "buyer", operations: long }] } }, "/access/grants/0/operations"],
      [{ ...STOCK, needs: { ...STOCK.needs, powers: { pages: long } } }, "/needs/powers/pages"],
    ];
    for (const [manifest, pointer] of cases) expect(readAppDoc(manifest)).toEqual({ tag: "err", error: [{ pointer, message: `This part has ${APP_LIST_LIMIT + 1} items. The limit is ${APP_LIST_LIMIT}.` }] });
    expect(readAppDoc({ ...STOCK, operations: [{ ...operation, reads: names(APP_LIST_LIMIT) }] }).tag).toBe("ok");
  });

  it("refuses a manifest with more values than the limit, also when each list is below its limit", () => {
    const operations = (count: number): AppOperation[] => Array.from({ length: count }, (_, index) => ({ name: `o${index}`, reads: names(APP_LIST_LIMIT) }));
    expect(readAppDoc({ ...STOCK, operations: operations(19) }).tag).toBe("ok");
    expect(readAppDoc({ ...STOCK, operations: operations(20) })).toEqual({ tag: "err", error: [{ pointer: "", message: `The manifest has more than ${APP_VALUE_LIMIT} values.` }] });
    // A deep value on a line of an unknown power counts too.
    let deep: unknown = "parts";
    for (let depth = 0; depth < 1_500; depth++) deep = [deep, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
    expect(readAppDoc({ ...STOCK, needs: { ...STOCK.needs, powers: { teleport: deep } } })).toMatchObject({ tag: "err", error: [{ pointer: "" }] });
  });

  it("refuses more changes than the limit, and applies renames at the limit to a shape in a long list of names", { timeout: 60_000 }, () => {
    // Each rename reads each reference, so the two limits together bound the time of one call.
    const reads = ["parts", ...names(APP_LIST_LIMIT - 1)];
    const wide: AppManifest = { ...STOCK, operations: [{ name: "o", reads }], needs: { powers: {}, apps: [] }, access: { roles: [{ name: "buyer" }], grants: [] } };
    expect(readAppDoc(wide).tag).toBe("ok");
    const renames = (count: number): AppChange[] => Array.from({ length: count }, (_, index) => ({ op: "rename", list: "shapes", from: index === 0 ? "parts" : `p${index - 1}`, to: `p${index}` }));
    const renamed = good(applyAppChanges(wide, renames(APP_CHANGE_LIMIT)));
    expect(renamed.operations[0]!.reads).toEqual([`p${APP_CHANGE_LIMIT - 1}`, ...names(APP_LIST_LIMIT - 1)]);
    expect(applyAppChanges(STOCK, renames(APP_CHANGE_LIMIT + 1))).toEqual({ tag: "err", error: [{ pointer: "/changes", message: `The list has ${APP_CHANGE_LIMIT + 1} changes. The limit is ${APP_CHANGE_LIMIT}.` }] });
    expect(APP_CHANGES.apply(STOCK, renames(APP_CHANGE_LIMIT + 1))).toEqual({ tag: "err", error: [{ pointer: "/changes", message: `The list has too many renames. The limit is ${APP_CHANGE_LIMIT}.` }] });
  });

  it("refuses changes with more values than two manifests, before the apply", () => {
    // The adds do not fit, so a later check would give the pointer /changes/1. The size comes first.
    const add: AppChange = { op: "add", list: "operations", after: null, item: { name: "big", reads: names(APP_LIST_LIMIT) } };
    expect(applyAppChanges(STOCK, Array.from({ length: 50 }, () => add))).toEqual({ tag: "err", error: [{ pointer: "/changes", message: `The changes have more than ${2 * APP_VALUE_LIMIT} values.` }] });
    expect(applyAppChanges(STOCK, [add, add])).toMatchObject({ tag: "err", error: [{ pointer: "/changes/1" }] });
  });

  it("(b) and (d) hold in the algebra for manifests whose diff has more changes than one call accepts", () => {
    const large = (prefix: string): AppManifest => ({ ...STOCK, shapes: Array.from({ length: APP_LIST_LIMIT }, (_, index) => ({ name: `${prefix}${index}`, kind: "list", version: 1 })), operations: Array.from({ length: APP_LIST_LIMIT }, (_, index) => ({ name: `${prefix}${index}` })) });
    const [one, two] = [large("a"), large("b")];
    const diff = diffApps(one, two);
    expect(diff.length).toBeGreaterThan(APP_CHANGE_LIMIT);
    expect(applyAppChanges(one, diff)).toMatchObject({ tag: "err", error: [{ pointer: "/changes" }] });
    const versions = [{ version: 1, changes: firstChanges(ALGEBRA, one) }, { version: 2, changes: diff }];
    expect(good(replayAt(ALGEBRA, versions, 1))).toEqual(one);
    expect(good(replayAt(ALGEBRA, versions, 2))).toEqual(two);
  });

  it("gives one problem at once for a shape with the version 100000000", () => {
    const shapes = (version: number): AppShape[] => [{ ...STOCK.shapes[0]!, version }, ...STOCK.shapes.slice(1)];
    expect(readAppDoc({ ...STOCK, shapes: shapes(100_000_000) })).toEqual({ tag: "err", error: [{ pointer: "/shapes/0/version", message: expect.stringContaining(`${SHAPE_VERSION_LIMIT} or less`) }] });
    expect(readAppDoc({ ...STOCK, shapes: shapes(SHAPE_VERSION_LIMIT) }).tag).toBe("ok");
  });
});
