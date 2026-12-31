// A package that passes an identity value of service has service as a peer (roadmap CLI-117).
//
// Service keeps some state for each copy of the package, in a WeakMap keyed by an object. A
// lifecycle keys the late holds of its drains, and an HTTP answer keys its owner. A value of one
// copy thus fails in the other copy: a builder of one copy that goes to `run()` of the other copy
// does not see its drains (SYS-93). Two copies come when an app links service in its workspace and
// installs a client package from npm with service as a plain dependency.
//
// A package whose public API takes or gives such a value has service in peerDependencies, so the
// app and the package use one copy. A plain shape (a `Clock`, a `Backoff`) works the same from two
// copies, so service stays a plain dependency there.
//
// For each public package, this script reads the names that its built .d.ts files import from
// service and its subpaths. A name counts when it is an identity type and its API report
// (test/api/public-api.txt) holds it as a word. Each such package must have service in
// peerDependencies and not in dependencies.
//
// The identity types are `IDENTITY_TYPES` of service (0.6.7 and later). A test in service computes
// that list from its declarations, so a new identity type of service reaches this check by itself.
//
// The script also reads pnpm-lock.yaml: each package of this workspace, and each package of npm that it
// installs, uses one copy of service. A copy is a version with its set of peers, so two ranges that
// overlap, or one package with another peer, make a second copy too. OWN_COPY has the exceptions.
//
// Start it after `pnpm build`: node scripts/check-identity-peers.ts. Exit code 1 on a failure.
// The tests of the check: node --test scripts/check-identity-peers.test.ts.

import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { IDENTITY_TYPES } from "@mark1russell7/service";
import { publicPackages, type Manifest } from "./lib/workspace.ts";

/** The name of the service package. */
export const SERVICE = "@mark1russell7/service";

/** One import of a name from service: the name in service, and the name in the importing file. */
export interface ServiceName {
  readonly original: string;
  readonly local: string;
}

const SPECIFIER = String.raw`"(@mark1russell7/service(?:/[^"]*)?)"`;
const NAMED = new RegExp(String.raw`\b(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*${SPECIFIER}`, "g");
const INLINE = new RegExp(String.raw`\bimport\(\s*${SPECIFIER}\s*\)\.([A-Za-z_$][\w$]*)`, "g");

/** This function removes the block comments and the line comments of a declaration file. */
export function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

/** This function gives the names that a declaration file imports or re-exports from service and its subpaths. */
export function serviceNames(dts: string): ServiceName[] {
  const text = withoutComments(dts);
  const names: ServiceName[] = [];
  for (const match of text.matchAll(NAMED)) {
    for (const part of (match[1] ?? "").split(",")) {
      const words = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/);
      const original = words[0]?.trim();
      if (original === undefined || original === "") continue;
      names.push({ original, local: (words[1] ?? original).trim() });
    }
  }
  for (const match of text.matchAll(INLINE)) {
    const name = match[2];
    if (name !== undefined) names.push({ original: name, local: name });
  }
  return names;
}

/** This function gives the identity types that the public API takes or gives, sorted: imported from service, and a word of the report. */
export function identityUses(dtsFiles: readonly string[], report: string, identity: readonly string[] = IDENTITY_TYPES): string[] {
  const found = new Set<string>();
  for (const dts of dtsFiles) {
    for (const { original, local } of serviceNames(dts)) {
      if (identity.includes(original) && new RegExp(String.raw`(?<![\w$])${local.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")}(?![\w$])`).test(report)) found.add(original);
    }
  }
  return [...found].sort();
}

/** One package as the check reads it: its manifest, the text of its built .d.ts files, and its API report. */
export interface IdentityPackage {
  readonly name: string;
  readonly manifest: Manifest;
  readonly dts: readonly string[];
  readonly report: string;
}

/** This function gives one problem for each package that passes an identity value and has no peer on service. */
export function identityPeerProblems(packages: readonly IdentityPackage[], identity: readonly string[] = IDENTITY_TYPES): string[] {
  const problems: string[] = [];
  for (const pkg of packages) {
    const uses = identityUses(pkg.dts, pkg.report, identity);
    if (uses.length === 0) continue;
    const peer = pkg.manifest.peerDependencies?.[SERVICE];
    const plain = pkg.manifest.dependencies?.[SERVICE];
    if (peer === undefined) problems.push(`${pkg.name}: its public API passes ${uses.join(", ")} of ${SERVICE}, so ${SERVICE} must be in peerDependencies`);
    if (plain !== undefined) problems.push(`${pkg.name}: ${SERVICE} is in dependencies and must be only in peerDependencies (and devDependencies), because its public API passes ${uses.join(", ")}`);
  }
  return problems;
}

/**
 * The packages of npm that can bring their own copy of service. `polite-crawler` has an old range (`^0.8.20`). It
 * gives no value of service in its API, so its copy shares no state with the copy of this workspace. `@mark1russell7/conventions`
 * asks for `^0.13.9` from 0.74.16. It uses only `retry`, `backoffDelay` and `realClock`, and its API has only the plain shape `Clock`.
 */
export const OWN_COPY: readonly string[] = ["polite-crawler", "@mark1russell7/conventions"];

/** One use of service in the lockfile: the workspace folder or the npm package that uses it, and the copy. */
export interface ServiceUse {
  readonly by: string;
  readonly copy: string;
}

/** This function gives each use of service in the text of a pnpm lockfile. The copy is the version with its set of peers. */
export function serviceUses(lock: string): ServiceUse[] {
  const uses: ServiceUse[] = [];
  let section = "";
  let by = "";
  let inService = false;
  for (const line of lock.split(/\r?\n/)) {
    const top = /^([A-Za-z]+):/.exec(line);
    if (top) section = top[1]!;
    const key = /^ {2}(\S.*?):(?: \{\})?$/.exec(line);
    if (key) by = key[1]!.replace(/^'(.*)'$/, "$1");
    if (section === "importers") {
      if (/^ {6}\S/.test(line)) inService = line.trim() === `'${SERVICE}':`;
      const version = /^ {8}version: (.+)$/.exec(line);
      if (inService && version) uses.push({ by, copy: version[1]! });
    } else if (section === "snapshots" && line.startsWith(`      '${SERVICE}': `)) {
      uses.push({ by, copy: line.slice(line.indexOf("': ") + 3) });
    }
  }
  return uses;
}

/** This function gives one problem when the uses of service have more than one copy, or when the lockfile has no use of it. */
export function serviceCopyProblems(lock: string, own: readonly string[] = OWN_COPY): string[] {
  const users = new Map<string, string[]>();
  for (const { by, copy } of serviceUses(lock)) {
    if (own.some((name) => by.startsWith(`${name}@`))) continue;
    users.set(copy, [...(users.get(copy) ?? []), by]);
  }
  if (users.size === 1) return [];
  if (users.size === 0) return [`pnpm-lock.yaml has no use of ${SERVICE}`];
  const lines = [...users].map(([copy, by]) => `  ${copy.slice(0, 60)}: ${by.map((name) => name.slice(0, 60)).join(", ")}`);
  return [`pnpm-lock.yaml has ${users.size} copies of ${SERVICE}, so one process can load two:\n${lines.join("\n")}`];
}

/** This function gives the text of each .d.ts file under a folder. */
function declarationFiles(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.d\.[cm]?ts$/.test(file))
    .map((file) => readFileSync(join(folder, file), "utf8"));
}

function main(): void {
  const packages: IdentityPackage[] = [];
  const unbuilt: string[] = [];
  for (const { name, path, manifest } of publicPackages() as { name: string; path: string; manifest: Manifest }[]) {
    const reportFile = join(path, "test", "api", "public-api.txt");
    if (!existsSync(reportFile)) continue;
    const dts = declarationFiles(join(path, "dist"));
    if (dts.length === 0) unbuilt.push(name);
    packages.push({ name, manifest, dts, report: readFileSync(reportFile, "utf8") });
  }
  const problems = [...unbuilt.map((name) => `${name}: no .d.ts files in dist, start pnpm build first`), ...identityPeerProblems(packages), ...serviceCopyProblems(readFileSync(new URL("../pnpm-lock.yaml", import.meta.url), "utf8"))];
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exit(1);
  console.log(`identity peers: ${packages.length} packages, one copy of service, no problem`);
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
