/**
 * The gate of the generated files. The rule and the merge check are procedures of
 * `@mark1russell7/conventions/procedures`. `generated-files.json` names each file that a script writes.
 *
 * 1. `conventions.generatedFiles.check` examines the registry against this repository. Git does not
 *    keep a view, and `.gitignore` ignores it. A record is in the folder of a package, or it states its end.
 * 2. `conventions.generatedFiles.mergeCheck` merges two branches that each add a procedure, in a
 *    fixture repository. This file gives it the sources of the cases, and the text of each catalog from
 *    its real renderer. A conflict or a stale catalog is a problem.
 *
 * Run after the build of `@procedures/client`: node --test scripts/check-generated-merge.test.ts
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { generatedFilesModule, type GeneratedFilesInput, type GeneratedFilesOutput, type GeneratedMergeCase, type GeneratedMergeInput, type GeneratedMergeOutput } from "@mark1russell7/conventions/procedures";
import { random } from "@mark1russell7/rigor-generators";
import { Client, LocalTransport, ProcedureRegistry, pathToMethod } from "../packages/client/dist/index.js";
import { renderPackages, renderProcedures, type CatalogPackage, type CatalogProcedure } from "../packages/documentation/scripts/render-catalogs.ts";

const PROCEDURES = "packages/documentation/PROCEDURES.md";
const PACKAGES = "packages/documentation/PACKAGES.md";
const ROOT = resolve(import.meta.dirname, "..");

const registry = new ProcedureRegistry();
registry.registerModule(generatedFilesModule);
const client = new Client({ transport: new LocalTransport({ registry }), throwOnError: true });

const mergeCheck = (cases: readonly GeneratedMergeCase[]): Promise<GeneratedMergeOutput> =>
  client.call<GeneratedMergeInput, GeneratedMergeOutput>(pathToMethod(["conventions", "generatedFiles", "mergeCheck"]), { cases });

/** A procedure of a fixture, in the folder of its package. Its key has no escaped dot. */
interface FixtureProcedure {
  readonly folder: string;
  readonly key: string;
}

/** A base and two branches. Each branch adds one procedure to the base. */
interface BranchPair {
  readonly name: string;
  readonly a: FixtureProcedure;
  readonly b: FixtureProcedure;
}

/** The base of each case: three packages with one or two procedures. */
const BASE: readonly FixtureProcedure[] = [
  { folder: "client", key: "client.call" },
  { folder: "client", key: "client.chain" },
  { folder: "geo", key: "geo.distance" },
  { folder: "text", key: "text.escape" },
];

const PAIRS: readonly BranchPair[] = [
  { name: "two new packages next to each other", a: { folder: "alpha", key: "alpha.run" }, b: { folder: "beta", key: "beta.run" } },
  { name: "two procedures of one package", a: { folder: "geo", key: "geo.places" }, b: { folder: "geo", key: "geo.route" } },
  { name: "two new packages far apart", a: { folder: "alpha", key: "alpha.run" }, b: { folder: "zeta", key: "zeta.run" } },
];

/** The packages of a list of procedures, in the order of their folders. The real generators give the same order. */
function packagesOf(procedures: readonly FixtureProcedure[]): CatalogPackage[] {
  return [...new Set(procedures.map(({ folder }) => folder))].sort().map((folder) => ({
    name: `@procedures/${folder}`,
    folder,
    description: `The package ${folder} of the fixture.`,
    dependencies: folder === "client" ? [] : [{ name: "@procedures/client", workspace: true }],
    procedures: procedures
      .filter((each) => each.folder === folder)
      .map(({ key }): CatalogProcedure => ({ key, namespace: key.split(".")[0]!, description: `The procedure ${key} of the fixture.` }))
      .sort((x, y) => (x.key < y.key ? -1 : 1)),
  }));
}

/** The real renderer of each view, from the procedures of a fixture. */
const RENDERERS: Readonly<Record<string, (procedures: readonly FixtureProcedure[]) => string>> = {
  [PROCEDURES]: (procedures) => {
    const packages = packagesOf(procedures);
    return renderProcedures({ procedures: packages.flatMap((each) => each.procedures as readonly CatalogProcedure[]), loaded: packages.map(({ folder }) => folder), failed: [] });
  },
  [PACKAGES]: (procedures) => renderPackages({ packages: packagesOf(procedures), total: procedures.length }),
};
const CATALOGS = Object.keys(RENDERERS);

/** The sources of a list of procedures: one file for each package and one for each procedure. */
function sourcesOf(procedures: readonly FixtureProcedure[]): Record<string, string> {
  const files: Record<string, string> = {};
  for (const { procedures: own, ...pkg } of packagesOf(procedures)) {
    files[`packages/${pkg.folder}/package.json`] = `${JSON.stringify(pkg, null, 2)}\n`;
    for (const proc of own as readonly CatalogProcedure[]) files[`packages/${pkg.folder}/src/procedures/${proc.key}.json`] = `${JSON.stringify(proc)}\n`;
  }
  return files;
}

/** The input of the merge check for one pair of branches. `views` are the views that git keeps. */
function caseOf({ name, a, b }: BranchPair, views: readonly string[]): GeneratedMergeCase {
  const trees = { base: BASE, a: [...BASE, a], b: [...BASE, b], merged: [...BASE, a, b] };
  const textsOf = (view: string) => {
    const render = RENDERERS[view];
    if (render === undefined) throw new Error(`No renderer of the fixture for the view ${view}`);
    return { base: render(trees.base), a: render(trees.a), b: render(trees.b), merged: render(trees.merged) };
  };
  return { name, base: sourcesOf(trees.base), a: sourcesOf(trees.a), b: sourcesOf(trees.b), views: Object.fromEntries(views.map((view) => [view, textsOf(view)])) };
}

/** Seeded pairs of branches. Each branch adds one procedure, in a package of the base or in a new package. */
function sweep(seed: string, count: number): BranchPair[] {
  const r = random(seed);
  const namespaces = ["alpha", "client", "geo", "kappa", "text", "zeta"];
  const verbs = ["add", "get", "list", "run", "set"];
  const draw = (): FixtureProcedure => {
    const folder = r.pick(namespaces);
    return { folder, key: `${folder}.${r.pick(verbs)}` };
  };
  return Array.from({ length: count }, (_, index) => {
    const a = draw();
    let b = draw();
    while (b.key === a.key) b = draw();
    return { name: `seed ${r.seed}, pair ${index}: ${a.key} and ${b.key}`, a, b };
  });
}

describe("the merge of two branches that each add a procedure", () => {
  it("conflicts, or gives a stale catalog, when git keeps the catalogs", async () => {
    const { results, problems } = await mergeCheck(PAIRS.map((pair) => caseOf(pair, CATALOGS)));
    const [nextTo, onePackage, farApart] = results;
    assert.ok(nextTo!.conflicts.includes(PROCEDURES) && nextTo!.conflicts.includes(PACKAGES), JSON.stringify(nextTo));
    assert.ok(onePackage!.conflicts.includes(PROCEDURES), JSON.stringify(onePackage));
    // The two branches change the totals line to the same text, so git takes it once: the merge has no
    // conflict, and its totals are wrong.
    assert.deepEqual(farApart!.conflicts, []);
    assert.deepEqual([...farApart!.stale].sort(), [...CATALOGS].sort());
    assert.equal(problems.length, nextTo!.conflicts.length + onePackage!.conflicts.length + 2);
  });

  it("a seeded sweep of 24 pairs: each pair fails with the catalogs in git, and each pair merges with no catalog in git", async () => {
    const pairs = [...PAIRS, ...sweep("generated-merge-sweep", 24)];
    const kept = await mergeCheck(pairs.map((pair) => caseOf(pair, CATALOGS)));
    assert.equal(kept.results.length, pairs.length);
    for (const result of kept.results) assert.ok(result.conflicts.length + result.stale.length > 0, `${result.name} merged with the catalogs in git`);
    assert.deepEqual((await mergeCheck(pairs.map((pair) => caseOf(pair, [])))).problems, []);
  });
});

describe("this repository", () => {
  it("obeys the rule generated-files: git keeps no view, and the registry names each file that a script writes", async () => {
    const { status, breaks } = await client.call<GeneratedFilesInput, GeneratedFilesOutput>(pathToMethod(["conventions", "generatedFiles", "check"]), { root: ROOT });
    assert.deepEqual({ status, breaks }, { status: "pass", breaks: [] });
  });

  it("has a renderer in this gate for each view of the registry", () => {
    const { files } = JSON.parse(readFileSync(resolve(ROOT, "generated-files.json"), "utf8")) as { files: { kind: string; path: string }[] };
    assert.deepEqual(files.filter(({ kind }) => kind === "view").map(({ path }) => path).sort(), [...CATALOGS].sort());
  });

  it("escapes a pipe and a backslash of a description in the catalog", () => {
    const text = renderProcedures({ procedures: [{ key: "geo.split", namespace: "geo", description: "a | b \\ c" }], loaded: ["geo"], failed: [] });
    assert.ok(text.includes("| `geo.split` | a \\| b \\\\ c |\n"), text);
  });
});
