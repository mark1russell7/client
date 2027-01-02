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
import { POWERS, POWER_NAMES, WAITING_POWERS, powersOfShape } from "./powers.js";
import { FIELD_TYPES, SHAPE_KINDS, SHAPE_VERSION_LIMIT } from "./schema.js";
import type { AppCheck, AppField, AppManifest, AppPowers, AppShape, PowerName, ShapeKind } from "./types.js";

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
  needs: { powers: { pages: ["note"], search: ["note"], versions: ["note", "tag"] }, apps: [{ name: "tags", version: "^1.0.0" }] },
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
    expect(found(checkApp(notesWith((copy) => copy["needs"].powers.versions.push("note")), { apps: [TAGS] }))).toEqual(["duplicate /needs/powers/versions/2"]);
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
        copy["needs"].powers.pages = ["draft"];
        copy["needs"].powers.schedules = ["notes.digest"];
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
      "unknown-shape /needs/powers/pages/0",
      "unknown-operation /needs/powers/schedules/0",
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

  it("finds a line that is not a known power, and a shape that cannot have the power of its line", () => {
    const result = checkApp(notesWith((copy) => (copy["needs"].powers = { pages: ["note"], exchange: ["note"], teleport: 5, events: ["note"], files: ["tag"] })), { apps: [TAGS] });
    expect(found(result)).toEqual([
      "unknown-power /needs/powers/exchange",
      "unknown-power /needs/powers/teleport",
      "wrong-shape /needs/powers/events/0",
      "wrong-shape /needs/powers/files/0",
    ]);
    expect(result.problems[0]!.message).toContain("waits for its first app");
    expect(result.problems[1]!.message).not.toContain("waits");
  });

  it("finds a right that no family has, and a right that comes two times", () => {
    const withRights = (...rights: string[]): AppCheck => checkApp(notesWith((copy) => (copy["needs"].rights = rights)), { apps: [TAGS] });
    expect(withRights("tables.read", "pages.read")).toEqual({ ok: true, problems: [] });
    const result = withRights("tables.read", "tables.fly", "events.read", "tables.read");
    expect(found(result)).toEqual(["duplicate /needs/rights/3", "unknown-right /needs/rights/1", "unknown-right /needs/rights/2"]);
    expect(result.problems[1]!.message).not.toContain("not open to an app");
    expect(result.problems[2]!.message).toContain('The family "events" is not open to an app.');
    expect(found(withRights("*"))).toEqual(["schema /needs/rights/0"]);
  });

  it("refuses a line with no name, and the powers as a list", () => {
    expect(found(checkApp(notesWith((copy) => (copy["needs"].powers.pages = [])), { apps: [TAGS] }))).toEqual(["schema /needs/powers/pages"]);
    expect(found(checkApp(notesWith((copy) => (copy["needs"].powers = ["pages"])), { apps: [TAGS] }))).toEqual(["schema /needs/powers"]);
  });

  it("gives one problem for each stored shape with missing steps, and names the first missing step", () => {
    const missing = (version: number, steps: readonly number[]) =>
      checkApp(
        notesWith((copy) => {
          copy["shapes"][0].version = version;
          copy["shapes"][1].version = 2;
          copy["lifecycle"].upgrades = steps.map((from) => ({ shape: "note", from, to: from + 1, step: "notes.moveV1" }));
        }),
        { apps: [TAGS] },
      ).problems.map((problem) => `${problem.code} ${problem.pointer} ${/from the version .*$/.exec(problem.message)?.[0]}`);
    const tag = "missing-upgrade /shapes/1/version from the version 1 to 2.";
    expect(missing(SHAPE_VERSION_LIMIT, [])).toEqual(["missing-upgrade /shapes/0/version from the version 1 to 2.", tag]);
    expect(missing(5, [4, 1, 3])).toEqual(["missing-upgrade /shapes/0/version from the version 2 to 3.", tag]);
    expect(missing(5, [4, 2, 1, 3])).toEqual([tag]);
    expect(checkApp(notesWith((copy) => (copy["shapes"][0].version = 100_000_000)), { apps: [TAGS] }).problems.map((problem) => `${problem.code} ${problem.pointer}`)).toEqual(["schema /shapes/0/version"]);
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

/** An app with one workflow on a schedule. It has no page and no stored shape. */
const DIGEST: AppManifest = {
  format: "app/1",
  identity: { name: "digest", title: "Daily digest", owner: "someone", version: "0.1.0" },
  shapes: [{ name: "summary", kind: "record", version: 1, fields: [{ name: "text", type: "text" }] }],
  operations: [{ name: "digest.run", output: "summary", errors: ["no-network"] }],
  access: { roles: [{ name: "owner" }], grants: [{ role: "owner", operations: ["digest.run"] }] },
  needs: { powers: { schedules: ["digest.run"] }, apps: [] },
  history: { keepDays: 30 },
  lifecycle: { upgrades: [], remove: "archive" },
};

describe("checkApp: the seven parts", () => {
  it("accepts an app with one workflow and no page", () => {
    expect(checkApp(DIGEST)).toEqual({ ok: true, problems: [] });
  });

  it("accepts an app with one tool that an agent calls, and no power", () => {
    expect(checkApp({ ...DIGEST, needs: { powers: {}, apps: [] } })).toEqual({ ok: true, problems: [] });
  });

  it.each(["identity", "shapes", "operations", "access", "needs", "history", "lifecycle"])("refuses an app with no %s", (part) => {
    const { [part]: _, ...rest } = DIGEST as unknown as Record<string, unknown>;
    expect(found(checkApp(rest))).toEqual([`schema /${part}`]);
  });

  it("refuses a lifecycle with no rule for the data of a removed app", () => {
    expect(found(checkApp({ ...DIGEST, lifecycle: { upgrades: [] } }))).toEqual(["schema /lifecycle/remove"]);
  });
});

/** An app with one shape of each kind. The shape `record` has a text and bytes, and the other shapes have no field. */
const EACH_KIND: AppManifest = {
  ...DIGEST,
  shapes: SHAPE_KINDS.map((kind): AppShape => ({ name: kind, kind, version: 1, ...(kind === "record" ? { fields: [{ name: "text", type: "text" }, { name: "scan", type: "bytes" }] } : {}) })),
  operations: [{ name: "digest.run" }],
};

/** The shapes of `EACH_KIND` that can have each power. */
const WITH_ID: readonly ShapeKind[] = ["record", "table", "tree", "graph", "document", "file"];
const LINES: Readonly<Record<Exclude<PowerName, "schedules">, readonly ShapeKind[]>> = {
  pages: SHAPE_KINDS,
  versions: ["value", "record", "list", "set", "table", "tree", "graph", "grid", "series", "document", "file"],
  events: ["stream", "event"],
  sync: SHAPE_KINDS,
  search: ["record", "document"],
  notifications: ["stream", "event"],
  files: ["record", "file"],
  comments: WITH_ID,
  presence: WITH_ID,
};

describe("checkApp: the line of each power", () => {
  const check = (powers: AppPowers): AppCheck => checkApp({ ...EACH_KIND, needs: { powers, apps: [] } });

  it("has ten lines, and import and export waits", () => {
    expect([...POWER_NAMES].sort()).toEqual([...Object.keys(LINES), "schedules"].sort());
    expect(WAITING_POWERS).toEqual(["exchange"]);
  });

  it.each(Object.entries(LINES))("%s: accepts each shape that can have the power, and refuses each other shape", (power, kinds) => {
    for (const kind of SHAPE_KINDS) {
      expect(found(check({ [power]: [kind] })), kind).toEqual(kinds.includes(kind) ? [] : [`wrong-shape /needs/powers/${power}/0`]);
    }
  });

  it("schedules: accepts an operation, and refuses the name of a shape", () => {
    expect(found(check({ schedules: ["digest.run"] }))).toEqual([]);
    expect(found(check({ schedules: ["table"] }))).toEqual(["unknown-operation /needs/powers/schedules/0"]);
    expect(found(check({ schedules: ["digest.run", "digest.run"] }))).toEqual(["duplicate /needs/powers/schedules/1"]);
  });

  it("refuses versions of a stream next to versions of a table, with a problem that names the field", () => {
    expect(check({ versions: ["table", "stream"] }).problems).toEqual([
      {
        code: "wrong-shape",
        path: ["needs", "powers", "versions", 1],
        pointer: "/needs/powers/versions/1",
        message: 'The shape "stream" of the kind "stream" cannot have the power "versions". The power needs a diff and an apply.',
      },
    ]);
  });
});

describe("describeApp", () => {
  it("gives the names, the counts, the powers that each shape can have and the operations that no grant lets a role call", () => {
    const description = describeApp({ ...NOTES, access: { roles: [{ name: "owner" }], grants: [{ role: "owner", operations: ["notes.add"] }] } });
    expect(description).toMatchObject({ name: "notes", version: "1.2.0", roles: ["owner"], apps: ["tags"], ungranted: ["notes.moveV1"], keepDays: null, upgrades: 1 });
    expect(description.shapes[0]).toEqual({ name: "note", kind: "table", version: 2, stored: true, fields: 3, canHave: ["pages", "versions", "sync", "search", "comments", "presence"], has: ["pages", "versions", "search"] });
    expect(description).toMatchObject({ powers: ["pages", "search", "versions"], scheduled: [] });
    expect(describeApp(NOTES).ungranted).toEqual([]);
    expect(description.rights).toEqual([]);
    expect(describeApp({ ...NOTES, needs: { ...NOTES.needs, rights: ["tables.read"] } }).rights).toEqual(["tables.read"]);
    expect(describeApp(DIGEST)).toMatchObject({ powers: ["schedules"], scheduled: ["digest.run"] });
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
        // A name list for each power. The map keeps the names that fit the power.
        wanted: fc.tuple(...POWERS.map((power) => fc.subarray<string>(power.names === "operations" ? operationNames : shapeNames))),
        rights: fc.option(fc.subarray([...APP_RIGHTS]), { nil: undefined }),
      })
      .map(({ shapes, operations, grants, step, install, wanted, rights }): AppManifest => {
        const upgrades = shapes.flatMap((shape) =>
          shape.stored ? Array.from({ length: shape.version - 1 }, (_, index) => ({ shape: shape.name, from: index + 1, to: index + 2, step })) : [],
        );
        const lines = POWERS.map((power, index): [PowerName, string[]] => [
          power.name,
          wanted[index]!.filter((name) => power.names === "operations" || shapes.some((shape) => shape.name === name && powersOfShape(shape).includes(power.name))),
        ]);
        const powers: AppPowers = Object.fromEntries(lines.filter(([, line]) => line.length > 0));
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
  needs: { powers: {}, apps: node.needs.apps.map((app) => ({ name: app.name, version: "*" })) },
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

  it("accepts each generated manifest with one power line less, so no power is a must", () => {
    const pages = { withPage: 0 };
    fc.assert(
      fc.property(manifestArb, fc.constantFrom(...POWER_NAMES), (manifest, power) => {
        const { [power]: line, ...powers } = manifest.needs.powers;
        if (power === "pages" && line !== undefined) pages.withPage += 1;
        expect(checkApp({ ...manifest, needs: { ...manifest.needs, powers } })).toEqual({ ok: true, problems: [] });
      }),
      params("no power is a must"),
    );
    expect(pages.withPage).toBeGreaterThan(0);
  });

  it("refuses versions of each stream and each event, and only of them, at the index of the shape", () => {
    fc.assert(
      fc.property(manifestArb, (manifest) => {
        const versions = manifest.shapes.map((shape) => shape.name);
        const result = checkApp({ ...manifest, needs: { ...manifest.needs, powers: { versions } } });
        const expected = manifest.shapes.flatMap((shape, index) => (shape.kind === "stream" || shape.kind === "event" ? [`wrong-shape /needs/powers/versions/${index}`] : []));
        expect(found(result)).toEqual(expected);
      }),
      params("versions follow the shape"),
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
