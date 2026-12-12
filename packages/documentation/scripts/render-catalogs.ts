// The text of PROCEDURES.md and PACKAGES.md, as pure functions of their inputs. The generators
// (generate-procedures.ts and generate-packages.ts) load the built packages and give the inputs.
// The gate scripts/check-generated-merge.ts gives inputs of a fixture to the same functions, so it
// examines the real text of the catalogs without a build.

/** One procedure of a catalog. */
export interface CatalogProcedure {
  /** The key of the codec of @procedures/client: a segment with a dot stays one segment (I3). */
  readonly key: string;
  /** The first segment of the path of the procedure. */
  readonly namespace: string;
  readonly description?: string | undefined;
}

/** The inputs of PROCEDURES.md. */
export interface ProceduresInput {
  /** Each registered procedure. */
  readonly procedures: readonly CatalogProcedure[];
  /** The folders of the packages whose register.js loaded. */
  readonly loaded: readonly string[];
  /** One text for each package whose register.js did not load. */
  readonly failed: readonly string[];
}

/** A dependency of a package of the workspace, on a package of @procedures or @mark1russell7. */
export interface CatalogDependency {
  readonly name: string;
  /** True for a package of this workspace (`workspace:` range). */
  readonly workspace: boolean;
}

/** One package of PACKAGES.md. */
export interface CatalogPackage {
  readonly name: string;
  /** The folder under packages/. */
  readonly folder: string;
  readonly description?: string | undefined;
  readonly dependencies: readonly CatalogDependency[];
  /** The procedures that the package adds first, or the error of its register.js. */
  readonly procedures: readonly CatalogProcedure[] | { readonly failed: string };
}

/** The inputs of PACKAGES.md. */
export interface PackagesInput {
  readonly packages: readonly CatalogPackage[];
  /** The count of the procedures of all packages. */
  readonly total: number;
}

/** This text is in a catalog when a package did not load. */
export const NOT_LOADED = "failed to load";

// The backslash first, so that a backslash before a pipe does not undo the escape of the pipe
const esc = (s: string | undefined): string => String(s ?? "").replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\n/g, " ").trim();

/** This function gives the text of PROCEDURES.md. */
export function renderProcedures(input: ProceduresInput): string {
  // Group by top-level namespace (first path segment).
  const groups = new Map<string, CatalogProcedure[]>();
  for (const proc of input.procedures) {
    const group = groups.get(proc.namespace);
    if (group) group.push(proc);
    else groups.set(proc.namespace, [proc]);
  }

  let out = "";
  out += "# Mark Ecosystem Procedure Catalog\n\n";
  out += "> **Generated file — do not hand-edit.** Produced by `packages/documentation/scripts/generate-procedures.ts`\n";
  out += "> from the live `PROCEDURE_REGISTRY` (introspected after importing every built package's\n";
  out += "> `register.js`). Regenerate with `node packages/documentation/scripts/generate-procedures.ts`.\n\n";
  out += `**Total procedures:** ${input.procedures.length} across ${groups.size} namespaces. `;
  out += `Loaded ${input.loaded.length} package register(s).\n\n`;
  if (input.failed.length) {
    out += `> ⚠️ ${input.failed.length} package(s) ${NOT_LOADED} and are not represented below:\n`;
    for (const f of input.failed) out += `> - ${esc(f)}\n`;
    out += "\n";
  }

  // Table of contents.
  const names = [...groups.keys()].sort();
  out += "## Namespaces\n\n";
  for (const ns of names) out += `- [\`${ns}.*\`](#${ns}) — ${groups.get(ns)!.length} procedure(s)\n`;
  out += "\n---\n\n";

  for (const ns of names) {
    const procs = [...groups.get(ns)!].sort((a, b) => a.key.localeCompare(b.key));
    out += `## ${ns}\n\n`;
    out += "| Procedure | Description |\n|-----------|-------------|\n";
    for (const p of procs) out += `| \`${p.key}\` | ${esc(p.description) || "_(no description)_"} |\n`;
    out += "\n";
  }
  return out;
}

/** The procedures column of a package: the count of each namespace, in the sequence of registration. */
function procedureSummary(procedures: CatalogPackage["procedures"]): string {
  if ("failed" in procedures) return `(${NOT_LOADED}: ${esc(procedures.failed)})`;
  if (procedures.length === 0) return "—";
  const namespaces = new Map<string, number>();
  for (const proc of procedures) namespaces.set(proc.namespace, (namespaces.get(proc.namespace) ?? 0) + 1);
  return [...namespaces].map(([ns, n]) => `\`${ns}.*\` (${n})`).join(", ");
}

/** This function gives the text of PACKAGES.md. */
export function renderPackages(input: PackagesInput): string {
  let out = "";
  out += "# Package Reference\n\n";
  out += "> **Generated file — do not hand-edit.** Produced by `packages/documentation/scripts/generate-packages.ts`\n";
  out += "> from the workspace's package.json files and the live procedure registry.\n";
  out += "> Regenerate with `node packages/documentation/scripts/generate-packages.ts` after `pnpm build`.\n\n";
  out += `**Packages:** ${input.packages.length}. **Procedures:** ${input.total}. The full procedure list is in [PROCEDURES.md](./PROCEDURES.md).\n\n`;
  out += "Dependencies marked *(general)* are separate repositories, published on npm under `@mark1russell7`.\n\n";
  out += "| Package | Folder | Description | Procedures | Depends on |\n|---|---|---|---|---|\n";
  for (const pkg of [...input.packages].sort((a, b) => a.folder.localeCompare(b.folder))) {
    const depList = pkg.dependencies
      .map((d) => (d.workspace ? `\`${d.name.replace(/^@[^/]+\//, "")}\`` : `\`${d.name}\` *(general)*`))
      .join(", ") || "—";
    out += `| \`${pkg.name}\` | \`packages/${pkg.folder}\` | ${esc(pkg.description) || "—"} | ${procedureSummary(pkg.procedures)} | ${depList} |\n`;
  }
  out += "\nProcedures are counted for the package whose `register.js` adds them first, in dependency order.\n";
  out += "A bundle (`bundle-dev`, `bundle-mcp`) adds none of its own.\n";
  return out;
}
