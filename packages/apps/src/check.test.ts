/**
 * The tests of the checks of `app/1`. The unit tests give one manifest for each problem, and hold the path of the bad
 * field. The property tests generate manifests and graphs of dependencies. Their seeds come from `rigor-generators`,
 * so each run checks the same cases.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { checkRelations, invariant } from "@mark1russell7/rigor-testkit/metamorphic";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkApp, describeApp, type AppNode } from "./check.js";
import { APP_RIGHTS } from "./families.js";
import { POWERS, powersOfShape } from "./powers.js";
import { FIELD_TYPES, SHAPE_KINDS } from "./schema.js";
import type { AppCheck, AppField, AppManifest, AppShape } from "./types.js";

/** The number of runs of each property. */
const RUNS = 200;
/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`apps: ${name}`), numRuns: RUNS });

/** A manifest with no problem: two shapes, two operations, one role and one dependency. */
const NOTES: AppManifest = {
  format: "app/1",
  identity: { name: "notes", title: "Notes", owner: "someone", version: "1.2.0" },
  shapes: [
    { name: "note", kind: "table", version: 2, stored: true, fields: [{ name: "text", type: "text" }, { name: "tag", type: "link", to: "tag" }, { name: "state", type: "choice", cases: ["open", "done"] }] },
    { name: "tag", kind: "set", version: 1, stored: true },
  ],
  operations: [
    { name: "notes.add", input: "note", output: "note", writes: ["note"], errors: ["too-long"] },
    { name: "notes.moveV1", reads: ["note"], writes: ["note"] },
  ],
  access: { roles: [{ name: "owner" }, { name: "reader" }], grants: [{ role: "owner", operations: ["*"] }] },
  needs: { powers: ["pages", "search", "versions"], apps: [{ name: "tags", version: "^1.0.0" }] },
  history: { keepDays: null },
  lifecycle: { install: "notes.add", upgrades: [{ shape: "note", from: 1, to: 2, step: "notes.moveV1" }], remove: "archive" },
};

/** The app `tags`, with no dependency. */
const TAGS: AppNode = { identity: { name: "tags" }, needs: { apps: [] } };

/** This function gives a copy of `NOTES` with a change. */
const notesWith = (change: (copy: Record<string, any>) => void): unknown => {
  const copy = JSON.parse(JSON.stringify(NOTES)) as Record<string, any>;
  change(copy);
  return copy;
};

/** This function gives the code and the JSON Pointer of each problem. */
const found = (result: AppCheck): string[] => result.problems.map((problem) => `${problem.code} ${problem.pointer}`);

describe("checkApp: one problem at a time", () => {
  it("accepts a manifest with no problem", () => {
    expect(checkApp(NOTES, { apps: [TAGS] })).toEqual({ ok: true, problems: [] });
  });

  it("gives each problem of the schema with the path of its field, and stops there", () => {
    const result = checkApp(notesWith((copy) => {
      copy["identity"].name = "Notes";
      delete copy["history"];
      copy["shapes"][0].kind = "cube";
    }));
    expect(result.ok).toBe(false);
    expect(found(result)).toEqual(expect.arrayContaining(["schema /identity/name", "schema /history", "schema /shapes/0/kind"]));
    expect(result.problems.every((problem) => problem.code === "schema")).toBe(true);
    expect(found(checkApp("a text"))).toEqual(["schema "]);
  });

  it("finds a name that comes two times", () => {
    const result = checkApp(notesWith((copy) => copy["shapes"].push({ name: "tag", kind: "value", version: 1 })), { apps: [TAGS] });
    expect(found(result)).toEqual(["duplicate /shapes/2/name"]);
    expect(found(checkApp(notesWith((copy) => copy["needs"].powers.push("pages")), { apps: [TAGS] }))).toEqual(["duplicate /needs/powers/3"]);
    expect(found(checkApp(notesWith((copy) => copy["shapes"][0].fields.push({ name: "text", type: "number" })), { apps: [TAGS] }))).toEqual([
      "duplicate /shapes/0/fields/3/name",
    ]);
  });

  it("finds each name that resolves to nothing", () => {
    const result = checkApp(
      notesWith((copy) => {
        copy["shapes"][0].fields[1].to = "label";
        copy["operations"][0].input = "draft";
        copy["operations"][1].writes = ["note", "page"];
        copy["access"].grants.push({ role: "admin", operations: ["notes.delete"] });
        copy["lifecycle"].install = "notes.setup";
        copy["lifecycle"].upgrades[0].step = "notes.move";
      }),
      { apps: [TAGS] },
    );
    expect(found(result)).toEqual([
      "unknown-shape /shapes/0/fields/1/to",
      "unknown-shape /operations/0/input",
      "unknown-shape /operations/1/writes/1",
      "unknown-role /access/grants/1/role",
      "unknown-operation /access/grants/1/operations/0",
      "unknown-operation /lifecycle/install",
      "unknown-operation /lifecycle/upgrades/0/step",
    ]);
  });

  it("finds a field with a key that its type does not use, or with no key that its type needs", () => {
    const result = checkApp(
      notesWith((copy) => {
        copy["shapes"][0].fields[0].to = "tag";
        delete copy["shapes"][0].fields[1].to;
        delete copy["shapes"][0].fields[2].cases;
        copy["shapes"][0].fields.push({ name: "size", type: "number", cases: ["a"] });
      }),
      { apps: [TAGS] },
    );
    expect(found(result)).toEqual(["field-type /shapes/0/fields/0/to", "field-type /shapes/0/fields/1", "field-type /shapes/0/fields/2", "field-type /shapes/0/fields/3/cases"]);
  });

  it("finds a need that is not a known power, and a power that no shape can have", () => {
    const result = checkApp(notesWith((copy) => (copy["needs"].powers = ["pages", "schedules", "teleport", "events", "files"])), { apps: [TAGS] });
    expect(found(result)).toEqual([
      "unknown-power /needs/powers/1",
      "unknown-power /needs/powers/2",
      "power-without-shape /needs/powers/3",
      "power-without-shape /needs/powers/4",
    ]);
    expect(result.problems[0]!.message).toContain("waits for a second app");
    expect(result.problems[1]!.message).not.toContain("waits");
  });

  it("finds a right that no family has, and a right that comes two times", () => {
    const withRights = (...rights: string[]): AppCheck => checkApp(notesWith((copy) => (copy["needs"].rights = rights)), { apps: [TAGS] });
    expect(withRights("tables.read", "pages.read")).toEqual({ ok: true, problems: [] });
    const result = withRights("tables.read", "tables.fly", "events.read", "tables.read");
    expect(found(result)).toEqual(["duplicate /needs/rights/3", "unknown-right /needs/rights/1", "unknown-right /needs/rights/2"]);
    expect(result.problems[1]!.message).not.toContain("no procedure yet");
    expect(result.problems[2]!.message).toContain('The family "events" has no procedure yet.');
    expect(found(withRights("*"))).toEqual(["schema /needs/rights/0"]);
  });

  it("finds a missing upgrade step, a step that skips a version, a step past its shape and a second step", () => {
    const missing = checkApp(notesWith((copy) => (copy["shapes"][0].version = 3)), { apps: [TAGS] });
    expect(found(missing)).toEqual(["missing-upgrade /shapes/0/version"]);
    const bad = checkApp(
      notesWith((copy) => {
        copy["lifecycle"].upgrades.push({ shape: "note", from: 2, to: 4, step: "notes.moveV1" });
        copy["lifecycle"].upgrades.push({ shape: "tag", from: 1, to: 2, step: "notes.moveV1" });
        copy["lifecycle"].upgrades.push({ shape: "note", from: 1, to: 2, step: "notes.moveV1" });
      }),
      { apps: [TAGS] },
    );
    expect(found(bad)).toEqual(["bad-upgrade /lifecycle/upgrades/1/to", "bad-upgrade /lifecycle/upgrades/2/to", "duplicate /lifecycle/upgrades/3"]);
  });

  it("finds a dependency on an unknown app, on the app itself, and on a cycle", () => {
    expect(found(checkApp(NOTES))).toEqual(["unknown-app /needs/apps/0/name"]);
    expect(found(checkApp(notesWith((copy) => copy["needs"].apps.push({ name: "notes", version: "*" })), { apps: [TAGS] }))).toEqual(["cycle /needs/apps/1/name"]);
    const labels: AppNode = { identity: { name: "labels" }, needs: { apps: [{ name: "notes" }] } };
    const tags: AppNode = { identity: { name: "tags" }, needs: { apps: [{ name: "labels" }] } };
    const result = checkApp(NOTES, { apps: [tags, labels] });
    expect(found(result)).toEqual(["cycle /needs/apps/0/name"]);
    expect(result.problems[0]!.message).toContain("notes → tags → labels → notes");
  });

  it("ignores another app with the name of the checked app", () => {
    const old: AppNode = { identity: { name: "notes" }, needs: { apps: [{ name: "notes" }] } };
    expect(checkApp(NOTES, { apps: [TAGS, old] }).ok).toBe(true);
  });
});

describe("describeApp", () => {
  it("gives the names, the counts, the powers that each shape can have and the operations that no grant lets a role call", () => {
    const description = describeApp({ ...NOTES, access: { roles: [{ name: "owner" }], grants: [{ role: "owner", operations: ["notes.add"] }] } });
    expect(description).toMatchObject({ name: "notes", version: "1.2.0", roles: ["owner"], apps: ["tags"], ungranted: ["notes.moveV1"], keepDays: null, upgrades: 1 });
    expect(description.shapes[0]).toEqual({ name: "note", kind: "table", version: 2, stored: true, fields: 3, canHave: ["pages", "versions", "sync", "search", "comments"] });
    expect(describeApp(NOTES).ungranted).toEqual([]);
    expect(description.rights).toEqual([]);
    expect(describeApp({ ...NOTES, needs: { ...NOTES.needs, rights: ["tables.read"] } }).rights).toEqual(["tables.read"]);
  });

  it("gives no versions to a shape that only grows, and files only to bytes", () => {
    expect(powersOfShape({ name: "log", kind: "stream", version: 1 })).toEqual(["pages", "events", "sync", "notifications"]);
    expect(powersOfShape({ name: "scan", kind: "record", version: 1, fields: [{ name: "image", type: "bytes" }] })).toContain("files");
    expect(powersOfShape({ name: "count", kind: "value", version: 1 })).not.toContain("files");
  });
});

// =============================================================================
// Generators
// =============================================================================

const nameArb = fc.stringMatching(/^[a-z][a-z0-9]{0,6}$/);

/** A manifest with no problem, made by construction. It has no dependency. */
const manifestArb: fc.Arbitrary<AppManifest> = fc
  .record({
    shapeNames: fc.uniqueArray(nameArb, { minLength: 1, maxLength: 5 }),
    operationNames: fc.uniqueArray(nameArb.map((name) => `app.${name}`), { minLength: 1, maxLength: 5 }),
    roleNames: fc.uniqueArray(nameArb, { minLength: 1, maxLength: 3 }),
    appName: fc.stringMatching(/^[a-z][a-z0-9-]{0,10}$/),
    keepDays: fc.option(fc.integer({ min: 1, max: 3650 }), { nil: null }),
  })
  .chain(({ shapeNames, operationNames, roleNames, appName, keepDays }) => {
    const pick = <T>(items: readonly T[]) => fc.constantFrom(...items);
    const fieldArb = (name: string): fc.Arbitrary<AppField> =>
      pick(FIELD_TYPES).chain((type): fc.Arbitrary<AppField> => {
        if (type === "link") return pick(shapeNames).map((to) => ({ name, type, to }));
        if (type === "choice") return fc.uniqueArray(nameArb, { minLength: 1, maxLength: 3 }).map((cases) => ({ name, type, cases }));
        return fc.boolean().map((optional) => (optional ? { name, type, optional } : { name, type }));
      });
    const shapeArb = (name: string): fc.Arbitrary<AppShape> =>
      fc
        .record({
          kind: pick(SHAPE_KINDS),
          version: fc.integer({ min: 1, max: 4 }),
          stored: fc.boolean(),
          fieldNames: fc.uniqueArray(nameArb, { maxLength: 4 }),
        })
        .chain(({ kind, version, stored, fieldNames }) =>
          fc.tuple(...fieldNames.map(fieldArb)).map((fields) => ({ name, kind, version, stored, fields })),
        );
    const operationArb = (name: string) =>
      fc
        .record({
          input: fc.option(pick(shapeNames), { nil: undefined }),
          reads: fc.subarray(shapeNames),
          writes: fc.subarray(shapeNames),
        })
        .map(({ input, reads, writes }) => (input === undefined ? { name, reads, writes } : { name, input, reads, writes }));
    const grantArb = fc.record({ role: pick(roleNames), operations: fc.oneof(fc.constant(["*"]), fc.subarray(operationNames, { minLength: 1 })) });
    return fc
      .record({
        shapes: fc.tuple(...shapeNames.map(shapeArb)),
        operations: fc.tuple(...operationNames.map(operationArb)),
        grants: fc.array(grantArb, { maxLength: 3 }),
        step: pick(operationNames),
        install: fc.option(pick(operationNames), { nil: undefined }),
        wanted: fc.subarray(POWERS.map((power) => power.name)),
        rights: fc.option(fc.subarray([...APP_RIGHTS]), { nil: undefined }),
      })
      .map(({ shapes, operations, grants, step, install, wanted, rights }): AppManifest => {
        const upgrades = shapes.flatMap((shape) =>
          shape.stored ? Array.from({ length: shape.version - 1 }, (_, index) => ({ shape: shape.name, from: index + 1, to: index + 2, step })) : [],
        );
        const powers = wanted.filter((name) => shapes.some((shape) => powersOfShape(shape).includes(name)));
        return {
          format: "app/1",
          identity: { name: appName, title: `The app ${appName}`, owner: "someone", version: "0.1.0" },
          shapes,
          operations,
          access: { roles: roleNames.map((name) => ({ name })), grants },
          needs: rights === undefined ? { powers, apps: [] } : { powers, apps: [], rights },
          history: { keepDays },
          lifecycle: install === undefined ? { upgrades, remove: "archive" } : { install, upgrades, remove: "archive" },
        };
      });
  });

/** A graph of dependencies between 1 to 7 apps. A node can need itself. */
const graphArb = fc
  .integer({ min: 1, max: 7 })
  .chain((count) => fc.array(fc.subarray(Array.from({ length: count }, (_, index) => index)), { minLength: count, maxLength: count }));

/** This function gives the nodes of the apps of a graph: the app `a<i>` needs the app `a<j>` for each `j` of `edges[i]`. */
const nodesOf = (edges: readonly (readonly number[])[]): AppNode[] =>
  edges.map((targets, index) => ({ identity: { name: `a${index}` }, needs: { apps: targets.map((target) => ({ name: `a${target}` })) } }));

/** A manifest of `app/1` for a node of a graph. */
const manifestOf = (node: AppNode): AppManifest => ({
  ...NOTES,
  identity: { ...NOTES.identity, name: node.identity.name },
  needs: { powers: [], apps: node.needs.apps.map((app) => ({ name: app.name, version: "*" })) },
});

/** The oracle: the node `start` is on a cycle when a walk of one edge or more from it comes back to it. */
const onCycle = (edges: readonly (readonly number[])[], start: number): boolean => {
  const seen = new Set<number>();
  const stack = [...edges[start]!];
  while (stack.length > 0) {
    const node = stack.pop()!;
    if (node === start) return true;
    if (seen.has(node)) continue;
    seen.add(node);
    stack.push(...edges[node]!);
  }
  return false;
};

describe("checkApp: properties", () => {
  it("accepts each generated manifest, and accepts it again after a round trip through JSON and a new order of shapes", () => {
    fc.assert(
      fc.property(manifestArb, (manifest) => {
        expect(checkApp(manifest)).toEqual({ ok: true, problems: [] });
      }),
      params("valid"),
    );
    checkRelations(
      (manifest: AppManifest) => checkApp(manifest),
      [
        invariant<AppManifest, AppCheck, null>("a round trip through JSON", { param: fc.constant(null), change: (manifest) => JSON.parse(JSON.stringify(manifest)) as AppManifest }),
        invariant<AppManifest, AppCheck, null>("the shapes in the reverse order", { param: fc.constant(null), change: (manifest) => ({ ...manifest, shapes: [...manifest.shapes].reverse() }) }),
      ],
      manifestArb,
      { numRuns: RUNS, parameters: { seed: seedOf("apps: relations") } },
    );
  });

  it("finds a cycle each time an app is on one, and only then", () => {
    fc.assert(
      fc.property(graphArb, (edges) => {
        const nodes = nodesOf(edges);
        nodes.forEach((node, index) => {
          const result = checkApp(manifestOf(node), { apps: nodes });
          const cycles = result.problems.filter((problem) => problem.code === "cycle");
          expect(cycles.length > 0).toBe(onCycle(edges, index));
          expect(result.problems.filter((problem) => problem.code !== "cycle")).toEqual([]);
          for (const cycle of cycles) expect(cycle.path.slice(0, 2)).toEqual(["needs", "apps"]);
        });
      }),
      params("cycles"),
    );
  });

  it("finds a planted ring of 1 to 6 apps from each app of the ring, with more random edges", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 6 }).chain((size) => fc.tuple(fc.constant(size), fc.array(fc.tuple(fc.nat(size + 2), fc.nat(size + 2)), { maxLength: 6 }))),
        ([size, extra]) => {
          const count = size + 3;
          const edges: number[][] = Array.from({ length: count }, () => []);
          for (let index = 0; index < size; index += 1) edges[index]!.push((index + 1) % size);
          for (const [from, to] of extra) if (!edges[from]!.includes(to)) edges[from]!.push(to);
          const nodes = nodesOf(edges);
          for (let index = 0; index < size; index += 1) {
            const result = checkApp(manifestOf(nodes[index]!), { apps: nodes });
            expect(result.problems.some((problem) => problem.code === "cycle")).toBe(true);
          }
        },
      ),
      params("rings"),
    );
  });
});
