// Generate PROCEDURES.md from the live procedure registry.
//
// The registry (PROCEDURE_REGISTRY) is a globalThis Symbol.for singleton, so every package's
// client copy registers into the same registry. We import each workspace package's built
// dist/register.js (which auto-registers its procedures), then introspect the registry and
// emit a grouped markdown catalog. render-catalogs.ts gives the text.
//
// The file is a view of the built packages: git does not keep it (.gitignore). CI and a local
// run write it. The site has the same catalog at /catalog/.
//
// Usage:  node packages/documentation/scripts/generate-procedures.ts   (from the repo root)
// Requires each package to be built (`pnpm build`). Packages that fail to load are reported
// and skipped, not fatal.

import { writeFileSync, existsSync, readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { renderProcedures } from "./render-catalogs.ts";

/** The fields of a procedure that this script reads. */
interface Procedure {
  path: string[];
  metadata?: { description?: string };
}

/** The exports of the built client package that this script uses. */
interface ClientModule {
  PROCEDURE_REGISTRY: { getAll(): Procedure[] };
  pathToKey(path: readonly string[]): string;
}

const HERE = dirname(fileURLToPath(import.meta.url));
const DOCS = join(HERE, "..");                 // packages/documentation/
const ROOT = join(DOCS, "..");                 // packages/

const packages = readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const loaded: string[] = [];
const failed: string[] = [];

// Aggregator bundles re-import the same client-* members, so loading them only produces
// "already registered" noise. Their procedures are already covered by loading the members
// individually below.
const SKIP = new Set(["bundle-dev", "bundle-mcp"]);

// Import every package's register.js (side-effect: registers procedures into the shared registry).
for (const rel of packages) {
  if (SKIP.has(rel)) continue;
  const reg = join(ROOT, rel, "dist", "register.js");
  if (!existsSync(reg)) continue; // not every package registers procedures
  try {
    await import(pathToFileURL(reg).href);
    loaded.push(rel);
  } catch (err) {
    failed.push(`${rel}: ${(err as Error | null | undefined)?.message ?? err}`);
  }
}

// Pull the registry from the core client (also ensures core client.* procedures are registered).
const { PROCEDURE_REGISTRY, pathToKey } = (await import(pathToFileURL(join(ROOT, "client", "dist", "index.js")).href)) as ClientModule;
const all = PROCEDURE_REGISTRY.getAll();
// The key of the codec: a segment with a dot stays one segment (I3)
const procedures = all.map((proc) => ({ key: pathToKey(proc.path), namespace: proc.path[0] ?? "(root)", description: proc.metadata?.description }));
const namespaces = new Set(procedures.map((proc) => proc.namespace)).size;

writeFileSync(join(DOCS, "PROCEDURES.md"), renderProcedures({ procedures, loaded, failed }), "utf8");
console.error(`Wrote PROCEDURES.md: ${all.length} procedures, ${namespaces} namespaces.`);
console.error(`Loaded: ${loaded.join(", ")}`);
if (failed.length) console.error(`Failed: \n  ${failed.join("\n  ")}`);
