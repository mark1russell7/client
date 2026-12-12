#!/usr/bin/env node
/**
 * The gate of the rule of the generated files (`scripts/generated-files.ts`).
 *
 * 1. It examines each entry of the registry against this repository. Git does not keep a view, and
 *    `.gitignore` ignores it. A record is in the folder of a package, or it states its end.
 * 2. It makes a fixture repository with git, with no hooks and no work tree. Each case has a base and
 *    two branches that each add a procedure. Each commit has the sources of the procedures, and also
 *    each view that git keeps in this repository, from the real renderer of the view. Then the gate
 *    merges the two branches with `git merge-tree`. A conflict fails the gate. A clean merge whose
 *    view is not the view of the merged sources (a stale total, for example) also fails the gate.
 *
 * When git keeps no view, the commits have only sources, and the two branches merge with no conflict.
 *
 * Run: node scripts/check-generated-merge.ts
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderPackages, renderProcedures, type CatalogPackage, type CatalogProcedure } from "../packages/documentation/scripts/render-catalogs.ts";
import { GENERATED_FILES, ruleProblems, type GeneratedFile, type RepositoryFacts } from "./generated-files.ts";

/** The files of a tree: the path and the text of each file. */
export type Tree = ReadonlyMap<string, string>;

/** A procedure of a fixture, in the folder of its package. */
export interface FixtureProcedure {
  readonly folder: string;
  readonly key: string;
}

/** A base and two branches. Each branch adds procedures to the base. */
export interface MergeCase {
  readonly name: string;
  readonly base: readonly FixtureProcedure[];
  readonly a: readonly FixtureProcedure[];
  readonly b: readonly FixtureProcedure[];
}

/** The result of the merge of one case. */
export interface MergeResult {
  readonly name: string;
  /** The paths with a conflict. */
  readonly conflicts: readonly string[];
  /** The views of a clean merge that are not the views of the merged sources. */
  readonly stale: readonly string[];
}

const PACKAGE_JSON = /^packages\/([^/]+)\/package\.json$/;
const PROCEDURE_FILE = /^packages\/([^/]+)\/src\/procedures\/([^/]+)\.json$/;

/** The first segment of a key of a fixture. The keys of a fixture have no escaped dot. */
const namespaceOf = (key: string): string => {
  const dot = key.indexOf(".");
  return dot === -1 ? key : key.slice(0, dot);
};

const descriptionOf = (key: string): string => `The procedure ${key} of the fixture.`;

/** The sources of a fixture tree: the packages and the procedures of each package. */
function sourcesOf(tree: Tree): { folders: string[]; procedures: Map<string, CatalogProcedure[]> } {
  const folders: string[] = [];
  const procedures = new Map<string, CatalogProcedure[]>();
  for (const [path, text] of tree) {
    const pkg = PACKAGE_JSON.exec(path);
    if (pkg) folders.push(pkg[1]!);
    const proc = PROCEDURE_FILE.exec(path);
    if (proc) {
      const key = proc[2]!;
      const list = procedures.get(proc[1]!) ?? [];
      list.push({ key, namespace: namespaceOf(key), description: (JSON.parse(text) as { description: string }).description });
      procedures.set(proc[1]!, list);
    }
  }
  folders.sort();
  for (const list of procedures.values()) list.sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  return { folders, procedures };
}

function renderFixtureProcedures(tree: Tree): string {
  const { folders, procedures } = sourcesOf(tree);
  return renderProcedures({ procedures: [...procedures.values()].flat(), loaded: folders, failed: [] });
}

function renderFixturePackages(tree: Tree): string {
  const { folders, procedures } = sourcesOf(tree);
  const packages: CatalogPackage[] = folders.map((folder) => {
    const json = JSON.parse(tree.get(`packages/${folder}/package.json`)!) as { name: string; description: string; dependencies: Record<string, string> };
    return {
      name: json.name,
      folder,
      description: json.description,
      dependencies: Object.entries(json.dependencies).map(([name, spec]) => ({ name, workspace: spec.startsWith("workspace:") })),
      procedures: procedures.get(folder) ?? [],
    };
  });
  return renderPackages({ packages, total: [...procedures.values()].flat().length });
}

/** The renderer of each view, from the sources of a fixture tree. Each one calls the real renderer. */
export const VIEW_RENDERERS: Readonly<Record<string, (tree: Tree) => string>> = {
  "packages/documentation/PROCEDURES.md": renderFixtureProcedures,
  "packages/documentation/PACKAGES.md": renderFixturePackages,
};

/** The tree of a list of procedures: the sources, and each view of `views` from its renderer. */
export function treeOf(procedures: readonly FixtureProcedure[], views: readonly string[]): Map<string, string> {
  const tree = new Map<string, string>();
  for (const { folder, key } of procedures) {
    const dependencies = folder === "client" ? {} : { "@procedures/client": "workspace:*" };
    tree.set(`packages/${folder}/package.json`, `${JSON.stringify({ name: `@procedures/${folder}`, description: `The package ${folder} of the fixture.`, dependencies }, null, 2)}\n`);
    tree.set(`packages/${folder}/src/procedures/${key}.json`, `${JSON.stringify({ description: descriptionOf(key) })}\n`);
  }
  for (const view of views) {
    const render = VIEW_RENDERERS[view];
    if (render === undefined) throw new Error(`No renderer of the fixture for the view ${view}`);
    tree.set(view, render(tree));
  }
  return tree;
}

/** The environment of each git command of the fixture: no variable of the git of a caller (a hook, for example). */
function fixtureEnv(): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
}

/** This function starts git in the fixture repository and gives its exit code and its output. */
function git(dir: string, args: readonly string[], input?: Buffer | string): { status: number; stdout: Buffer } {
  const result = spawnSync("git", ["-c", "core.autocrlf=false", "--git-dir", dir, ...args], {
    env: fixtureEnv(),
    encoding: "buffer",
    maxBuffer: 64 * 1024 * 1024,
    // A string input goes as UTF-8 bytes: with the encoding "buffer", spawnSync does not convert it
    ...(input === undefined ? {} : { input: typeof input === "string" ? Buffer.from(input, "utf8") : input }),
  });
  if (result.error) throw result.error;
  return { status: result.status ?? 1, stdout: result.stdout };
}

function gitOk(dir: string, args: readonly string[], input?: Buffer | string): Buffer {
  const result = git(dir, args, input);
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} stopped with the exit code ${result.status}`);
  return result.stdout;
}

/** The fast-import commands of one commit with all files of `tree`. */
function commitStream(ref: string, mark: number, from: number | undefined, tree: Tree): Buffer[] {
  const message = Buffer.from(ref, "utf8");
  const parts: Buffer[] = [
    Buffer.from(`commit ${ref}\nmark :${mark}\ncommitter Fixture <fixture@example.invalid> 0 +0000\ndata ${message.length}\n`, "utf8"),
    message,
    Buffer.from(`\n${from === undefined ? "" : `from :${from}\n`}deleteall\n`, "utf8"),
  ];
  for (const [path, text] of [...tree].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))) {
    const data = Buffer.from(text, "utf8");
    parts.push(Buffer.from(`M 100644 inline ${path}\ndata ${data.length}\n`, "utf8"), data, Buffer.from("\n", "utf8"));
  }
  return parts;
}

/** The files of a tree of the fixture repository. Two git commands for all files. */
function readTree(dir: string, treeId: string): Map<string, string> {
  const entries = gitOk(dir, ["ls-tree", "-r", "-z", treeId]).toString("utf8").split("\0").filter((entry) => entry !== "");
  const files = entries.map((entry) => {
    const tab = entry.indexOf("\t");
    return { id: entry.slice(0, tab).split(" ")[2]!, path: entry.slice(tab + 1) };
  });
  const out = gitOk(dir, ["cat-file", "--batch"], files.map((file) => `${file.id}\n`).join(""));
  const tree = new Map<string, string>();
  let at = 0;
  for (const file of files) {
    const end = out.indexOf(0x0a, at);
    const size = Number(out.subarray(at, end).toString("utf8").split(" ")[2]);
    tree.set(file.path, out.subarray(end + 1, end + 1 + size).toString("utf8"));
    at = end + 1 + size + 1;
  }
  return tree;
}

/**
 * This function merges the two branches of each case in a new fixture repository. `views` are the
 * views that git keeps: each commit has them. The function removes the repository at the end.
 */
export function mergeCases(cases: readonly MergeCase[], views: readonly string[]): MergeResult[] {
  const dir = mkdtempSync(join(tmpdir(), "generated-merge-"));
  try {
    gitOk(dir, ["init", "--bare", "--quiet"]);
    const stream: Buffer[] = [];
    cases.forEach((c, index) => {
      const mark = index * 3 + 1;
      stream.push(...commitStream(`refs/heads/case-${index}/base`, mark, undefined, treeOf(c.base, views)));
      stream.push(...commitStream(`refs/heads/case-${index}/a`, mark + 1, mark, treeOf([...c.base, ...c.a], views)));
      stream.push(...commitStream(`refs/heads/case-${index}/b`, mark + 2, mark, treeOf([...c.base, ...c.b], views)));
    });
    gitOk(dir, ["fast-import", "--quiet"], Buffer.concat(stream));
    return cases.map((c, index) => {
      const merge = git(dir, ["merge-tree", "--write-tree", "--name-only", "--no-messages", `case-${index}/a`, `case-${index}/b`]);
      if (merge.status !== 0 && merge.status !== 1) throw new Error(`git merge-tree stopped with the exit code ${merge.status} for the case ${c.name}`);
      const [treeId = "", ...conflicts] = merge.stdout.toString("utf8").split("\n").filter((line) => line !== "");
      if (merge.status === 1) return { name: c.name, conflicts, stale: [] };
      const merged = readTree(dir, treeId);
      const stale = views.filter((view) => merged.get(view) !== VIEW_RENDERERS[view]!(merged));
      return { name: c.name, conflicts: [], stale };
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The base of each case: three packages with one or two procedures. */
export const BASE: readonly FixtureProcedure[] = [
  { folder: "client", key: "client.call" },
  { folder: "client", key: "client.chain" },
  { folder: "geo", key: "geo.distance" },
  { folder: "text", key: "text.escape" },
];

/** The fixed cases: each branch adds one procedure. */
export const CASES: readonly MergeCase[] = [
  { name: "two new packages next to each other", base: BASE, a: [{ folder: "alpha", key: "alpha.run" }], b: [{ folder: "beta", key: "beta.run" }] },
  { name: "two procedures of one package", base: BASE, a: [{ folder: "geo", key: "geo.places" }], b: [{ folder: "geo", key: "geo.route" }] },
  { name: "two new packages far apart", base: BASE, a: [{ folder: "alpha", key: "alpha.run" }], b: [{ folder: "zeta", key: "zeta.run" }] },
];

/** The problems of the merge results: one text for each conflict and each stale view. */
export function mergeProblems(results: readonly MergeResult[]): string[] {
  const problems: string[] = [];
  for (const result of results) {
    for (const path of result.conflicts) problems.push(`Two branches that each add a procedure (${result.name}) conflict on ${path}.`);
    for (const path of result.stale) problems.push(`Two branches that each add a procedure (${result.name}) merge with no conflict, but the merged ${path} is stale.`);
  }
  return problems;
}

/** The facts of the repository at `root`: the files that git keeps, and the files that .gitignore ignores. */
export function repositoryFacts(root: string, files: readonly GeneratedFile[]): RepositoryFacts {
  const run = (args: readonly string[]): string => {
    const result = spawnSync("git", ["-C", root, ...args], { env: fixtureEnv(), encoding: "utf8" });
    if (result.error) throw result.error;
    // check-ignore stops with 1 when it ignores no path
    if (result.status !== 0 && !(args[0] === "check-ignore" && result.status === 1)) throw new Error(`git ${args.join(" ")} stopped with the exit code ${result.status}`);
    return result.stdout;
  };
  const paths = files.filter((file) => file.kind === "view").map((file) => file.path);
  if (paths.length === 0) return { tracked: () => false, ignored: () => false };
  const tracked = new Set(run(["ls-files", "-z", "--", ...paths]).split("\0").filter((path) => path !== ""));
  const ignored = new Set(run(["check-ignore", "--no-index", "--", ...paths]).split("\n").filter((path) => path !== ""));
  return { tracked: (path) => tracked.has(path), ignored: (path) => ignored.has(path) };
}

/** This function gives each problem of the repository at `root`: the rule, then the merge of each case. */
export function gateProblems(root: string, files: readonly GeneratedFile[] = GENERATED_FILES): string[] {
  const facts = repositoryFacts(root, files);
  const views = files.filter((file) => file.kind === "view" && facts.tracked(file.path)).map((file) => file.path);
  return [...ruleProblems(files, facts), ...mergeProblems(mergeCases(CASES, views))];
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const root = resolve(import.meta.dirname, "..");
  const problems = gateProblems(root);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) {
    console.error(`${problems.length} problems. The rule is in scripts/generated-files.ts.`);
    process.exitCode = 1;
  } else console.log(`${GENERATED_FILES.length} generated files obey the rule, and ${CASES.length} merges of two branches have no conflict and no stale view.`);
}
