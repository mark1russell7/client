// Generate the data of the site from the workspace: the packages, their dependencies and
// every procedure with its JSON Schemas.
//
// The script imports the built register.js of each package in dependency order. The
// registry is one global object, so the new entries after each import belong to that
// package. Thus each procedure has the package that defines it.
//
// The `mark` CLI imports only the packages that declare `client.procedures`. The script
// imports those first, so it knows which procedures the CLI has. Then it imports the other
// packages with a register.js (for example client-mcp).
//
// The site declares each of these packages as a dependency, so `pnpm -r build` builds them
// before the site. A package without its build or a package that does not load stops the
// script with an error (deep dive SITE-4: the catalog lost procedures without a message).
// SITE_ALLOW_LOAD_FAILURES=1 lets a local build continue: the footer of the site then lists
// the packages that did not load.
//
// Usage: node scripts/gen-data.ts (from packages/site). Build the workspace first (`pnpm build`).
// Output: src/data/generated/*.js with .d.ts files. Git ignores that folder. site.js has the facts
// of the build for each page, catalog.js has the procedures without their schemas,
// catalog-texts.js has the descriptions that no page of the catalog data shows, and
// schemas/<package>.js has the schemas of each package.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type * as Client from "@procedures/client";
import { readCoreFields } from "./core-fields.ts";
import { readStatusData } from "./status-data.ts";
import { readStatusBoard, type StatusBoardData } from "@mark1russell7/site-pages";
import { readReleases, splitReleases, type RepositoryReleases } from "./releases-data.ts";
import { clip, docModuleName, readDocs, type DocsData } from "./docs-data.ts";
import { fillMeasured, joinStamps, readMeasured, stampOfPage, type MeasuredStampRun } from "./measured.ts";
import { countTests, npmVersion } from "./site-metrics.ts";
import type { JsonSchema, LoadFailure, PackageInfo, ProcedureInfo, StatusData } from "../src/data/index.ts";
import { hostOf, manifestProblems, repositoryManifest } from "../src/lib/procedures-manifest.ts";
import { countCatalog } from "../src/lib/catalog.ts";
import { splitTexts } from "../src/lib/catalog-texts.ts";

/** The fields of a `package.json` that this script reads. */
interface Manifest {
  name: string;
  description?: string;
  private?: boolean;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  client?: { procedures?: string };
}

/** A package of the catalog. The script deletes `rawDeps` when `deps` has the workspace packages. */
interface PackageRecord extends PackageInfo {
  rawDeps?: Record<string, string>;
}

const SITE = join(dirname(fileURLToPath(import.meta.url)), "..");
const PACKAGES = join(SITE, "..");
const OUT = join(SITE, "src", "data", "generated");
const ALLOW_FAILURES = process.env["SITE_ALLOW_LOAD_FAILURES"] === "1";

// Procedure handlers and dependencies write to the console when they load. The data goes to files.
const log = console.log;
function fail(message: string): never {
  process.stderr.write(`gen-data: ${message}\n`);
  process.exit(1);
}
/** The message of a thrown value, or the value itself. */
const messageOf = (error: unknown): unknown => (error as Error | null | undefined)?.message ?? error;
console.log = () => {};
console.info = () => {};
console.warn = () => {};

// ---------------------------------------------------------------------------
// Packages
// ---------------------------------------------------------------------------

function countLines(dir: string): number {
  if (!existsSync(dir)) return 0;
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) total += countLines(path);
    else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      total += readFileSync(path, "utf8").split("\n").length;
    }
  }
  return total;
}

const packages: PackageRecord[] = [];
const manifests = new Map<string, Manifest>();
for (const entry of readdirSync(PACKAGES, { withFileTypes: true })) {
  const manifest = join(PACKAGES, entry.name, "package.json");
  if (!entry.isDirectory() || !existsSync(manifest)) continue;
  const pkg = JSON.parse(readFileSync(manifest, "utf8")) as Manifest;
  manifests.set(entry.name, pkg);
  // The devDependencies of the site only set the build order (see below): the map does not show them
  const devDependencies = entry.name === "site" ? {} : pkg.devDependencies;
  packages.push({
    dir: entry.name,
    name: pkg.name,
    description: pkg.description ?? "",
    private: pkg.private === true,
    deps: [],
    rawDeps: { ...pkg.dependencies, ...devDependencies, ...pkg.peerDependencies },
    lines: countLines(join(PACKAGES, entry.name, "src")),
    procedures: 0,
    level: 0,
  });
}

const byName = new Map(packages.map((pkg) => [pkg.name, pkg]));
for (const pkg of packages) {
  pkg.deps = Object.keys(pkg.rawDeps!)
    .filter((name) => byName.has(name) && name !== pkg.name)
    .map((name) => byName.get(name)!.dir)
    .sort();
  delete pkg.rawDeps;
}

// Level: 0 for a package without workspace dependencies, else 1 + the highest level of its dependencies.
// The site is an app at the end of the graph: its build-order dependencies do not count.
const byDir = new Map(packages.map((pkg) => [pkg.dir, pkg]));
const levels = new Map<string, number>();
function levelOf(dir: string, stack = new Set<string>()): number {
  if (levels.has(dir)) return levels.get(dir)!;
  if (stack.has(dir)) return 0; // a cycle: break it here
  stack.add(dir);
  const deps = byDir.get(dir)?.deps ?? [];
  const level = deps.length === 0 ? 0 : 1 + Math.max(...deps.map((dep) => levelOf(dep, stack)));
  stack.delete(dir);
  levels.set(dir, level);
  return level;
}
for (const pkg of packages) pkg.level = levelOf(pkg.dir);

// ---------------------------------------------------------------------------
// The build order: the site depends on each package that registers procedures
// ---------------------------------------------------------------------------

// Apps that register procedures for themselves only
const SKIP = new Set(["impl-mcp-dev", "site"]);
const registering = packages.filter((pkg) => !SKIP.has(pkg.dir) && existsSync(join(PACKAGES, pkg.dir, "src", "register.ts")));

const site = manifests.get("site")!;
const siteDeps = { ...site.dependencies, ...site.devDependencies };
const undeclared = registering.filter((pkg) => siteDeps[pkg.name] === undefined);
if (undeclared.length > 0) {
  fail(
    `the site does not depend on ${undeclared.map((pkg) => pkg.name).join(", ")}. Add each one to the ` +
      `devDependencies of packages/site/package.json as "workspace:*", so that pnpm builds it before the site.`,
  );
}

const clientDist = join(PACKAGES, "client", "dist", "index.js");
const unbuilt = [
  ...(existsSync(clientDist) ? [] : ["client"]),
  ...registering.filter((pkg) => !existsSync(join(PACKAGES, pkg.dir, "dist", "register.js"))).map((pkg) => pkg.dir),
];
if (unbuilt.length > 0) {
  fail(`these packages are not built: ${unbuilt.join(", ")}. Start \`pnpm build\` at the root of the repository first.`);
}

// ---------------------------------------------------------------------------
// Procedures
// ---------------------------------------------------------------------------

const client = (await import(pathToFileURL(clientDist).href)) as typeof Client;
const registry = client.PROCEDURE_REGISTRY;
// An import registers nothing: the register entry of the client package adds its procedures
await import(pathToFileURL(join(PACKAGES, "client", "dist", "register.js")).href);

// The key of a procedure comes from the path codec of the client, as on the pages of the site
// (rule I3): a segment with a dot stays one segment
const keyOf = (proc: Client.AnyProcedure): string => client.pathToKey(proc.path);

const owner = new Map();
for (const proc of registry.getAll()) owner.set(keyOf(proc), "client");

const failed: LoadFailure[] = [];
const byLevel = (a: PackageRecord, b: PackageRecord): number => a.level - b.level || a.dir.localeCompare(b.dir);

async function load(pkg: PackageRecord, file: string): Promise<void> {
  try {
    await import(pathToFileURL(file).href);
  } catch (error) {
    failed.push({ package: pkg.dir, error: String(messageOf(error)).split("\n")[0]! });
    return;
  }
  for (const proc of registry.getAll()) {
    const key = keyOf(proc);
    if (!owner.has(key)) owner.set(key, pkg.dir);
  }
}

// Phase 1: the packages that `mark` loads (deep dive SITE-11: the catalog showed `mark mcp serve`,
// but client-mcp does not declare client.procedures, so `mark` does not have it)
const cliPackages = registering.filter((pkg) => manifests.get(pkg.dir)!.client?.procedures).sort(byLevel);
for (const pkg of cliPackages) {
  await load(pkg, join(PACKAGES, pkg.dir, manifests.get(pkg.dir)!.client!.procedures!));
}
const cliKeys = new Set(registry.getAll().map((proc) => keyOf(proc)));

// Phase 2: the other packages with a register.js
for (const pkg of registering.filter((candidate) => !cliPackages.includes(candidate)).sort(byLevel)) {
  await load(pkg, join(PACKAGES, pkg.dir, "dist", "register.js"));
}

if (failed.length > 0 && !ALLOW_FAILURES) {
  fail(
    `${failed.length} packages did not load:\n` +
      failed.map((failure) => `  ${failure.package}: ${failure.error}`).join("\n") +
      `\nSet SITE_ALLOW_LOAD_FAILURES=1 to make the site without them.`,
  );
}

const mcpSnapshot = join(PACKAGES, "impl-mcp-dev", "tools.snapshot.txt");
if (!existsSync(mcpSnapshot)) fail("packages/impl-mcp-dev/tools.snapshot.txt is missing.");
const mcpTools = new Set(readFileSync(mcpSnapshot, "utf8").split(/\r?\n/).filter(Boolean));

/** The JSON Schema of a procedure's input or output, as the MCP tools and `mark` see it. */
function schemaOf(schema: Parameters<typeof Client.jsonSchemaOf>[0], io: "input" | "output" = "input"): JsonSchema {
  return client.jsonSchemaOf(schema, { io }) ?? { type: "object" };
}

const coreFields = readCoreFields(PACKAGES);
// The Composer's runtime (src/lib/runtime.ts) has the core procedures and procedure.define/get/list/delete
const browserKeys = new Set([...client.allCoreProcedures, ...client.metaProcedures].map((proc) => keyOf(proc)));
const all = new Map<string, ProcedureInfo>();
// The procedure of each key, for the manifest of all the procedures (see Output)
const procedureOf = new Map<string, Client.AnyProcedure>();
for (const proc of [...registry.getAll(), ...client.allCoreProcedures]) {
  const key = keyOf(proc);
  if (all.has(key)) continue;
  procedureOf.set(key, proc);
  all.set(key, {
    key,
    path: proc.path,
    package: owner.get(key) ?? "client",
    description: proc.metadata?.description ?? "",
    tags: proc.metadata?.tags ?? [],
    input: schemaOf(proc.input),
    output: schemaOf(proc.output, "output"),
    registered: registry.has(proc.path),
    cli: cliKeys.has(key),
    browser: browserKeys.has(key),
    mcp: mcpTools.has(key),
    fields: coreFields[key] ?? null,
  });
}
const procedures = [...all.values()].sort((a, b) => a.key.localeCompare(b.key));

const missingTools = [...mcpTools].filter((tool) => !all.has(tool));
if (missingTools.length > 0) fail(`the MCP tool snapshot names procedures that no package registers: ${missingTools.join(", ")}.`);

for (const proc of procedures) {
  const pkg = byDir.get(proc.package);
  if (pkg) pkg.procedures++;
}

// ---------------------------------------------------------------------------
// The build: the commit and its date
// ---------------------------------------------------------------------------

function git(...args: string[]): string | null {
  try {
    return execFileSync("git", args, { cwd: SITE, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null;
  } catch {
    return null;
  }
}
// Not GITHUB_SHA: in a workflow_run job it names the head of main, not the commit that CI tested
const commit = process.env["SITE_COMMIT"] || git("rev-parse", "HEAD");
const build = { commit, date: (commit && git("show", "-s", "--format=%cI", commit)) || new Date().toISOString() };

// ---------------------------------------------------------------------------
// The status page: the live board (`readStatusBoard` of @mark1russell7/site-pages) reads the
// roadmap file and the open pull requests and issues on GitHub. Without GITHUB_TOKEN, or when GitHub does not answer,
// the board shows the roadmap only. Its history reads the closed status documents.
// ---------------------------------------------------------------------------

const STATUS_BOARD = { roadmap: "packages/documentation/ROADMAP-2026-10.md", owner: "mark1russell7", repo: "client" };

let board: StatusBoardData;
try {
  board = await readStatusBoard({ repoDir: join(PACKAGES, ".."), ...STATUS_BOARD, token: process.env["GITHUB_TOKEN"], commit });
} catch (error) {
  fail(`the status board cannot read the roadmap. ${messageOf(error)}`);
}
if (!board.github.available) process.stderr.write(`gen-data: the status board has no GitHub data: ${board.github.reason}.\n`);

let status: StatusData;
try {
  status = readStatusData(PACKAGES, SITE);
} catch (error) {
  fail(`the status board cannot read a status document. ${messageOf(error)}`);
}

// ---------------------------------------------------------------------------
// The releases: the changelog of each package, and the dates from git, GitHub and npm
// (scripts/releases-data.ts, with @mark1russell7/site-pages)
// ---------------------------------------------------------------------------

let releases: RepositoryReleases;
try {
  releases = await readReleases({
    repoDir: join(PACKAGES, ".."),
    token: process.env["GITHUB_TOKEN"],
    ref: commit ?? "HEAD",
    warn: (message) => process.stderr.write(`gen-data: ${message}\n`),
  });
} catch (error) {
  fail(`the releases cannot be read from the changelogs. ${messageOf(error)}`);
}

// ---------------------------------------------------------------------------
// The docs pages (scripts/docs-data.ts): the guides, the documents of the client library and
// the README of each package, as HTML. A program block can run when the browser has its procedures.
// ---------------------------------------------------------------------------

// The measured numbers (scripts/measured.ts): SITE_MEASURED_DIR names the folder of the records of the
// scheduled runs, relative to the site. The Pages build downloads them, and each block with a known key must fill.
// With no folder, or no key of the block in a record, a block shows its text for GitHub and npm.
const measuredDir = process.env["SITE_MEASURED_DIR"];
const measuredRuns = new Map<string, readonly MeasuredStampRun[]>();
let docs: DocsData;
try {
  const records = measuredDir ? readMeasured(join(SITE, measuredDir)) : undefined;
  docs = readDocs(PACKAGES, packages, {
    canRun: (key) => browserKeys.has(key),
    fill: (slug, markdown) => {
      const filled = fillMeasured(markdown, records, slug);
      if (filled.runs.length > 0) measuredRuns.set(slug, filled.runs);
      if (filled.missing.length > 0) console.warn(`::warning::${slug}: no scheduled run has the numbers ${filled.missing.join(", ")} yet, so the page shows none`);
      return filled.markdown;
    },
  });
} catch (error) {
  fail(`the docs pages cannot be made. ${(error as Error | null | undefined)?.stack ?? error}`);
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, ".gitignore"), "*\n");
// A .js module with a .d.ts declaration: the generated tsconfig does not include .json files
const write = (name: string, data: unknown): void => {
  writeFileSync(join(OUT, `${name}.js`), `export default ${JSON.stringify(data, null, 2)};\n`);
  writeFileSync(join(OUT, `${name}.d.ts`), "declare const data: unknown;\nexport default data;\n");
};
write("packages", packages.sort((a, b) => a.level - b.level || a.dir.localeCompare(b.dir)));
// The measured numbers of the home page (scripts/site-metrics.ts)
const tests = countTests(PACKAGES);
const npm = { name: "@procedures/client", version: await npmVersion("@procedures/client") };
// The newest version of the changelogs: the build can run before npm has it
const newest = releases.releases[0];
const metrics = { tests: tests.tests, testFiles: tests.files, npm, release: newest ? { version: newest.version, date: newest.date } : null };

// The catalog has the procedures without their schemas. The schemas were 57 kB of gzip in each
// page. Now each package has a module of its schemas, and the page of a procedure loads only the
// module of its package (src/data/schemas.ts).
//
// The catalog also has only the start of each description, at most SUMMARY_LIMIT characters. The
// catalog grows with each wrapped library, and the full descriptions of the generated wraps were
// half of its bytes. The page of a procedure loads the full description with the schemas.
const SUMMARY_LIMIT = 120;
const summaries = procedures.map(({ input: _input, output: _output, ...summary }) => ({ ...summary, description: clip(summary.description, SUMMARY_LIMIT) }));
const tools = [...mcpTools].sort();
// The Composer and the page of the MCP tools load the catalog. It has the descriptions that they show, and
// catalog-texts.js has the others for the command palette and the build (src/lib/catalog-texts.ts).
const catalog = splitTexts(summaries);
write("catalog", { procedures: catalog.procedures, mcpTools: tools });
write("catalog-texts", catalog.texts);
/** This function writes one module for each package into a folder of the data. It deletes the old modules first. */
const writeByPackage = (folder: string, byPackage: ReadonlyMap<string, readonly unknown[]>): void => {
  rmSync(join(OUT, folder), { recursive: true, force: true });
  mkdirSync(join(OUT, folder), { recursive: true });
  for (const [dir, entries] of byPackage) {
    writeFileSync(join(OUT, folder, `${dir}.js`), `export default ${JSON.stringify(entries)};\n`);
    writeFileSync(join(OUT, folder, `${dir}.d.ts`), "declare const data: unknown;\nexport default data;\n");
  }
};
// The page of the catalog loads no procedure at first. It has the count of the procedures of each
// package and namespace, and it loads the procedures of a package only when it shows them
// (src/data/summaries.ts). The page of a procedure loads only the packages of its namespace.
// Before, the page of the catalog loaded the whole catalog, and it grew with each wrapped library:
// with 712 procedures, it went over its budget of 256 kB of gzip.
write("catalog-counts", countCatalog(summaries));
const summariesByPackage = new Map<string, typeof summaries>();
for (const summary of summaries) {
  const list = summariesByPackage.get(summary.package) ?? [];
  list.push(summary);
  summariesByPackage.set(summary.package, list);
}
writeByPackage("summaries", summariesByPackage);
// The Composer loads only the procedures that run in the browser (src/data/composer.ts). Before, it
// loaded the whole catalog, and each wrapped library made the page larger.
const browserSummaries = summaries.filter((procedure) => procedure.browser);
write("browser-procedures", {
  procedures: browserSummaries,
  packages: Object.fromEntries([...new Set(browserSummaries.map((procedure) => procedure.package))].map((dir) => [dir, byDir.get(dir)?.name ?? dir])),
});
// Each page loads site.js, and only the pages that show procedures or packages load the catalog.
// The catalog grows with each library that becomes procedures. site.js has the
// facts of the build, the counts and the examples of the home page (src/data/site.ts).
const cliExample = summaries.find((procedure) => procedure.key === "git.status" && procedure.cli) ?? summaries.find((procedure) => procedure.cli);
write("site", {
  build,
  failed,
  metrics,
  counts: {
    procedures: summaries.length,
    packages: packages.length,
    mcpTools: tools.length,
    lines: packages.reduce((total, pkg) => total + pkg.lines, 0),
  },
  examples: {
    cli: cliExample ? cliExample.path : null,
    mcp: ["docker.ps", "cue.validate"].find((key) => mcpTools.has(key)) ?? tools[0] ?? "",
  },
});
const schemasByPackage = new Map<string, { key: string; input: JsonSchema; output: JsonSchema; description?: string }[]>();
for (const { key, package: dir, input, output, description } of procedures) {
  const entries = schemasByPackage.get(dir) ?? [];
  // The full description, only when the catalog has a shorter one
  entries.push(clip(description, SUMMARY_LIMIT) === description ? { key, input, output } : { key, input, output, description });
  schemasByPackage.set(dir, entries);
}
writeByPackage("schemas", schemasByPackage);
write("status", status);
write("status-board", board);
// The index and the changes of the newest version load with the releases page, the other changes on demand
const { index: releaseIndex, changes: releaseChanges } = splitReleases(releases);
write("releases", releaseIndex);
write("release-changes", releaseChanges);
// The data files of the template's site-pages, in its shapes. Tools that read the data of a site use them.
// Vite copies public/ into the built site, so they are at <base>data/*.json.
const PUBLIC_DATA = join(SITE, "public", "data");
mkdirSync(PUBLIC_DATA, { recursive: true });
writeFileSync(join(PUBLIC_DATA, "status.json"), JSON.stringify(board, null, 2) + "\n");
writeFileSync(join(PUBLIC_DATA, "releases.json"), JSON.stringify(releases.releases, null, 2) + "\n");
// The manifest of all the procedures (src/lib/procedures-manifest.ts), at <base>data/procedures.manifest.json: the
// format procedures.manifest/1 with the schemas, and the package and the host of each procedure. A workflow builder
// lists each procedure from it. The gate: one entry for each procedure that the registry and the core have.
const manifest = repositoryManifest(
  procedures.map((info) => {
    const name = byDir.get(info.package)?.name ?? info.package;
    // The spread makes an object type: the interface ProcedureEntry has no index signature, so it is not a record.
    return { entry: { ...client.describeProcedureEntry(procedureOf.get(info.key)!) }, package: name, host: hostOf(name, info.cli, info.package === "client") };
  }),
  { format: client.MANIFEST_FORMAT, hashOf: client.hashOf, commit },
);
const registryCount = new Set([...registry.getAll(), ...client.allCoreProcedures].map((proc) => keyOf(proc))).size;
const manifestGate = manifestProblems(manifest, registryCount);
if (manifestGate.length > 0) fail(`the manifest of the procedures is not whole: ${manifestGate.join(" ")}`);
writeFileSync(join(PUBLIC_DATA, "procedures.manifest.json"), JSON.stringify(manifest) + "\n");
// The data stamps of the measured pages: a stamp for each page with measured numbers, and the fixed studies of
// data-stamps.json for the pages with none. The Pages gate reads this file (data/data-stamps.json of the built site).
try {
  const fixed = JSON.parse(readFileSync(join(SITE, "data-stamps.json"), "utf8")) as { schema?: unknown; pages?: unknown };
  const measured = [...measuredRuns].map(([slug, runs]) => stampOfPage(`docs/${slug}/index.html`, runs));
  writeFileSync(join(PUBLIC_DATA, "data-stamps.json"), JSON.stringify(joinStamps(fixed, measured), null, 2) + "\n");
} catch (error) {
  fail(`the data stamps cannot be made. ${messageOf(error)}`);
}
// The list of the docs pages goes with the routes; the content of each page and the headings for
// the command palette load only with the page and the palette.
write("docs-index", docs.index);
write("docs-routes", docs.routes);
write("docs-search", docs.search);
rmSync(join(OUT, "docs"), { recursive: true, force: true });
mkdirSync(join(OUT, "docs"), { recursive: true });
for (const [slug, page] of Object.entries(docs.pages)) {
  const name = docModuleName(slug);
  writeFileSync(join(OUT, "docs", `${name}.js`), `export default ${JSON.stringify(page)};\n`);
  writeFileSync(join(OUT, "docs", `${name}.d.ts`), "declare const data: unknown;\nexport default data;\n");
}

log(
  `site data: ${packages.length} packages, ${procedures.length} procedures ` +
    `(${procedures.filter((p) => p.cli).length} in the CLI, ${procedures.filter((p) => p.mcp).length} MCP tools, ` +
    `${procedures.filter((p) => p.browser).length} in the browser), ` +
    `${board.items.length} roadmap items (${board.items.filter((item) => item.statusClass !== "done").length} open), ` +
    (board.github.available ? `${board.pullRequests.length} open pull requests and ${board.issues.length} open issues ` : "no GitHub data ") +
    `on the status board, ${status.findings.length} findings in its history, ` +
    `${releases.releases.length} releases, ` +
    `${docs.index.length} docs pages (${docs.index.reduce((sum, doc) => sum + doc.programs, 0)} program blocks), ` +
    `${metrics.tests} tests in ${metrics.testFiles} files, npm: ${npm.version ?? "not published"}` +
    (failed.length ? `, ${failed.length} packages failed to load: ${failed.map((f) => f.package).join(", ")}` : ""),
);
process.exit(0);
