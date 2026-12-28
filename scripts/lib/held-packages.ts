// The held packages: the packages that no release publishes now.
//
// npm trusts the release workflow only for a package that it has, so the first publish of a package
// is a step of the owner. A public package that npm does not have fails the job "publish" of each
// release. Such a package is held: it is `private`, and .changeset/held-packages.json names it with
// a reason. Changesets still gives it a version for each of its changes, as for a public package.
//
// npm cannot install a published package that needs a held one. So such a package is held too.
// packages/documentation/RELEASE.md tells how a package comes back.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { orderedPackages, root, workspacePackages, type Manifest, type PublicPackage } from "./workspace.ts";

/** The path of the list, from the root of the repository. */
export const HELD_FILE = ".changeset/held-packages.json";

/** Why a package is held: npm does not have it, or it needs a held package. */
export type HeldReason = "first-publish" | "needs-held";

/** One entry of the list. */
export interface HeldPackage {
  readonly reason: HeldReason;
  /** The day of the hold, as `YYYY-MM-DD`. */
  readonly since: string;
}

/** The held packages by their names. */
export type HeldPackages = Readonly<Record<string, HeldPackage>>;

/** The data that the check reads. */
export interface HeldInput {
  readonly manifests: readonly Manifest[];
  /** The packages that Changesets gives no version (`ignore` of `.changeset/config.json`): the apps. */
  readonly ignore: readonly string[];
  readonly held: HeldPackages;
}

/** The fields whose packages npm installs with a package, or asks a user to install. */
const INSTALLED = ["dependencies", "peerDependencies", "optionalDependencies"] as const;

/** This function gives the packages that npm needs for a manifest: each name one time, in name order. */
function neededBy(manifest: Manifest): string[] {
  return [...new Set(INSTALLED.flatMap((field) => Object.keys(manifest[field] ?? {})))].sort();
}

/** This function gives the problems of the list against the manifests and the ignored packages. It asks no registry. */
export function heldProblems({ manifests, ignore, held }: HeldInput): string[] {
  const problems: string[] = [];
  const byName = new Map(manifests.map((manifest) => [manifest.name as string, manifest]));
  const ignored = new Set(ignore);
  const isHeld = (name: string): boolean => Object.hasOwn(held, name);

  for (const [name, { reason, since }] of Object.entries(held)) {
    const manifest = byName.get(name);
    if (manifest === undefined) {
      problems.push(`${name} is held, but no package of packages/ has this name`);
      continue;
    }
    if (reason !== "first-publish" && reason !== "needs-held") problems.push(`${name} is held with the unknown reason ${JSON.stringify(reason)}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) problems.push(`${name} is held, but "since" is not a day (YYYY-MM-DD)`);
    if (manifest.private !== true) problems.push(`${name} is held, but its package.json has no "private": true`);
    if (ignored.has(name)) problems.push(`${name} is held, but Changesets ignores it (.changeset/config.json), so it gets no version`);
    if (reason === "needs-held" && !neededBy(manifest).some(isHeld)) problems.push(`${name} is held with the reason needs-held, but it needs no held package: take it off the list`);
  }

  for (const [name, manifest] of byName) {
    if (manifest.private === true) {
      if (!ignored.has(name) && !isHeld(name)) problems.push(`${name} is private, but the list does not name it, and Changesets does not ignore it (.changeset/config.json)`);
      continue;
    }
    for (const needed of neededBy(manifest)) {
      if (byName.get(needed)?.private === true || isHeld(needed)) problems.push(`${name} is published, but it needs ${needed}, which no release publishes: npm cannot install it`);
    }
  }
  return problems;
}

/** What npm tells about the packages. */
export interface RegistryProblems {
  /** The public packages that npm does not have. Each one fails the job "publish" of a release. */
  readonly missing: readonly string[];
  /** The packages that wait for a first publish, and that npm has now. */
  readonly arrived: readonly string[];
}

/** This function compares the list with npm. `onNpm` tells if npm has a version of a package. */
export async function registryProblems(manifests: readonly Manifest[], held: HeldPackages, onNpm: (name: string) => Promise<boolean>): Promise<RegistryProblems> {
  const open = manifests.filter((manifest) => manifest.private !== true).map((manifest) => manifest.name as string);
  const waiting = Object.keys(held).filter((name) => held[name]?.reason === "first-publish");
  const names = [...open, ...waiting];
  const has = new Map(await Promise.all(names.map(async (name) => [name, await onNpm(name)] as const)));
  return { missing: open.filter((name) => !has.get(name)), arrived: waiting.filter((name) => has.get(name)) };
}

/**
 * This function tells if npm has a real version of a package. A staged first publish makes the
 * package with the placeholder version `0.0.0-stage`, which is not a release. A failed request
 * gets two more tries. Then the function throws: a registry that is down is not an absent package.
 */
export async function isOnNpm(name: string, get: (url: string, init: RequestInit) => Promise<Response> = fetch): Promise<boolean> {
  let failure = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await get(`https://registry.npmjs.org/${name.replaceAll("/", "%2f")}`, { headers: { accept: "application/vnd.npm.install-v1+json" } });
      if (response.status === 404) return false;
      if (response.ok) {
        const latest = ((await response.json()) as { "dist-tags"?: { latest?: string } })["dist-tags"]?.latest;
        return latest !== undefined && latest !== "0.0.0-stage";
      }
      failure = `HTTP ${response.status}`;
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
  }
  throw new Error(`The registry gave no answer for ${name}: ${failure}`);
}

/** This function reads the list. A repository with no list holds no package. */
export function readHeldPackages(folder: string = root): HeldPackages {
  const file = join(folder, HELD_FILE);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as { packages: HeldPackages }).packages : {};
}

/**
 * This function gives the public packages and the held ones, with the dependencies first. The checks
 * of a package as a user gets it read them all, so a held package is ready when it comes back.
 */
export function groupPackages(): PublicPackage[] {
  const held = readHeldPackages();
  return orderedPackages((manifest) => manifest.private !== true || Object.hasOwn(held, manifest.name as string));
}

/** This function reads the manifests, the ignored packages and the list of this repository. */
export function readHeldInput(): HeldInput {
  const config = JSON.parse(readFileSync(join(root, ".changeset", "config.json"), "utf8")) as { ignore?: readonly string[] };
  return { manifests: workspacePackages().map(({ manifest }) => manifest), ignore: config.ignore ?? [], held: readHeldPackages() };
}

/** The result of the check of this repository. */
export interface HeldCheck {
  readonly problems: readonly string[];
  /** What a person can repair later. It does not fail the check. */
  readonly warnings: readonly string[];
  readonly held: number;
}

/** This function checks the list of this repository. With `npm`, it also asks npm for each package. */
export async function checkHeldPackages({ npm }: { readonly npm: boolean }): Promise<HeldCheck> {
  const input = readHeldInput();
  const { missing, arrived } = npm ? await registryProblems(input.manifests, input.held, isOnNpm) : { missing: [], arrived: [] };
  return {
    problems: [...heldProblems(input), ...missing.map((name) => `${name} is public, but npm does not have it: hold it in ${HELD_FILE}, or do its first publish`)],
    warnings: arrived.map((name) => `npm has ${name} now: take it off ${HELD_FILE}`),
    held: Object.keys(input.held).length,
  };
}
