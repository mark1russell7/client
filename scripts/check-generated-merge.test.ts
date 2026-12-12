// Tests of the rule of the generated files and of its gate. Run: node --test scripts/check-generated-merge.test.ts

import assert from "node:assert/strict";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { random } from "@mark1russell7/rigor-generators";
import { renderProcedures } from "../packages/documentation/scripts/render-catalogs.ts";
import { BASE, CASES, gateProblems, mergeCases, mergeProblems, type FixtureProcedure, type MergeCase } from "./check-generated-merge.ts";
import { GENERATED_FILES, ruleProblems, type GeneratedFile, type RecordFile } from "./generated-files.ts";

const PROCEDURES = "packages/documentation/PROCEDURES.md";
const PACKAGES = "packages/documentation/PACKAGES.md";
const CATALOGS = [PROCEDURES, PACKAGES];
const ROOT = resolve(import.meta.dirname, "..");

/** Seeded pairs of branches. Each branch adds one procedure, in a package of the base or in a new package. */
function sweep(seed: string, count: number): MergeCase[] {
  const r = random(seed);
  const namespaces = ["alpha", "client", "geo", "kappa", "text", "zeta"];
  const verbs = ["add", "get", "list", "run", "set"];
  const taken = new Set(BASE.map((proc) => proc.key));
  const draw = (): FixtureProcedure => {
    for (;;) {
      const folder = r.pick(namespaces);
      const key = `${folder}.${r.pick(verbs)}`;
      if (!taken.has(key)) return { folder, key };
    }
  };
  return Array.from({ length: count }, (_, index) => {
    const a = draw();
    let b = draw();
    while (b.key === a.key) b = draw();
    return { name: `seed ${r.seed}, pair ${index}: ${a.key} and ${b.key}`, base: BASE, a: [a], b: [b] };
  });
}

describe("the rule of the generated files", () => {
  const view: GeneratedFile = { kind: "view", path: "docs/VIEW.md", writer: "node write-view.ts", readAt: "https://example.invalid/view/" };

  it("a view that git keeps, or that .gitignore does not ignore, breaks the rule", () => {
    assert.deepEqual(ruleProblems([view], { tracked: () => false, ignored: () => true }), []);
    assert.equal(ruleProblems([view], { tracked: () => true, ignored: () => true }).length, 1);
    assert.equal(ruleProblems([view], { tracked: () => false, ignored: () => false }).length, 1);
  });

  it("a record of a package outside the folder of a package, or a record of the repository with no end, breaks the rule", () => {
    const facts = { tracked: () => true, ignored: () => false };
    const inPackage: RecordFile = { kind: "record", path: "packages/*/report.txt", writer: "w", scope: "package", reason: "A person reviews it." };
    const outside: RecordFile = { ...inPackage, path: "report.txt" };
    const repository: RecordFile = { kind: "record", path: "floors.json", writer: "w", scope: "repository", reason: "A person reviews it." };
    assert.deepEqual(ruleProblems([inPackage, { ...repository, end: "One file for each package." }], facts), []);
    assert.equal(ruleProblems([outside], facts).length, 1);
    assert.equal(ruleProblems([repository], facts).length, 1);
    assert.equal(ruleProblems([{ ...inPackage, reason: " " }], facts).length, 1);
  });

  it("each entry of the registry obeys the parts of the rule that do not read git", () => {
    assert.deepEqual(ruleProblems(GENERATED_FILES, { tracked: () => false, ignored: () => true }), []);
    assert.deepEqual(GENERATED_FILES.filter((file) => file.kind === "view").map((file) => file.path).sort(), [...CATALOGS].sort());
  });

  it("the catalog escapes a pipe and a backslash in a description", () => {
    const text = renderProcedures({ procedures: [{ key: "geo.split", namespace: "geo", description: "a | b \\ c" }], loaded: ["geo"], failed: [] });
    assert.ok(text.includes("| `geo.split` | a \\| b \\\\ c |\n"), text);
  });
});

describe("the merge of two branches that each add a procedure", () => {
  it("conflicts, or gives a stale catalog, when git keeps the catalogs", () => {
    const [nextTo, onePackage, farApart] = mergeCases(CASES, CATALOGS);
    assert.ok(nextTo!.conflicts.includes(PROCEDURES) && nextTo!.conflicts.includes(PACKAGES), JSON.stringify(nextTo));
    assert.ok(onePackage!.conflicts.includes(PROCEDURES), JSON.stringify(onePackage));
    // The two branches change the totals line to the same text, so git takes it once: the merge has no
    // conflict, and its totals are wrong.
    assert.deepEqual(farApart!.conflicts, []);
    assert.deepEqual([...farApart!.stale].sort(), [...CATALOGS].sort());
    assert.equal(mergeProblems([nextTo!, onePackage!, farApart!]).length, nextTo!.conflicts.length + onePackage!.conflicts.length + 2);
  });

  it("has no conflict and no stale file when git keeps no catalog", () => {
    assert.deepEqual(mergeProblems(mergeCases(CASES, [])), []);
  });

  it("a seeded sweep of 24 pairs: each pair fails with the catalogs in git, and each pair merges with no catalog in git", () => {
    const cases = sweep("generated-merge-sweep", 24);
    for (const result of mergeCases(cases, CATALOGS)) {
      assert.ok(result.conflicts.length + result.stale.length > 0, `${result.name} merged with the catalogs in git`);
    }
    assert.deepEqual(mergeProblems(mergeCases(cases, [])), []);
  });
});

describe("this repository", () => {
  it("git keeps no view, .gitignore ignores each view, and two branches that each add a procedure merge", () => {
    assert.deepEqual(gateProblems(ROOT), []);
  });
});
