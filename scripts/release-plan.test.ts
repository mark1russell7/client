// The tests of the release plan (scripts/lib/release-plan.ts). Start them with:
// node --test scripts/release-plan.test.ts
//
// The files of scripts/release-plans/ hold three past releases: the packages and the changesets before the version
// commit, and the versions that the commit gave. In them, one fixed group gave each package the version of the
// others. The tests give the plan of the same changesets with the group and with a version for each package.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { random, type Random } from "@mark1russell7/rigor-generators";
import { CARRY, CLIENT, carryOf, dependentsOf, filesOnDisk, lineOf, planOf, settingsProblems, startsLine, stateOf, versionProblems, withCarry, writeCarry, type PlanChangeset, type PlanPackage, type PlanState } from "./lib/release-plan.ts";
import { root } from "./lib/workspace.ts";

interface PastRelease extends PlanState {
  /** The new version of each package in the version commit. */
  readonly released: Readonly<Record<string, string>>;
}

const past = (version: string): PastRelease => JSON.parse(readFileSync(join(root, "scripts", "release-plans", `${version}.json`), "utf8")) as PastRelease;

/** This function gives the state with a version for each package: no group. */
const own = (state: PlanState): PlanState => ({ ...state, fixed: [] });

/** This function gives the packages that start a new line in the plan: a new MINOR version below 1.0.0. */
const newLines = (state: PlanState): string[] => [...planOf(state).values()].filter(startsLine).map(({ name }) => name).sort();

/** This function gives the packages that the changesets name with a break. */
const broken = (state: PlanState): string[] => [...new Set(state.changesets.flatMap(({ releases }) => releases.filter(({ type }) => type === "minor").map(({ name }) => name)))].sort();

/** This function gives the packages of the state with the versions of its plan. */
const released = (state: PlanState): PlanState => {
  const plan = planOf(state);
  return { ...state, changesets: [], packages: state.packages.map((pkg) => ({ ...pkg, version: plan.get(pkg.name)?.to ?? pkg.version })) };
};

describe("the plan of three past releases", () => {
  // The count of the packages with a new MINOR version: with the group, with the breaks only, and with the three rules
  for (const { version, group, breaks, rules } of [
    { version: "0.75.0", group: 124, breaks: 2, rules: 2 },
    // The client itself has a break here, so each package that reaches it goes with it
    { version: "0.76.0", group: 124, breaks: 17, rules: 124 },
    { version: "0.77.0", group: 124, breaks: 1, rules: 1 },
  ]) {
    const state = past(version);

    it(`${version}: the plan with the group gives the versions that the release gave`, () => {
      const plan = Object.fromEntries([...planOf(state).values()].map(({ name, to }) => [name, to]));
      assert.deepEqual(plan, state.released);
      assert.equal(newLines(state).length, group);
    });

    it(`${version}: with a version for each package, ${rules} of ${group} packages get a new MINOR version`, () => {
      assert.deepEqual(newLines(own(state)), broken(state), "only a package with a break of its own starts a line");
      assert.equal(broken(state).length, breaks);
      assert.equal(newLines(withCarry(own(state))).length, rules);
      for (const { name, type } of planOf(own(state)).values()) if (!broken(state).includes(name)) assert.equal(type, "patch", `${name} gets a patch`);
    });
  }

  it("0.76.0: without the break of the client, the breaks of the other packages give 16 new MINOR versions", () => {
    const state = own(past("0.76.0"));
    const changesets = state.changesets.map((one) => ({ ...one, releases: one.releases.map(({ name, type }) => ({ name, type: name === CLIENT ? ("patch" as const) : type })) }));
    assert.equal(newLines(withCarry({ ...state, changesets })).length, 16);
  });

  it("0.77.0: a package with no change and no dependent of a change gets no release", () => {
    const plan = planOf(withCarry(own(past("0.77.0"))));
    const open = past("0.77.0").packages.filter((pkg) => pkg.private !== true);
    assert.equal(open.length, 81);
    assert.equal(open.filter(({ name }) => plan.has(name)).length, 28);
  });
});

const pkg = (name: string, more: Partial<PlanPackage> = {}): PlanPackage => ({ name, version: "0.5.2", ...more });
const needs = (...names: string[]): Partial<PlanPackage> => ({ dependencies: Object.fromEntries(names.map((name) => [name, "workspace:^"])) });
const small: PlanState = {
  ignore: ["site"],
  fixed: [],
  packages: [
    pkg(CLIENT),
    pkg("git", needs(CLIENT, "text")),
    pkg("hub", needs("git")),
    pkg("face", { peerDependencies: { [CLIENT]: "workspace:^" } }),
    pkg("text"),
    pkg("one-file", { bundle: true, devDependencies: { [CLIENT]: "workspace:*", git: "workspace:*" } }),
    pkg("site", { private: true, dependencies: { git: "workspace:*" } }),
  ],
  changesets: [],
};
const changed = (type: "minor" | "patch", ...names: string[]): PlanState => ({ ...small, changesets: [{ id: "a", releases: names.map((name) => ({ name, type })) }] });
const versionsOf = (state: PlanState): Record<string, string> => Object.fromEntries([...planOf(state).values()].map(({ name, to }) => [name, to]).sort());

describe("the three rules", () => {
  it("a break of the client gives a new line to each package that reaches it, also through a peer or a different package", () => {
    const state = changed("minor", CLIENT);
    assert.deepEqual(carryOf(state).map(({ id, missing }) => [id, missing.map(({ name }) => name)]), [[CARRY.line, ["face", "git", "hub"]], [CARRY.bundle, ["one-file"]]]);
    assert.deepEqual(versionsOf(withCarry(state)), { [CLIENT]: "0.6.0", face: "0.6.0", git: "0.6.0", hub: "0.6.0", "one-file": "0.5.3" });
  });

  it("a break of a different package gives a patch to its dependents, and the client gets the patch that names the release", () => {
    const state = changed("minor", "git");
    assert.deepEqual(versionsOf(withCarry(state)), { [CLIENT]: "0.5.3", git: "0.6.0", hub: "0.5.3", "one-file": "0.5.3" });
  });

  it("a patch of the client stays in its line: only the package with its code in the built files goes with it", () => {
    assert.deepEqual(versionsOf(withCarry(changed("patch", CLIENT))), { [CLIENT]: "0.5.3", "one-file": "0.5.3" });
  });

  it("the changesets of the rules make the plan complete, and no changeset means no release", () => {
    for (const type of ["minor", "patch"] as const) for (const { name } of small.packages.slice(0, 6)) assert.deepEqual(carryOf(withCarry(changed(type, name))), []);
    assert.deepEqual(carryOf(small), []);
  });

  it("from 1.0.0, a break of the client gives a MAJOR version", () => {
    const state = { ...changed("minor", CLIENT), packages: small.packages.map((one) => ({ ...one, version: "1.4.0" })), changesets: [{ id: "a", releases: [{ name: CLIENT, type: "major" as const }] }] };
    assert.equal(planOf(withCarry(state)).get("hub")?.to, "2.0.0");
  });

  it("a line is what a caret range takes", () => {
    assert.deepEqual(["0.77.3", "0.0.4", "1.2.3", "12.0.0-rc.1"].map(lineOf), ["0.77", "0.0.4", "1", "12"]);
  });
});

/** The packages of npm: the versions of each one, each with the versions of its needs at its publish. */
type Registry = Map<string, { readonly version: string; readonly needs: Readonly<Record<string, string>> }[]>;

const patchOf = (version: string): number => Number(version.split(".")[2]);

/** This function publishes each version that the registry does not have. */
function publish(registry: Registry, { packages }: PlanState): void {
  const now = new Map(packages.map(({ name, version }) => [name, version]));
  for (const { name, version, dependencies, peerDependencies, private: held } of packages) {
    if (held === true || registry.get(name)?.some((one) => one.version === version) === true) continue;
    const ranges = Object.fromEntries(Object.keys({ ...dependencies, ...peerDependencies }).map((needed) => [needed, now.get(needed) as string]));
    registry.set(name, [...(registry.get(name) ?? []), { version, needs: ranges }]);
  }
}

/** This function installs an app as npm does: the newest version in the line of each caret range. It gives the versions of the client. */
function clientsOf(registry: Registry, app: Readonly<Record<string, string>>): Set<string> {
  const copies = new Set<string>();
  const clients = new Set<string>();
  const open = Object.entries(app);
  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    const [name, base] = next;
    const line = (registry.get(name) ?? []).filter(({ version }) => lineOf(version) === lineOf(base) && patchOf(version) >= patchOf(base));
    const newest = line.reduce((best, one) => (patchOf(one.version) > patchOf(best.version) ? one : best));
    if (name === CLIENT) clients.add(newest.version);
    if (copies.has(`${name}@${newest.version}`)) continue;
    copies.add(`${name}@${newest.version}`);
    open.push(...Object.entries(newest.needs));
  }
  return clients;
}

/** This function makes six random releases of the packages of 0.77.0, and gives the count of the clients in an app of each moment. */
function clientsAfterReleases(seed: number, rule: (state: PlanState) => PlanState): number[] {
  const draw: Random = random(seed);
  let state: PlanState = own({ ...past("0.77.0"), changesets: [] });
  const open = state.packages.filter((one) => one.private !== true).map(({ name }) => name);
  const registry: Registry = new Map();
  const apps: Record<string, string>[] = [];
  publish(registry, state);
  for (let release = 0; release < 6; release++) {
    const now = new Map(state.packages.map(({ name, version }) => [name, version]));
    apps.push(Object.fromEntries(draw.sample(open, 3).map((name) => [name, now.get(name) as string])));
    const changesets: PlanChangeset[] = Array.from({ length: draw.int(1, 4) }, (_, at) => ({ id: `c${at}`, releases: [{ name: draw.chance(1 / 6) ? CLIENT : draw.pick(open), type: draw.chance(1 / 2) ? "minor" : "patch" }] }));
    state = released(rule({ ...state, changesets }));
    publish(registry, state);
  }
  return apps.map((app) => clientsOf(registry, app).size);
}

describe("an app with the caret ranges of one moment", () => {
  const seeds = Array.from({ length: 20 }, (_, at) => at + 1);

  it("has one client after each later release", () => {
    for (const seed of seeds) assert.ok(clientsAfterReleases(seed, withCarry).every((count) => count === 1), `seed ${seed}: an app has more than one client`);
  });

  it("gets more than one client when a break of the client gives its dependents only a patch", () => {
    assert.ok(seeds.some((seed) => clientsAfterReleases(seed, (state) => state).some((count) => count > 1)));
  });
});

describe("versionProblems", () => {
  const before = changed("minor", CLIENT);

  it("accepts a commit with no new version, and a version commit of the plan", () => {
    assert.deepEqual(versionProblems(before, before), []);
    assert.deepEqual(versionProblems(before, released(withCarry(before))), []);
  });

  it("fails for the version commit of a plain `changeset version`", () => {
    const problems = versionProblems(before, released(before));
    assert.ok(problems.includes("git has the version 0.5.3, and the plan gives 0.6.0 (before: 0.5.2)"), problems.join("\n"));
  });

  it("fails for a version that a person wrote by hand", () => {
    const after = { ...small, packages: small.packages.map((one) => (one.name === "text" ? { ...one, version: "0.9.0" } : one)) };
    assert.deepEqual(versionProblems(small, after), ["text has the version 0.9.0, and the plan gives 0.5.2 (before: 0.5.2)"]);
  });

  it("leaves out a changeset that still waits, and a package that is new in the commit", () => {
    const late = { id: "late", releases: [{ name: "text", type: "minor" as const }] };
    const after = released(withCarry(before));
    assert.deepEqual(versionProblems({ ...before, changesets: [...before.changesets, late] }, { ...after, changesets: [late], packages: [...after.packages, pkg("new", { version: "0.1.0" })] }), []);
  });
});

describe("`changeset version` with the changesets of the rules", () => {
  // The real command with the settings of this repository, because the plan has its own copy of some settings
  const require = createRequire(join(root, "package.json"));
  const cli = require.resolve("@changesets/cli/package.json");
  const { bin } = JSON.parse(readFileSync(cli, "utf8")) as { readonly bin: { readonly changeset: string } };
  const settings = JSON.parse(readFileSync(join(root, ".changeset", "config.json"), "utf8")) as Record<string, unknown>;

  /** This function writes the small workspace with one changeset, and gives the state before and after the command. */
  function versionCommit(state: PlanState, carry: boolean): { readonly before: PlanState; readonly after: PlanState; readonly log: string } {
    const folder = mkdtempSync(join(tmpdir(), "release-plan-"));
    const write = (path: string, text: string): void => {
      mkdirSync(dirname(join(folder, path)), { recursive: true });
      writeFileSync(join(folder, path), text);
    };
    try {
      write("package.json", JSON.stringify({ name: "small", private: true }));
      write("pnpm-workspace.yaml", "packages:\n  - packages/*\n");
      write("pnpm-lock.yaml", "lockfileVersion: '9.0'\n");
      write(".changeset/config.json", JSON.stringify({ ...settings, ignore: state.ignore, changelog: require.resolve("@changesets/cli/changelog") }));
      for (const { bundle, ...one } of state.packages) write(`packages/${one.name.replace("@procedures/", "")}/package.json`, JSON.stringify({ ...one, ...(bundle === true ? { client: { bundle: {} } } : {}) }));
      for (const { id, releases } of state.changesets) write(`.changeset/${id}.md`, `---\n${releases.map(({ name, type }) => `"${name}": ${type}\n`).join("")}---\n\nA change.\n`);
      // The files of an earlier start do not stay
      write(`.changeset/${CARRY.line}.md`, '---\n"text": minor\n---\n\nOld.\n');
      if (carry) writeCarry(folder);
      else rmSync(join(folder, ".changeset", `${CARRY.line}.md`));
      const before = stateOf(filesOnDisk(folder));
      execFileSync(process.execPath, [join(dirname(cli), bin.changeset), "version"], { cwd: folder, stdio: "pipe" });
      const log = join(folder, "packages", "hub", "CHANGELOG.md");
      return { before, after: stateOf(filesOnDisk(folder)), log: existsSync(log) ? readFileSync(log, "utf8") : "" };
    } finally {
      rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
    }
  }

  for (const [type, name] of [["minor", CLIENT], ["minor", "git"], ["patch", "text"]] as const) {
    it(`gives the versions of the plan for a ${type} of ${name}`, () => {
      const state = changed(type, name);
      const { before, after } = versionCommit(state, true);
      const expected = released(withCarry(state));
      assert.deepEqual(Object.fromEntries(after.packages.map((one) => [one.name, one.version])), Object.fromEntries(expected.packages.map((one) => [one.name, one.version]).sort()));
      assert.deepEqual(after.changesets, [], "the command removes each changeset");
      assert.deepEqual(versionProblems({ ...before, changesets: state.changesets }, after), []);
    });
  }

  it("writes the reason of a new line into the change log of a dependent", () => {
    assert.match(versionCommit(changed("minor", CLIENT), true).log, /## 0\.6\.0[^]*breaking changes only through `@procedures\/client`/);
  });

  it("without the rules, the check finds the version commit", () => {
    const { before, after } = versionCommit(changed("minor", CLIENT), false);
    assert.ok(versionProblems(before, after).length > 0);
  });
});

describe("settingsProblems", () => {
  it("fails for a group, for an ignored name with no package, and for an exact range of a public package", () => {
    assert.deepEqual(settingsProblems(small), []);
    assert.match(settingsProblems({ ...small, fixed: [["git", "text"]] }).join(), /"fixed" group/);
    assert.match(settingsProblems({ ...small, ignore: ["gone"] }).join(), /ignores gone/);
    const exact = { ...small, packages: [...small.packages, pkg("exact", { dependencies: { text: "workspace:*" } })] };
    assert.deepEqual(settingsProblems(exact), ["exact: dependencies.text is workspace:*. Use workspace:^, so an app gets one copy of text"]);
  });
});

describe("this repository", () => {
  const state = stateOf(filesOnDisk(root));

  it("has the settings of a version for each package", () => {
    assert.ok(state.packages.length > 100 && dependentsOf(CLIENT, state.packages).size > 100);
    assert.deepEqual(settingsProblems(state), []);
  });
});
