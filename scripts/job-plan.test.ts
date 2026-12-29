// The jobs of ci.yml that a pull request needs (scripts/job-plan.ts and .github/workflows/ci.yml).
// Start: node --test scripts/job-plan.test.ts

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { packageRuns, parseLane } from "@mark1russell7/rigor-mutation";
import { jobPlan, jobText, outputsOf, packagesOf, PLANNED_JOBS, planTable, WORKFLOW, type JobPlan } from "./job-plan.ts";
import { root, workspacePackages } from "./lib/workspace.ts";

const LOCKFILE = "pnpm-lock.yaml";
const LANE = "mutation.json";
const all = [...PLANNED_JOBS];
const servers = ["mongo", "sql", "stores"];

const texts = new Map<string, string>();
/** The text of a file of this repository. */
function file(path: string): string {
  if (!texts.has(path)) texts.set(path, readFileSync(join(root, path), "utf8"));
  return texts.get(path)!;
}
const ci = file(WORKFLOW);

/** The plan of a change. Each path has the text of today after the change, and `before` gives an older text of it. */
function plan(paths: readonly string[], before: Readonly<Record<string, string>> = {}): JobPlan {
  const known = new Set([WORKFLOW, LANE, LOCKFILE, ".github/workflows/nightly.yml", "package.json", "pnpm-workspace.yaml"]);
  const after = (path: string): string | undefined => (known.has(path) || path in before ? file(path) : undefined);
  return jobPlan({ paths, before: (path) => before[path] ?? after(path), after });
}

const started = ({ jobs }: JobPlan): string[] => [...jobs].filter(([, reason]) => reason !== undefined).map(([id]) => id);

/** This function changes a text, and it fails when the text does not hold the part to change. */
function swap(text: string, from: string | RegExp, to: string): string {
  const changed = text.replace(from, to);
  assert.notEqual(changed, text, `the text does not hold ${from}`);
  return changed;
}

/** The lock file with an older resolved version of one npm package in one importer. */
function olderLock(importer: string, name: string): string {
  const at = file(LOCKFILE).indexOf(`\n  ${importer}:\n`);
  assert.notEqual(at, -1, `no importer ${importer}`);
  const lock = file(LOCKFILE);
  return lock.slice(0, at) + swap(lock.slice(at), new RegExp(`(\\n      '?${name}'?:\\n        specifier: .*\\n        version: )\\S+`), "$10.0.1");
}

describe("the jobs that a change starts", () => {
  it("starts the server jobs for the datastore and for a package that it uses", () => {
    for (const path of ["packages/datastore/src/postgres/index.ts", "packages/datastore/src/mongo/mongo.contract.test.ts", "packages/datastore/test/helper.ts"]) {
      assert.deepEqual(started(plan([path])), servers, path);
    }
    assert.deepEqual(started(plan(["packages/client/src/procedures/invoke.ts"])), all);
  });

  it("starts only the MongoDB job for the tests and the server of MongoDB, and each server job for the storage that the datastore uses", () => {
    assert.deepEqual(started(plan(["packages/client-mongo/src/storage/document-storage.ts"])), servers);
    assert.deepEqual(started(plan(["packages/client-mongo/src/storage/document-storage.test.ts"])), ["mongo"]);
    assert.deepEqual(started(plan([".github/actions/start-mongo/action.yml"])), ["mongo"]);
  });

  it("starts the Windows job for the shell, the files and PowerShell", () => {
    for (const path of ["packages/client-shell/src/command/run.ts", "packages/client-shell/src/estimate.test.ts", "packages/powershell/src/index.ts"]) {
      assert.ok(started(plan([path])).includes("windows"), path);
    }
  });

  it("starts no job for a test file of a package that a job only builds, and starts it for its source", () => {
    assert.deepEqual(started(plan(["packages/client/src/procedures/invoke.test.ts"])), []);
    assert.deepEqual(started(plan(["packages/client-shell/src/estimate.test.ts"])), ["windows"]);
  });

  it("starts no job for a text, a changeset, another workflow, a tool of the checks or a package that no job uses", () => {
    const paths = ["README.md", "mutation-costs.json", "mutation-disables.json", "mutation-gaps.json", "packages/datastore/README.md", "packages/datastore/test/api/index.api.md", "packages/datastore/coverage-floor.json", ".changeset/a.md", ".github/workflows/security.yml", "scripts/gate-plan.ts", "packages/weather/src/index.ts"];
    assert.deepEqual(started(plan(paths)), []);
    assert.equal(plan(paths).lane.size, 0);
  });

  it("starts each job for a root file that the plan does not know, and for the plan itself", () => {
    for (const path of ["new-tool.config.ts", "patches/a@1.0.0.patch", ".npmrc", "scripts/job-plan.ts", "scripts/lib/workspace.ts"]) assert.deepEqual(started(plan([path])), all, path);
  });

  it("starts each job for the root manifest, but not for a script, a rule of the checks or a version of a tool", () => {
    const now = JSON.parse(file("package.json")) as { scripts: object; conventions: object; engines: object };
    const older = (change: object): Record<string, string> => ({ "package.json": JSON.stringify({ ...now, ...change }) });
    assert.deepEqual(started(plan(["package.json"], older({ engines: { node: ">=1" } }))), all);
    assert.deepEqual(started(plan(["package.json"], older({ scripts: { ...now.scripts, postinstall: "node a.ts" } }))), all);
    assert.deepEqual(started(plan(["package.json"], older({ scripts: { ...now.scripts, gone: "node a.ts" }, conventions: {} }))), []);
    // No job of the plan starts a script of the root, so the rule above is correct
    for (const id of all) for (const [, name] of jobText(ci, id).matchAll(/\bpnpm (?:run )?([\w:-]+)/g)) assert.ok(name === undefined || !(name in now.scripts), `${id} starts the root script ${name}`);
  });

  it("starts no job for the new version of a release, and starts the servers for another change of a manifest", () => {
    const path = "packages/datastore/package.json";
    const now = JSON.parse(file(path)) as object;
    assert.deepEqual(started(plan([path], { [path]: JSON.stringify({ ...now, version: "0.0.1" }) })), []);
    assert.deepEqual(started(plan([path], { [path]: JSON.stringify({ ...now, exports: {} }) })), servers);
  });

  it("starts a job for its own text, and not for a comment in it or for the text of another job", () => {
    const image = { [WORKFLOW]: swap(ci, "image: postgres:14", "image: postgres:13") };
    assert.deepEqual(started(plan([WORKFLOW], image)), ["sql"]);
    assert.deepEqual(started(plan([WORKFLOW], { [WORKFLOW]: swap(ci, /\n {2}sql:\n/, "\n  sql:\n    # an older comment\n") })), []);
    assert.deepEqual(started(plan([WORKFLOW], { [WORKFLOW]: swap(ci, "node --test scripts/gate-plan.test.ts", "node --test scripts/old.test.ts") })), []);
  });

  it("starts each job for a setting of the workflow, for the job of the plan and for the summary job", () => {
    const settings = [swap(ci, "    shell: bash", "    shell: sh"), swap(ci, "permissions:\n  contents: read", "permissions:\n  contents: write")];
    const decides = [swap(ci, "run: node scripts/job-plan.ts", "run: node scripts/old-plan.ts"), swap(ci, "ALLOW_SKIP: \"plan ", "ALLOW_SKIP: \"old plan ")];
    for (const before of [...settings, ...decides]) assert.deepEqual(started(plan([WORKFLOW], { [WORKFLOW]: before })), all);
    // The events and the name change no result of a job
    assert.deepEqual(started(plan([WORKFLOW], { [WORKFLOW]: swap(ci, ", ready_for_review]", "]") })), []);
  });

  it("starts a job for a new version of an npm package that its packages use, and for no other version", () => {
    assert.deepEqual(started(plan([LOCKFILE], { [LOCKFILE]: olderLock("packages/datastore", "@mark1russell7/optional") })), servers);
    assert.deepEqual(started(plan([LOCKFILE], { [LOCKFILE]: olderLock("packages/weather", "zod") })), []);
  });

  it("starts each job when it cannot read the older lock file", () => {
    assert.deepEqual(started(plan([LOCKFILE], { [LOCKFILE]: "" })), all);
  });

  it("fails for a job that names no package, or an unknown package", () => {
    assert.throws(() => packagesOf("run: pnpm test", workspacePackages()), /names no package/);
    assert.throws(() => packagesOf('run: pnpm --filter "@procedures/gone" test', workspacePackages()), /no package of the workspace/);
  });
});

describe("the dry runs of the mutation lane that a change starts", () => {
  const lane = parseLane(JSON.parse(file(LANE)));
  const packages = Object.keys(lane.packages);
  const every = packages.flatMap((name) => packageRuns(lane, name));
  /** The lane before a change of one entry or of its settings. */
  const older = (change: (lane: { packages: Record<string, Record<string, unknown>> } & Record<string, unknown>) => void): Record<string, string> => {
    const text = JSON.parse(file(LANE)) as { packages: Record<string, Record<string, unknown>> };
    change(text);
    return { [LANE]: JSON.stringify(text) };
  };
  const runs = (paths: readonly string[], before: Readonly<Record<string, string>>): string[] => [...plan(paths, before).lane.keys()];

  it("starts the runs of one entry, and none for a new gate of it", () => {
    const [name] = packages as [string];
    assert.deepEqual(runs([LANE], older((text) => { text.packages[name]!["dir"] = "packages/old"; })), packageRuns(lane, name));
    assert.deepEqual(runs([LANE], older((text) => { text.packages[name]!["gate"] = 1; })), []);
  });

  it("starts only the runs of the part that changed", () => {
    const name = "datastore";
    const { parts } = (JSON.parse(file(LANE)) as { packages: Record<string, { parts: Record<string, unknown> }> }).packages[name]!;
    const part = Object.keys(parts)[0]!;
    const found = runs([LANE], older((text) => { (text.packages[name]!["parts"] as Record<string, unknown>)[part] = ["src/old.ts"]; }));
    assert.ok(found.length > 0 && found.length < packageRuns(lane, name).length);
    for (const run of found) assert.match(run, new RegExp(`^${name}\\.${part}(\\.\\d+)?$`));
  });

  it("starts each run for a setting of the lane and for the call of the shared workflow", () => {
    assert.deepEqual(runs([LANE], older((text) => { text["older"] = true; })), every);
    const path = ".github/workflows/nightly.yml";
    assert.deepEqual(runs([path], { [path]: swap(file(path), /(reusable-mutation\.yml@)[0-9a-f]{40}/, `$1${"0".repeat(40)}`) }), every);
  });

  it("starts the runs of the packages that use a new version, and no run of another package", () => {
    const found = runs([LOCKFILE], { [LOCKFILE]: olderLock("packages/datastore", "@mark1russell7/optional") });
    assert.deepEqual(found, packageRuns(lane, "datastore"));
  });

  it("gives the runs, the jobs and the reasons as outputs and as a table", () => {
    const change = { jobs: new Map([["sql", "a.ts"], ["mongo", undefined]]), lane: new Map([["access", "access in mutation.json"]]) };
    assert.equal(outputsOf(change), "jobs=plan sql\nlane=access\nmutation=true\n");
    assert.equal(outputsOf(plan(["README.md"])), "jobs=plan\nlane=\nmutation=false\n");
    assert.match(planTable(change), /\| sql \| yes \| a\.ts \|\n\| mongo \| no \| no input changed \|\n\| The dry run of access \| yes \|/);
  });
});

describe("ci.yml", () => {
  const job = (id: string): string => jobText(ci, id);
  const ids = [...swap(ci, /^[\s\S]*\njobs:\n/, "").matchAll(/^ {2}([\w-]+):$/gm)].map(([, id]) => id!);
  const env = (name: string): string[] => new RegExp(`${name}: "([^"]*)"`).exec(job("ci-ok"))![1]!.split(" ");

  it("starts a draft and starts again when it is ready", () => {
    assert.match(ci, /types: \[opened, synchronize, reopened, ready_for_review\]/);
  });

  it("starts each job of the plan on a push, and on a ready pull request only from the plan", () => {
    for (const id of PLANNED_JOBS) {
      assert.match(job(id), /\n {4}needs: plan\n/, id);
      assert.ok(job(id).includes(`if: \${{ !cancelled() && (github.event_name != 'pull_request' || (!github.event.pull_request.draft && contains(needs.plan.outputs.jobs, '${id}'))) }}`), id);
    }
  });

  it("reads the id of each job in the output, so no id is a part of another id", () => {
    for (const id of PLANNED_JOBS) assert.deepEqual(["plan", ...PLANNED_JOBS].filter((other) => other.includes(id)), [id]);
  });

  it("holds the required check until each job ends", () => {
    const needs = /needs: \[(.*)\]/.exec(job("ci-ok"))![1]!.split(", ");
    assert.deepEqual([...needs].sort(), ids.filter((id) => id !== "ci-ok").sort());
  });

  it("gives a draft no check with the required name", () => {
    assert.match(job("ci-ok"), /name: \$\{\{ github\.event\.pull_request\.draft && 'The fast checks of a draft' \|\| 'CI OK' \}\}/);
    // A skipped job shows the text of its name, and a tool reads a name that ends in OK as a gate
    assert.match(job("ci-ok"), /\n {4}if: \$\{\{ !cancelled\(\) \}\}\n/);
  });

  /** The exit code of the step of ci-ok for the results of the jobs. */
  function verdict(results: Readonly<Record<string, string>>, planned: string, draftSkip = ""): number | null {
    const script = /run: \|\n([\s\S]*)$/.exec(jobText(ci, "ci-ok"))![1]!.replace(/^ {10}/gm, "");
    const folder = mkdtempSync(join(tmpdir(), "ci-ok-"));
    try {
      const needs = JSON.stringify(Object.fromEntries(Object.entries(results).map(([id, result]) => [id, { result, outputs: {} }])));
      return spawnSync("bash", ["-e", "-o", "pipefail", "-c", script], { cwd: folder, env: { PATH: process.env["PATH"], NEEDS: needs, ALLOW_SKIP: env("ALLOW_SKIP").join(" "), DRAFT_SKIP: draftSkip, PLANNED: planned } }).status;
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }

  it("needs each job of the plan on a push, and no job of the plan on a draft", () => {
    const planned = /PLANNED: \$\{\{ github\.event\.pull_request\.draft && 'plan' \|\| github\.event_name == 'pull_request' && needs\.plan\.outputs\.jobs \|\| '([^']+)' \}\}/.exec(job("ci-ok"))![1]!;
    assert.deepEqual(planned.split(" "), all);
    for (const id of all) assert.ok(env("ALLOW_SKIP").includes(id), id);
  });

  it("lets each job of ci-ok be skipped that the plan or the kind of the run can leave out", () => {
    const needs = /\n {4}needs: \[([^\]]+)\]\n/.exec(job("ci-ok"))![1]!.split(", ");
    const conditional = needs.filter((id) => /\n {4}if: .*(?:needs\.|github\.event_name)/.test(job(id)));
    assert.ok(conditional.includes("mongo-partition-bounds"));
    assert.deepEqual(env("ALLOW_SKIP").filter((id) => !needs.includes(id)), []);
    assert.deepEqual(conditional.filter((id) => !env("ALLOW_SKIP").includes(id)), []);
  });

  it("starts the dry run of the mutation lane for a ready pull request only", () => {
    assert.match(job("mutation"), /\n {6}dry-run: \$\{\{ github\.event_name == 'pull_request' && !github\.event\.pull_request\.draft && needs\.plan\.outputs\.mutation == 'true' \}\}\n/);
  });

  it("passes a job that the plan left out, and fails one that the plan started and that did not run", { skip: process.platform === "win32" }, () => {
    const passed = { ci: "success", plan: "success", mongo: "skipped", windows: "success" };
    assert.equal(verdict(passed, "plan windows"), 0);
    assert.equal(verdict(passed, "plan mongo windows"), 1);
    // A push starts each job of the plan, so a skipped one is a fault
    assert.equal(verdict({ ...passed, plan: "skipped" }, all.join(" ")), 1);
    assert.equal(verdict({ ...passed, mongo: "success", plan: "skipped" }, all.join(" ")), 0);
    for (const result of ["failure", "cancelled"]) assert.equal(verdict({ ...passed, windows: result }, "plan windows"), 1);
    assert.equal(verdict({ ...passed, plan: "failure" }, ""), 1);
  });

  it("lets a draft skip only the jobs that the ready run starts", { skip: process.platform === "win32" }, () => {
    const draft = /DRAFT_SKIP: \$\{\{ github\.event\.pull_request\.draft && '([^']+)' \|\| '' \}\}/.exec(job("ci-ok"))![1]!;
    for (const id of draft.split(" ")) {
      assert.match(job(id), /!github\.event\.pull_request\.draft/, id);
      assert.equal(verdict({ ci: "success", [id]: "skipped" }, "plan", draft), 0);
      assert.equal(verdict({ ci: "success", [id]: "skipped" }, "plan"), 1);
    }
    assert.equal(verdict({ ci: "skipped" }, "plan", draft), 1);
    assert.equal(verdict({}, "plan", draft), 1);
  });
});
