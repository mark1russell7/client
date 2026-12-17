/**
 * The tests of the reader of `artifact.json`. Each sample is made up. The gate: a manifest that the check refuses has a
 * named gap. The reader gives more than the gate asks: the check accepts each manifest that it gives.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { checkRelations, invariant } from "@mark1russell7/rigor-testkit/metamorphic";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SAMPLES } from "../test/artifact-samples.js";
import { appOfArtifact, type ArtifactApp } from "./artifact.js";
import { checkApp } from "./check.js";
import type { AppManifest } from "./types.js";

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`apps artifact: ${name}`), numRuns: 300 });

/** This function gives the code and the JSON Pointer of each gap. */
const named = (app: ArtifactApp): string[] => app.gaps.map((gap) => `${gap.code} ${gap.pointer}`);

/** This function gives the operations of each role. */
const grantsOf = (manifest: AppManifest): Record<string, readonly string[]> =>
  Object.fromEntries(manifest.access.grants.map((grant) => [grant.role, grant.operations]));

/** This function reads a folder with two collections and the given rules. */
const withRules = (rules: unknown): ArtifactApp =>
  appOfArtifact({ title: "T", owner: "o", version: "1.0.0", kind: "page", collections: ["beds", "seeds"], capabilities: { db: { rules } } }, "garden");

/** The whole grants of the rule: each person with the level `view` reads, and `admin` writes. */
const OPEN = { path: "", read: "view", write: "admin" };

describe("appOfArtifact: the samples", () => {
  it.each(SAMPLES)("$name: a manifest that the check refuses has a named gap", ({ folder, artifact }) => {
    const { manifest, gaps } = appOfArtifact(artifact, folder);
    const { ok, problems } = checkApp(manifest);
    expect(ok || gaps.length > 0, `refused with no gap: ${JSON.stringify(problems)}`).toBe(true);
    expect(problems).toEqual([]);
  });

  it.each(SAMPLES)("$name: names each gap", ({ folder, artifact, gaps }) => {
    expect(named(appOfArtifact(artifact, folder))).toEqual(gaps);
  });

  it("gives the whole manifest of a tracker", () => {
    const { folder, artifact } = SAMPLES[0]!;
    expect(appOfArtifact(artifact, folder).manifest).toEqual({
      format: "app/1",
      identity: { name: "garden-plan", title: "Garden plan", owner: "gardener", version: "0.0.0" },
      shapes: [
        { name: "beds", kind: "table", version: 1, stored: true },
        { name: "seeds", kind: "table", version: 1, stored: true },
      ],
      operations: [
        { name: "beds.read", output: "beds", reads: ["beds"] },
        { name: "beds.write", input: "beds", writes: ["beds"] },
        { name: "seeds.read", output: "seeds", reads: ["seeds"] },
        { name: "seeds.write", input: "seeds", writes: ["seeds"] },
      ],
      access: {
        roles: [{ name: "view" }, { name: "admin" }],
        grants: [
          { role: "view", operations: ["beds.read", "seeds.read"] },
          { role: "admin", operations: ["beds.read", "beds.write", "seeds.read", "seeds.write"] },
        ],
      },
      needs: { powers: { pages: ["beds", "seeds"] }, apps: [] },
      history: { keepDays: null },
      lifecycle: { upgrades: [], remove: "archive" },
    });
  });

  it("gives the power of the comments, and no page to a folder of tables", () => {
    const powers = (index: number): readonly string[] => Object.keys(appOfArtifact(SAMPLES[index]!.artifact, SAMPLES[index]!.folder).manifest.needs.powers);
    expect(powers(2)).toEqual([]);
    expect(powers(3)).toEqual(["pages", "comments"]);
  });

  it("points at the part of the manifest that holds a stand-in", () => {
    const { manifest, gaps } = appOfArtifact({}, "Bad Folder");
    expect(gaps.map((gap) => gap.target)).toEqual(["/identity/name", "/identity/title", "/identity/owner", "/identity/version", "/shapes", "/access/grants", "/needs/powers"]);
    expect(manifest.identity).toEqual({ name: "unnamed", title: "Bad Folder", owner: "unknown", version: "0.0.0" });
    expect(manifest.shapes).toEqual([{ name: "page", kind: "document", version: 1 }]);
  });
});

describe("appOfArtifact: the rules", () => {
  it("lets the rule of one collection stand before the rule of the whole database, in each order", () => {
    const own = { path: "seeds", read: "admin", write: "owner" };
    const expected = { view: ["beds.read"], admin: ["beds.read", "beds.write", "seeds.read"], owner: ["beds.read", "beds.write", "seeds.read", "seeds.write"] };
    expect(grantsOf(withRules([OPEN, own]).manifest)).toEqual(expected);
    expect(grantsOf(withRules([own, OPEN]).manifest)).toEqual(expected);
  });

  it.each([
    ["a path below a collection", [OPEN, { path: "seeds/rare", read: "owner", write: "owner" }], "no-place /capabilities/db/rules/1/path", ["beds.read"]],
    ["a key with no place", [OPEN, { path: "seeds", read: "view", write: "view", when: "open" }], "no-place /capabilities/db/rules/1/when", ["beds.read"]],
    ["two rules of one path", [OPEN, { path: "seeds", read: "view", write: "view" }, { path: "seeds", read: "owner", write: "owner" }], "bad-value /capabilities/db/rules/2/path", ["beds.read"]],
    ["a path with a wildcard", [OPEN, { path: "*", read: "owner", write: "owner" }], "no-place /capabilities/db/rules/1/path", undefined],
    ["a rule with no path", [OPEN, { read: "owner" }], "missing /capabilities/db/rules/1/path", undefined],
    ["a rule that is not an object", [OPEN, "open"], "bad-value /capabilities/db/rules/1", undefined],
  ])("opens no collection that it cannot read the rule of: %s", (_name, rules, gap, view) => {
    const app = withRules(rules);
    expect(named(app)).toContain(gap);
    expect(grantsOf(app.manifest)["view"]).toEqual(view);
    expect(checkApp(app.manifest).ok).toBe(true);
  });

  it("gives no grant with no rules", () => {
    for (const rules of [undefined, [], "open"]) {
      const app = withRules(rules);
      expect(app.manifest.access).toEqual({ roles: [{ name: "owner" }], grants: [] });
      expect(app.gaps.some((gap) => gap.pointer === "/capabilities/db/rules" && gap.target === "/access/grants")).toBe(true);
    }
  });
});

describe("appOfArtifact: the properties", () => {
  /** A value of one field: a good value, or any JSON. */
  const or = (good: fc.Arbitrary<unknown>): fc.Arbitrary<unknown> => fc.oneof({ weight: 3, arbitrary: good }, { weight: 1, arbitrary: fc.jsonValue() });
  const level = or(fc.constantFrom("view", "admin", "owner"));
  const collection = fc.constantFrom("beds", "seeds", "tools", "Bad");
  const rule = or(fc.record({ path: or(fc.constantFrom("", "beds", "seeds/rare", "*")), read: level, write: level }, { requiredKeys: [] }));
  const artifact = fc.record(
    {
      title: or(fc.string()),
      owner: or(fc.string()),
      version: or(fc.constantFrom("1.0.0", "2.1.0-rc.1")),
      kind: or(fc.constantFrom("tracker", "page", "study", "canvas", "tables")),
      collections: or(fc.array(collection)),
      capabilities: or(fc.record({ db: or(fc.record({ rules: or(fc.array(rule)) })), comments: or(fc.constant({})), user: fc.jsonValue() }, { requiredKeys: [] })),
      icon: fc.jsonValue(),
      archived: fc.boolean(),
    },
    { requiredKeys: [] },
  );
  const folder = fc.oneof(fc.constantFrom("garden", "tea-study"), fc.string());

  it("gives a manifest that the check accepts, for each JSON value and each folder", () => {
    fc.assert(
      fc.property(fc.oneof(artifact, fc.jsonValue()), folder, (value, name) => {
        expect(checkApp(appOfArtifact(value, name).manifest)).toEqual({ ok: true, problems: [] });
      }),
      params("the check accepts"),
    );
  });

  it("loses no field: a field with no place is a gap", () => {
    const known = ["title", "owner", "version", "collections", "capabilities"];
    fc.assert(
      fc.property(artifact, fc.dictionary(fc.string({ minLength: 1 }), fc.jsonValue()), (value, more) => {
        const whole = { ...more, ...value };
        const gaps = new Set(appOfArtifact(whole, "garden").gaps.map((gap) => gap.path[0]));
        for (const key of Object.keys(whole)) if (!known.includes(key)) expect(gaps).toContain(key);
      }),
      params("no field is lost"),
    );
  });

  it("gives the same manifest for the fields in another order", () => {
    checkRelations(
      (value: Record<string, unknown>) => appOfArtifact(value, "garden").manifest,
      [invariant<Record<string, unknown>, AppManifest, null>("the order of the fields", { param: fc.constant(null), change: (value) => Object.fromEntries(Object.entries(value).reverse()) })],
      artifact,
      { numRuns: 200, parameters: { seed: seedOf("apps artifact: the order of the fields") } },
    );
  });
});
