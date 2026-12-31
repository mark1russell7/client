// The first publishes: the order of the held packages, and the steps before and after a sitting.
//
// Only the owner can do the first publish of a package, in a terminal with the 2FA. npm refuses the
// new packages of one account after about 25 in 24 hours. So the held packages have an order in
// .changeset/first-publish-order.json: groups, and one group is one sitting of the owner.
//
// The states of a held package (scripts/lib/held-packages.ts tells why a package is held):
//   closed   it is `private`. npm refuses to publish it, also by hand
//   open     its group is ready for the sitting: it has no `private`. The list of the held packages
//            still names it, so no release publishes it
// After the first publish, `takeBack()` removes the package from the list, and the release takes it.
// The place of the package keeps the day (`published`). Thus a package that leaves the list with no
// first publish is a problem that the check finds without npm.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HELD_FILE, neededBy, type HeldInput, type HeldPackages } from "./held-packages.ts";
import { WORKFLOW, type TrustRead } from "./npm-trust.ts";
import { root, type Manifest } from "./workspace.ts";

/** The path of the order, from the root of the repository. */
export const ORDER_FILE = ".changeset/first-publish-order.json";

/** The highest count of packages in a group. It keeps some new packages free for the other repositories of the account. */
export const GROUP_SIZE = 22;

/** The count of new packages after which npm refused each new package of the account (2026-10-12). */
export const NEW_PACKAGE_LIMIT = 25;

/** The place of one package in the order, with its reason. */
export interface Place {
  readonly name: string;
  readonly why: string;
  /** The day on which the owner took the package off the list, as `YYYY-MM-DD`. npm has the package from then on. */
  readonly published?: string;
}

/** The groups by their names, in the order of the sittings. */
export type PublishOrder = Readonly<Record<string, readonly Place[]>>;

/** This function reads the order. A repository with no order has no group. */
export function readPublishOrder(folder: string = root): PublishOrder {
  const file = join(folder, ORDER_FILE);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as { groups: PublishOrder }).groups : {};
}

/** This function gives the problems of the order against the manifests and the list of the held packages. */
export function orderProblems(order: PublishOrder, { manifests, held }: Pick<HeldInput, "manifests" | "held">): string[] {
  const problems: string[] = [];
  const byName = new Map(manifests.map((manifest) => [manifest.name as string, manifest]));
  const places = Object.entries(order).flatMap(([group, list]) => list.map((place) => ({ group, ...place })));
  const at = new Map<string, number>();
  for (const [index, { name, why, published }] of places.entries()) {
    if (at.has(name)) problems.push(`${ORDER_FILE} names ${name} two times`);
    else at.set(name, index);
    if (!byName.has(name)) problems.push(`${ORDER_FILE} names ${name}, but no package of packages/ has this name`);
    if (typeof why !== "string" || why.trim() === "") problems.push(`${ORDER_FILE} gives no reason for the place of ${name}`);
    if (published === undefined && byName.has(name) && !Object.hasOwn(held, name)) problems.push(`${name} waits for its first publish in ${ORDER_FILE}, but ${HELD_FILE} does not name it: the next release takes it and fails`);
    if (published !== undefined && Object.hasOwn(held, name)) problems.push(`${name} has the day of its first publish in ${ORDER_FILE}, but ${HELD_FILE} still names it`);
  }
  for (const [group, list] of Object.entries(order)) {
    if (list.length > GROUP_SIZE) problems.push(`The group ${group} of ${ORDER_FILE} has ${list.length} packages, and a sitting has ${GROUP_SIZE} or fewer`);
    // A group with only some open packages stops the sitting in its middle
    const waiting = list.filter(({ name }) => Object.hasOwn(held, name));
    const closed = waiting.filter(({ name }) => byName.get(name)?.private === true);
    if (closed.length > 0 && closed.length < waiting.length) problems.push(`The group ${group} of ${ORDER_FILE} is open only in part. These packages still have "private": true: ${closed.map(({ name }) => name).join(", ")}`);
  }
  for (const [name, { reason }] of Object.entries(held)) {
    if (reason !== "first-publish") continue;
    const place = at.get(name);
    if (place === undefined) {
      problems.push(`${name} waits for its first publish, but it has no place in ${ORDER_FILE}`);
      continue;
    }
    for (const needed of neededBy(byName.get(name) ?? {})) {
      const before = at.get(needed);
      if (Object.hasOwn(held, needed) && before !== undefined && before > place) problems.push(`${ORDER_FILE} has ${name} before ${needed}, but ${name} needs ${needed}`);
    }
  }
  return problems;
}

/** What the check of a sitting reads. */
export interface Sitting {
  /** The name of the group. */
  readonly group: string;
  /** The packages, in the order of their publish. */
  readonly names: readonly string[];
  readonly manifests: readonly Manifest[];
  /** This function tells if npm has a version of a package in a range. */
  readonly npmHas: (name: string, range: string) => Promise<boolean>;
}

/** This function gives the range that pnpm writes into the archive for a dependency of the workspace. */
function packedRange(range: string, version: string): string {
  const written = range.replace(/^workspace:/, "");
  return written === "*" ? version : written === "^" || written === "~" ? `${written}${version}` : written;
}

/** This function gives the reasons to stop a sitting before its first publish, in plain text. */
export async function sittingProblems({ group, names, manifests, npmHas }: Sitting): Promise<string[]> {
  if (names.length > NEW_PACKAGE_LIMIT) return [`The group ${group} has ${names.length} packages. npm refuses the new packages of one account after about ${NEW_PACKAGE_LIMIT} in 24 hours. Make the group smaller in ${ORDER_FILE}.`];
  const problems: string[] = [];
  const byName = new Map(manifests.map((manifest) => [manifest.name as string, manifest]));
  const asked = new Map<string, Promise<boolean>>();
  const has = (name: string, range: string): Promise<boolean> => {
    const key = `${name}@${range}`;
    const answer = asked.get(key) ?? npmHas(name, range);
    asked.set(key, answer);
    return answer;
  };
  for (const [index, name] of names.entries()) {
    const manifest = byName.get(name);
    if (manifest === undefined) {
      problems.push(`${name}: no package of packages/ has this name.`);
      continue;
    }
    if (manifest.private === true) problems.push(`${name} still has "private": true, and npm refuses a private package. Open its group first: node scripts/first-publish.ts --open ${group}`);
    const ranges = { ...manifest.optionalDependencies, ...manifest.peerDependencies, ...manifest.dependencies };
    for (const needed of neededBy(manifest)) {
      if (names.slice(0, index).includes(needed)) continue;
      const own = byName.get(needed);
      const range = own === undefined ? (ranges[needed] as string) : packedRange(ranges[needed] as string, own.version as string);
      if (await has(needed, range)) continue;
      const cure = names.includes(needed) ? "It comes later in the group: change the order." : own === undefined ? "Publish it first." : "Publish it with a release first, or put it before this package.";
      problems.push(`${name} needs ${needed}@${range}, and npm does not have it. ${cure}`);
    }
  }
  return problems;
}

/** The fields that npm installs for a user. An exact range there gives an app two copies of a package. */
const RANGES = ["dependencies", "peerDependencies", "optionalDependencies"] as const;

/** This function gives the manifest of a package that npm accepts: with no `private`, and with caret ranges of the workspace. */
export function openManifest(manifest: Manifest): Manifest {
  const { private: _closed, ...open } = manifest;
  const caret = (ranges: Readonly<Record<string, string>>): Record<string, string> =>
    Object.fromEntries(Object.entries(ranges).map(([name, range]) => [name, range === "workspace:*" ? "workspace:^" : range]));
  return Object.fromEntries(Object.entries(open).map(([field, value]) => [field, (RANGES as readonly string[]).includes(field) ? caret(value as Record<string, string>) : value]));
}

/** What changes after a sitting. */
export interface TakenBack {
  /** The packages that npm has now: the list of the held packages no longer names them. */
  readonly published: readonly string[];
  /** The packages that needed them, and that need no held package now. They lose their flag `private`. */
  readonly freed: readonly string[];
  /** The packages that npm still does not have, or that have no trust. */
  readonly waiting: readonly string[];
}

/** This function tells which held packages come back. `ready` has the packages that npm has now and that trust the release workflow. */
export function takeBack(names: readonly string[], { manifests, held }: Pick<HeldInput, "manifests" | "held">, ready: ReadonlySet<string>): TakenBack {
  const waits = names.filter((name) => held[name]?.reason === "first-publish");
  const gone = new Set(waits.filter((name) => ready.has(name)));
  const byName = new Map(manifests.map((manifest) => [manifest.name as string, manifest]));
  // A freed package can free the next one
  for (let count = -1; count !== gone.size; ) {
    count = gone.size;
    for (const [name, { reason }] of Object.entries(held)) {
      if (reason === "needs-held" && neededBy(byName.get(name) ?? {}).every((needed) => !Object.hasOwn(held, needed) || gone.has(needed))) gone.add(name);
    }
  }
  return {
    published: waits.filter((name) => gone.has(name)),
    freed: [...gone].filter((name) => held[name]?.reason === "needs-held").sort(),
    waiting: waits.filter((name) => !gone.has(name)),
  };
}

/**
 * This function gives the line for a package that does not come back yet, with its cause. `trust` is absent when npm does not have the package.
 * A refused read is not an absent trust: a new trust is then the wrong step.
 */
export function waitingLine(name: string, trust: TrustRead | undefined, group: string): string {
  if (trust === undefined) return `wait  ${name}: npm does not have it`;
  if (trust.state === "no-read") return `no read  ${name}: ${trust.why}`;
  return `wait  ${name}: it does not trust ${WORKFLOW}. Start node scripts/npm-bootstrap.ts --group ${group} --trust`;
}

/** This function gives the text of the list of the held packages without some of them. */
export function heldTextWithout(text: string, names: readonly string[]): string {
  const { reasons, packages } = JSON.parse(text) as { reasons: Record<string, string>; packages: HeldPackages };
  const lines = (entries: readonly (readonly [string, unknown])[], write: (value: unknown) => string): string =>
    entries.length === 0 ? "{}" : `{\n${entries.map(([key, value]) => `    ${JSON.stringify(key)}: ${write(value)}`).join(",\n")}\n  }`;
  const left = Object.entries(packages).filter(([name]) => !names.includes(name));
  return `{\n  "reasons": ${lines(Object.entries(reasons), JSON.stringify)},\n  "packages": ${lines(left, (value) => JSON.stringify(value, null, 1).replace(/\n */g, " "))}\n}\n`;
}

/** This function gives the text of the order with the day of the first publish for some packages. The file has one line for each place. */
export function orderTextWith(text: string, names: readonly string[], day: string): string {
  const changed = text.split("\n").map((line) => (names.some((name) => line.includes(`{ "name": ${JSON.stringify(name)},`)) ? line.replace(/ \}(,?)$/, (_end, comma: string) => `, "published": "${day}" }${comma}`) : line));
  return changed.join("\n");
}

/**
 * This function gives the changeset of a group after its sitting. Without a new version, no release
 * publishes the packages, and npm deletes their trusted publishers after 48 hours.
 */
export function releaseChangeset(names: readonly string[]): string {
  return `---\n${names.map((name) => `"${name}": patch\n`).join("")}---\n\nThe release workflow publishes the package from this version. The version before it was the first one on npm.\n`;
}
