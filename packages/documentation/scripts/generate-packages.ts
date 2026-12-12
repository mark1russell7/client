// Generate PACKAGES.md from the workspace: each package's name, folder, description,
// dependencies, and the procedures it registers.
//
// Procedures are attributed by loading each package's built dist/register.js in dependency
// order and recording which procedures appear in the shared registry after each import.
// render-catalogs.ts gives the text.
//
// The file is a view of the built packages: git does not keep it (.gitignore). CI and a local
// run write it. The site has the same packages at /catalog/.
//
// Usage:  node packages/documentation/scripts/generate-packages.ts   (from the repo root)
// Requires each package to be built (`pnpm build`).

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderPackages, type CatalogPackage } from "./render-catalogs.ts";

/** The fields of a `package.json` that this script reads. */
interface Manifest {
  name: string;
  description?: string;
  dependencies?: Record<string, string>;
}

/** A package of the workspace. */
interface WorkspacePackage {
  folder: string;
  json: Manifest;
}

/** The fields of a procedure that this script reads. */
interface Procedure {
  path: string[];
}

/** The exports of the built client package that this script uses. */
interface ClientModule {
  PROCEDURE_REGISTRY: { getAll(): Procedure[] };
  pathToKey(path: readonly string[]): string;
  keyToPath(key: string): string[];
}

const HERE = dirname(fileURLToPath(import.meta.url));
const DOCS = join(HERE, "..");          // packages/documentation/
const PACKAGES = join(DOCS, "..");      // packages/

const packages = readdirSync(PACKAGES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(PACKAGES, entry.name, "package.json")))
  .map((entry): WorkspacePackage => {
    const json = JSON.parse(readFileSync(join(PACKAGES, entry.name, "package.json"), "utf8")) as Manifest;
    return { folder: entry.name, json };
  });
const byName = new Map(packages.map((p) => [p.json.name, p]));

function deps(json: Manifest, kind: "dependencies"): { name: string; workspace: boolean }[] {
  return Object.entries(json[kind] ?? {})
    .filter(([name]) => name.startsWith("@procedures/") || name.startsWith("@mark1russell7/"))
    .map(([name, spec]) => ({ name, workspace: String(spec).startsWith("workspace:") }));
}

// Dependency order: a package after the workspace packages it depends on
const order: WorkspacePackage[] = [];
const visiting = new Set<WorkspacePackage>();
function visit(pkg: WorkspacePackage): void {
  if (order.includes(pkg) || visiting.has(pkg)) return;
  visiting.add(pkg);
  for (const dep of deps(pkg.json, "dependencies")) {
    const target = byName.get(dep.name);
    if (target) visit(target);
  }
  visiting.delete(pkg);
  order.push(pkg);
}
for (const pkg of [...packages].sort((a, b) => a.folder.localeCompare(b.folder))) visit(pkg);

// The registry, with the core procedures already registered
const core = (await import(pathToFileURL(join(PACKAGES, "client", "dist", "index.js")).href)) as ClientModule;
const registry = core.PROCEDURE_REGISTRY;
// The key of the codec: a segment with a dot stays one segment (I3)
const keyOf = (proc: Procedure): string => core.pathToKey(proc.path);
const seen = new Set(registry.getAll().map(keyOf));
const owned = new Map<string, CatalogPackage["procedures"]>();
const procedureOf = (key: string) => ({ key, namespace: core.keyToPath(key)[0]! });
owned.set("@procedures/client", [...seen].map(procedureOf));

for (const pkg of order) {
  if (pkg.json.name === "@procedures/client") continue;
  const register = join(PACKAGES, pkg.folder, "dist", "register.js");
  if (!existsSync(register)) continue;
  try {
    await import(pathToFileURL(register).href);
  } catch (error) {
    owned.set(pkg.json.name, { failed: String((error as Error | null | undefined)?.message ?? error) });
    continue;
  }
  const added = registry.getAll().map(keyOf).filter((key) => !seen.has(key));
  for (const key of added) seen.add(key);
  owned.set(pkg.json.name, added.map(procedureOf));
}

const catalog: CatalogPackage[] = packages.map((pkg) => ({
  name: pkg.json.name,
  folder: pkg.folder,
  description: pkg.json.description,
  dependencies: deps(pkg.json, "dependencies"),
  procedures: owned.get(pkg.json.name) ?? [],
}));

writeFileSync(join(DOCS, "PACKAGES.md"), renderPackages({ packages: catalog, total: seen.size }), "utf8");
console.error(`Wrote PACKAGES.md: ${packages.length} packages, ${seen.size} procedures.`);
