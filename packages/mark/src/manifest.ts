/**
 * The command manifest of mark (architecture review 3.6, roadmap 1.3).
 *
 * Before, each run of mark imported the procedure modules of every package (about 4 s), also to
 * show the help or to send a command to the CLI server. The manifest holds what the command line
 * needs without the procedures: the path, the CLI metadata, the fields of the input (with the
 * types that the flag parser converts to) and the JSON Schema of the input. mark reads it first.
 * It imports the procedures only to run a command in this process.
 *
 * The build of mark writes `dist/manifest.json`. A run checks the fingerprint of the manifest:
 * the packages that declare `client.procedures` and the build information of each one, of the
 * core, and of mark. When a package was built again, or added, or removed, the fingerprint
 * changes: mark then loads the procedures as before and writes the manifest again.
 *
 * The package leaves out `dist/manifest.json`. Its fingerprint names the builds of one workspace,
 * and an installed copy has none of these builds. Thus the first start of an installed copy writes
 * the file. A shipped copy also had a different fingerprint and time after each build, so the
 * release check found a change in each pull request.
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { describeProcedureEntry, jsonSchemaOf, pathToKey, type AnyProcedure, type ProcedureEntry } from "@procedures/client";
import { writeFileAtomicSync } from "@procedures/fs/files";
import { discoverFromEcosystem, findWorkspaceRoot } from "./ecosystem.js";
import { extractSchemaFields, resultFieldsOfSchema, type CLIMeta, type SchemaFieldInfo } from "./parse.js";

/**
 * The format of the manifest. A change of the format makes old manifests stale.
 * Version 2 adds `resultFields`. Version 3 adds `packages` (roadmap O93).
 */
export const MANIFEST_VERSION = 3;

/** One command of the manifest */
export interface ManifestCommand {
  path: string[];
  /** The CLI metadata of the procedure (description, args, shorts, aliases, separators, output, interactive) */
  metadata: CLIMeta;
  /** The fields of the input, as the flag parser and the help read them */
  fields: SchemaFieldInfo[];
  /** The JSON Schema of the input */
  inputSchema: unknown;
  /** The fields of the result, for the help (none when the result is not an object) */
  resultFields: SchemaFieldInfo[];
  /**
   * The packages that give the procedure, in the order of the eager load (roadmap O93). A core
   * procedure has none. The lazy registry loads only these packages for a call of the path.
   */
  packages: string[];
}

export interface Manifest {
  version: number;
  /** The state of the builds that the manifest describes (see `computeFingerprint`) */
  fingerprint: string;
  generatedAt: string;
  commands: ManifestCommand[];
}

/** The folder of the mark package: the nearest folder above this module with a package.json */
function markRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  while (!fs.existsSync(path.join(dir, "package.json"))) {
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return dir;
}

/** The path of the manifest: in the dist folder of mark (also when this module runs from src) */
export function manifestPath(): string {
  return path.join(markRoot(), "dist", "manifest.json");
}

/** The size and the modification time of a file, or "-" when it does not exist */
function stamp(file: string): string {
  try {
    const stat = fs.statSync(file);
    return `${stat.size}:${Math.round(stat.mtimeMs)}`;
  } catch {
    return "-";
  }
}

/**
 * The fingerprint of the builds that the manifest depends on. `tsc -b` writes
 * `dist/.tsbuildinfo` each time it builds a package, so a new build of any package changes it.
 * For a package without that file, the procedures file counts. `tsc --noEmit` (the typecheck
 * script) also writes that file when the sources changed after the last build: the manifest is
 * then stale, and the next run of mark loads the procedures and writes it again.
 */
export function computeFingerprint(root: string | null = findWorkspaceRoot(), markDir: string = markRoot()): string {
  const parts: string[] = [`v${MANIFEST_VERSION}`];
  if (root) {
    parts.push(`client:${stamp(path.join(root, "packages", "client", "dist", ".tsbuildinfo"))}`);
  }
  // The field extraction is code of mark: a new build of mark can read the schemas differently
  parts.push(`mark:${stamp(path.join(markDir, "dist", ".tsbuildinfo"))}`);
  for (const pkg of root ? discoverFromEcosystem(root) : []) {
    const info = stamp(path.join(pkg.path, "dist", ".tsbuildinfo"));
    const procedures = info === "-" ? stamp(path.join(pkg.path, pkg.proceduresPath)) : info;
    parts.push(`${pkg.name}:${pkg.proceduresPath}:${procedures}`);
  }
  return createHash("sha256").update(parts.join("\n")).digest("hex");
}

/**
 * The CLI metadata of a procedure: only the fields that mark reads, so the manifest is plain JSON.
 * It comes from the one description of the core (roadmap R17).
 */
function cliMetadata(entry: ProcedureEntry): CLIMeta {
  const result: CLIMeta = {};
  if (entry.description !== undefined) result.description = entry.description;
  if (entry.cli?.args) result.args = entry.cli.args.filter((arg): arg is string => typeof arg === "string");
  if (entry.cli?.shorts) result.shorts = { ...entry.cli.shorts };
  if (entry.cli?.aliases) result.aliases = Object.fromEntries(Object.entries(entry.cli.aliases).map(([field, names]) => [field, [...names]]));
  if (entry.cli?.separators) result.separators = { ...entry.cli.separators };
  if (entry.cli?.output !== undefined) result.output = entry.cli.output as NonNullable<CLIMeta["output"]>;
  if (entry.cli?.interactive !== undefined) result.interactive = entry.cli.interactive;
  return result;
}

/**
 * The commands of the manifest, from the procedures of the registry. The index gives the packages
 * of each path (`packageIndexOf()`). Without it, each command has no package.
 */
export async function commandsOf(
  procedures: readonly AnyProcedure[],
  index: Readonly<Record<string, readonly string[]>> = {},
): Promise<ManifestCommand[]> {
  return procedures.map((procedure) => {
    // One JSON Schema for each command: the fields come from it too (roadmap 2.1). The schema and
    // the CLI metadata come from the one manifest type of the core (roadmap R17).
    const entry = describeProcedureEntry(procedure, { schemas: false });
    const inputSchema = jsonSchemaOf(procedure.input) ?? {};
    return {
      path: [...procedure.path],
      metadata: cliMetadata(entry),
      fields: extractSchemaFields(inputSchema),
      inputSchema,
      resultFields: resultFieldsOfSchema(procedure.output),
      packages: [...(index[pathToKey(procedure.path)] ?? [])],
    };
  });
}

/** JSON of a manifest: a bigint (a default or a literal) becomes its text */
function toJson(manifest: Manifest): string {
  return JSON.stringify(manifest, (_key, value: unknown) => (typeof value === "bigint" ? value.toString() : value), 1);
}

/**
 * Write the manifest of these procedures for the current fingerprint (a temporary file, then a
 * rename). The index gives the packages of each path.
 */
export async function writeManifest(
  procedures: readonly AnyProcedure[],
  index: Readonly<Record<string, readonly string[]>> = {},
  file: string = manifestPath(),
): Promise<Manifest> {
  const manifest: Manifest = {
    version: MANIFEST_VERSION,
    fingerprint: computeFingerprint(),
    generatedAt: new Date().toISOString(),
    commands: await commandsOf(procedures, index),
  };
  // writeFileAtomicSync flushes the file, tries the rename again on Windows and removes the temporary file after a failure
  writeFileAtomicSync(file, toJson(manifest));
  return manifest;
}

/** The manifest when it exists and matches the current builds, or null */
export function readFreshManifest(file: string = manifestPath()): Manifest | null {
  let manifest: Manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(file, "utf8")) as Manifest;
  } catch {
    return null;
  }
  if (manifest.version !== MANIFEST_VERSION || !Array.isArray(manifest.commands)) {
    return null;
  }
  return manifest.fingerprint === computeFingerprint() ? manifest : null;
}
