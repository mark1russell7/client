// The release plan: which packages get a new version from the changesets, and what the caret ranges of an app do
// with it.
//
// Each package has a version of its own. Changesets makes the plan (`@changesets/assemble-release-plan`, the library
// of `changeset version`), and this module adds the three rules that Changesets does not know:
//
// 1. One line of the client. A line is the set of versions that one caret range takes: `0.77.x`, or `1.x.x`. The
//    packages are parts of a host that has the client, so an app must have one copy of it. After a break of the
//    client, a dependent needs the new line of the client. If the dependent gets only a patch, an app with the caret
//    ranges of the old line gets two copies of the client. So each package that reaches the client also gets a new
//    line. Then the caret ranges of an app hold its old line until the app raises them all.
// 2. A package with the code of others in its built files (`client.bundle`) gets a release with them. npm installs
//    nothing with such a package, so no caret range brings the change to its users.
// 3. Each release has the client. Its version is the name of the release: a push of its new version starts the
//    publish (release.yml), and its GitHub release is the latest one.

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assembleReleasePlan } from "@changesets/assemble-release-plan";
import { parseChangesetFile } from "@changesets/parse";
import type { Manifest } from "./workspace.ts";

/** The package that an app must have one time. */
export const CLIENT = "@procedures/client";

/** The changesets that `scripts/release-plan.ts --carry` writes, by the rule that needs them. */
export const CARRY = {
  line: "carry-line-of-the-client",
  bundle: "carry-code-in-a-bundle",
  release: "carry-name-of-the-release",
} as const;

const NEEDS = ["dependencies", "peerDependencies", "optionalDependencies", "devDependencies"] as const;
/** The fields that npm reads when it installs a package. */
const INSTALLED = ["dependencies", "peerDependencies", "optionalDependencies"] as const;

export type Bump = "major" | "minor" | "patch" | "none";

/** One package of the workspace: the fields that the plan reads. The needs name only packages of the workspace. */
export interface PlanPackage {
  readonly name: string;
  readonly version: string;
  readonly private?: true;
  /** This value is true when the built files hold the code of other packages. */
  readonly bundle?: true;
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
  readonly optionalDependencies?: Readonly<Record<string, string>>;
  readonly devDependencies?: Readonly<Record<string, string>>;
}

/** One changeset: its file name without `.md`, and the bump of each package that it names. */
export interface PlanChangeset {
  readonly id: string;
  readonly releases: readonly { readonly name: string; readonly type: Bump }[];
}

/** What the plan reads: the packages, the changesets that wait, and the settings of `.changeset/config.json`. */
export interface PlanState {
  /** The packages that Changesets gives no version. */
  readonly ignore: readonly string[];
  /** The groups whose packages have one version together. */
  readonly fixed: readonly (readonly string[])[];
  readonly packages: readonly PlanPackage[];
  readonly changesets: readonly PlanChangeset[];
}

/** The new version of one package. */
export interface PlannedRelease {
  readonly name: string;
  readonly type: Exclude<Bump, "none">;
  readonly from: string;
  readonly to: string;
}

/** This function gives the line of a version: the versions that the caret range of the version takes. */
export function lineOf(version: string): string {
  const [major = "", minor = "", patch = ""] = version.split(/[.+-]/);
  if (major !== "0") return major;
  return minor === "0" ? `0.0.${patch}` : `0.${minor}`;
}

/** This function tells if a release starts a new line, which the caret ranges of the users do not take. */
export const startsLine = ({ from, to }: PlannedRelease): boolean => lineOf(from) !== lineOf(to);

/** This function gives the release of each package from the changesets, as `changeset version` makes it. */
export function planOf({ ignore, fixed, packages, changesets }: PlanState): Map<string, PlannedRelease> {
  const groups = fixed.map((group) => [...group]);
  const plan = assembleReleasePlan(
    changesets.map(({ id, releases }) => ({ id, summary: "", releases: releases.map((release) => ({ ...release })) })),
    {
      tool: "pnpm",
      rootDir: "/",
      // Without a root, Changesets finds no dependents
      rootPackage: { dir: "/", relativeDir: ".", packageJson: { name: "the root of the workspace", version: "0.0.0", private: true } },
      packages: packages.map((pkg) => ({ dir: `/packages/${pkg.name}`, relativeDir: `packages/${pkg.name}`, packageJson: pkg })),
    } as unknown as Parameters<typeof assembleReleasePlan>[1],
    {
      ignore: [...ignore],
      fixed: groups,
      linked: [],
      privatePackages: { version: true, tag: false },
      updateInternalDependencies: "patch",
      bumpVersionsWithWorkspaceProtocolOnly: false,
      ___experimentalUnsafeOptions_WILL_CHANGE_IN_PATCH: { updateInternalDependents: "out-of-range" },
    } as unknown as Parameters<typeof assembleReleasePlan>[2],
    undefined,
  );
  const releases = new Map<string, PlannedRelease>();
  for (const { name, type, oldVersion, newVersion } of plan.releases) {
    if (type !== "none") releases.set(name, { name, type, from: oldVersion, to: newVersion });
  }
  return releases;
}

/** This function gives each package that npm installs together with `target`, directly or through other packages. */
export function dependentsOf(target: string, packages: readonly PlanPackage[]): Set<string> {
  const users = new Map<string, string[]>();
  for (const pkg of packages) {
    for (const needed of INSTALLED.flatMap((field) => Object.keys(pkg[field] ?? {}))) users.set(needed, [...(users.get(needed) ?? []), pkg.name]);
  }
  const found = new Set<string>();
  const open = [target];
  for (let name = open.pop(); name !== undefined; name = open.pop()) {
    for (const user of users.get(name) ?? []) {
      if (found.has(user) || user === target) continue;
      found.add(user);
      open.push(user);
    }
  }
  return found;
}

/** One release that the changesets do not have, and that the rules need. */
export interface MissingRelease {
  readonly name: string;
  readonly type: "major" | "minor" | "patch";
  /** The packages whose release makes this one necessary. */
  readonly because: readonly string[];
}

/** This function gives the packages that stay on their line when the client starts a new one. */
export function missingLines(state: PlanState): MissingRelease[] {
  const plan = planOf(state);
  const client = plan.get(CLIENT);
  if (client === undefined || !startsLine(client)) return [];
  const users = dependentsOf(CLIENT, state.packages);
  return state.packages
    .filter(({ name }) => {
      const release = plan.get(name);
      return users.has(name) && !state.ignore.includes(name) && (release === undefined || !startsLine(release));
    })
    .map(({ name, version }) => ({ name, type: version.startsWith("0.") ? "minor" : "major", because: [CLIENT] }) satisfies MissingRelease)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** This function gives the packages with the code of a released package in their built files, and with no release. */
export function missingBundles(state: PlanState): MissingRelease[] {
  // The changeset that names the release changes no code
  const plan = planOf({ ...state, changesets: state.changesets.filter(({ id }) => id !== CARRY.release) });
  const byName = new Map(state.packages.map((pkg) => [pkg.name, pkg]));
  return state.packages.flatMap((pkg) => {
    if (pkg.bundle !== true || plan.has(pkg.name) || state.ignore.includes(pkg.name)) return [];
    // The bundler reads the packages of the bundle too, with all that they need
    const inside = new Set<string>();
    const open = Object.keys(pkg.devDependencies ?? {});
    for (let name = open.pop(); name !== undefined; name = open.pop()) {
      if (inside.has(name)) continue;
      inside.add(name);
      open.push(...Object.keys(byName.get(name)?.dependencies ?? {}));
    }
    const because = [...inside].filter((name) => plan.has(name)).sort();
    return because.length === 0 ? [] : [{ name: pkg.name, type: "patch", because } satisfies MissingRelease];
  });
}

/** This function gives the client when a release has other packages and not the client. */
export function missingClient(state: PlanState): MissingRelease[] {
  const plan = planOf(state);
  if (plan.size === 0 || plan.has(CLIENT) || !state.packages.some(({ name }) => name === CLIENT)) return [];
  return [{ name: CLIENT, type: "patch", because: [...plan.keys()].sort() }];
}

/** One changeset that the rules add, with its packages. */
export interface Carry {
  readonly id: (typeof CARRY)[keyof typeof CARRY];
  readonly missing: readonly MissingRelease[];
}

/** This function gives the changesets that the three rules add. */
export function carryOf(state: PlanState): Carry[] {
  const carry: Carry[] = [];
  let next = state;
  for (const [id, rule] of [[CARRY.line, missingLines], [CARRY.bundle, missingBundles], [CARRY.release, missingClient]] as const) {
    const missing = rule(next);
    if (missing.length === 0) continue;
    carry.push({ id, missing });
    next = withChangesets(next, [{ id, missing }]);
  }
  return carry;
}

const withChangesets = (state: PlanState, carry: readonly Carry[]): PlanState => ({
  ...state,
  changesets: [...state.changesets, ...carry.map(({ id, missing }) => ({ id, releases: missing.map(({ name, type }) => ({ name, type })) }))],
});

/** This function gives the state with the changesets that the three rules add. */
export const withCarry = (state: PlanState): PlanState => withChangesets(state, carryOf(state));

/**
 * This function compares two states of the repository: before and after a commit. When the commit gives new versions,
 * they must be the versions of the plan with the three rules. A plain `changeset version` does not know the rules.
 * A changeset that still waits after the commit is not a part of its release.
 */
export function versionProblems(before: PlanState, after: PlanState): string[] {
  const versions = new Map(after.packages.map(({ name, version }) => [name, version]));
  // A package that is new or gone in the commit has no version to compare
  const known = before.packages.filter(({ name }) => versions.has(name));
  if (known.every(({ name, version }) => versions.get(name) === version)) return [];
  const waits = new Set(after.changesets.map(({ id }) => id));
  const plan = planOf(withCarry({ ...before, changesets: before.changesets.filter(({ id }) => !waits.has(id)) }));
  return known.flatMap(({ name, version }) => {
    const expected = plan.get(name)?.to ?? version;
    const found = versions.get(name) as string;
    return found === expected ? [] : [`${name} has the version ${found}, and the plan gives ${expected} (before: ${version})`];
  });
}

/**
 * This function gives the problems of the settings. A group gives a new line to a package with no break of its own.
 * A public package needs the packages of the workspace with `workspace:^`, because an exact range gives an app one
 * more copy after each patch.
 */
export function settingsProblems({ fixed, ignore, packages }: PlanState): string[] {
  const problems: string[] = [];
  const names = new Set(packages.map(({ name }) => name));
  if (fixed.length > 0) problems.push('.changeset/config.json has a "fixed" group: each package has a version of its own');
  for (const name of ignore) if (!names.has(name)) problems.push(`.changeset/config.json ignores ${name}, and no package has this name`);
  for (const pkg of packages) {
    if (pkg.private === true) continue;
    for (const field of INSTALLED) {
      for (const [name, range] of Object.entries(pkg[field] ?? {})) {
        if (range !== "workspace:^") problems.push(`${pkg.name}: ${field}.${name} is ${range}. Use workspace:^, so an app gets one copy of ${name}`);
      }
    }
  }
  return problems;
}

/** The files that the plan reads: the text by the path from the root of the repository. */
type Files = ReadonlyMap<string, string>;

const isPlanFile = (path: string): boolean => /^packages\/[^/]+\/package\.json$/.test(path) || path === ".changeset/config.json" || (/^\.changeset\/[^/]+\.md$/.test(path) && path !== ".changeset/README.md");

/** This function reads the state from the text of the files. */
export function stateOf(files: Files): PlanState {
  const config = JSON.parse(files.get(".changeset/config.json") ?? "{}") as { readonly ignore?: readonly string[]; readonly fixed?: readonly (readonly string[])[] };
  const manifests = [...files].filter(([path]) => path.endsWith("/package.json")).map(([, text]) => JSON.parse(text) as Manifest & { readonly name: string; readonly version: string });
  const names = new Set(manifests.map(({ name }) => name));
  return {
    ignore: config.ignore ?? [],
    fixed: config.fixed ?? [],
    packages: manifests
      .map((manifest) => {
        const needs = NEEDS.flatMap((field) => {
          const inside = Object.entries((manifest[field] ?? {}) as Record<string, string>).filter(([name]) => names.has(name));
          return inside.length === 0 ? [] : [[field, Object.fromEntries(inside)] as const];
        });
        const bundle = (manifest["client"] as { readonly bundle?: unknown } | undefined)?.bundle !== undefined;
        return { name: manifest.name, version: manifest.version, ...(manifest.private === true ? { private: true as const } : {}), ...(bundle ? { bundle: true as const } : {}), ...Object.fromEntries(needs) };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
    changesets: [...files]
      .filter(([path]) => path.endsWith(".md"))
      .map(([path, text]) => ({ id: path.slice(".changeset/".length, -".md".length), releases: parseChangesetFile(text).releases.map(({ name, type }) => ({ name, type })) }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };
}

/** This function reads the files of the working tree. */
export function filesOnDisk(root: string): Files {
  const paths = [...readdirSync(join(root, "packages")).map((dir) => `packages/${dir}/package.json`), ...readdirSync(join(root, ".changeset")).map((file) => `.changeset/${file}`)];
  const files = new Map<string, string>();
  for (const path of paths.filter(isPlanFile)) {
    try {
      files.set(path, readFileSync(join(root, path), "utf8"));
    } catch (error) {
      // A folder with no package.json is not a package, for example the rest of a removed one
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  return files;
}

/** The text of each changeset: it goes into the change log of each package that the changeset names. */
const TEXTS: Readonly<Record<Carry["id"], string>> = {
  [CARRY.line]: `This version has breaking changes only through \`${CLIENT}\`: it needs the new version of it. Raise all the \`@procedures\` packages of an app together. Then the app has one copy of the client.`,
  [CARRY.bundle]: "The one-file build has the new code of the packages in it.",
  [CARRY.release]: "This release has changes of other packages only.",
};

const changesetText = ({ id, missing }: Carry): string => `---\n${missing.map(({ name, type }) => `"${name}": ${type}\n`).join("")}---\n\n${TEXTS[id]}\n`;

/** This function writes the changesets of the rules for `changeset version`. It gives the state without them. */
export function writeCarry(root: string): PlanState {
  const ids: ReadonlySet<string> = new Set(Object.values(CARRY));
  const state = stateOf(filesOnDisk(root));
  const own = { ...state, changesets: state.changesets.filter(({ id }) => !ids.has(id)) };
  const file = (id: string): string => join(root, ".changeset", `${id}.md`);
  // The files of an earlier start are old when the changesets changed since then
  for (const id of ids) rmSync(file(id), { force: true });
  for (const carry of carryOf(own)) writeFileSync(file(carry.id), changesetText(carry));
  return own;
}

/** This function reads the files of a commit. One git process gives the text of them all. */
export function filesOfCommit(root: string, commit: string): Files {
  const git = (args: readonly string[], input?: string): Buffer => execFileSync("git", ["-C", root, ...args], { ...(input === undefined ? {} : { input }), maxBuffer: 1 << 28 });
  const paths = git(["ls-tree", "-r", "--name-only", commit, "packages", ".changeset"]).toString("utf8").split("\n").filter(isPlanFile);
  const out = git(["cat-file", "--batch"], paths.map((path) => `${commit}:${path}\n`).join(""));
  const files = new Map<string, string>();
  let at = 0;
  for (const path of paths) {
    // Each object is a line "<id> <type> <bytes>", its bytes and a line end
    const end = out.indexOf("\n", at);
    const bytes = Number(out.toString("utf8", at, end).split(" ")[2]);
    files.set(path, out.toString("utf8", end + 1, end + 1 + bytes));
    at = end + 1 + bytes + 1;
  }
  return files;
}
