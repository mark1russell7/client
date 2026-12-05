/**
 * The manifest of all the procedures of the repository (`data/procedures.manifest.json` of the site).
 *
 * The site build loads the register entry of each package, so it knows the package of each procedure. This module
 * makes one document of the format `procedures.manifest/1` from that load. Each entry also has two text fields:
 * `package`, the npm name of the package that defines the procedure, and `host`, the host that runs it.
 * Other tools read the document, for example a workflow builder that lists each procedure.
 */

/** The host of a procedure that the `mark` CLI loads: the CLI, its server and its MCP tools run it. */
export const MARK_HOST = "mark";

/** One procedure of the load: its description (`describeProcedureEntry` of the client), its package and its host. */
export interface ManifestSource {
  readonly entry: { readonly key: string } & Readonly<Record<string, unknown>>;
  /** The npm name of the package that defines the procedure. */
  readonly package: string;
  readonly host: string;
}

/** The manifest of the repository: a `procedures.manifest/1` document with a count for each package. */
export interface RepositoryManifest {
  readonly format: string;
  readonly hash: string;
  /** The commit of the build, or null. */
  readonly commit: string | null;
  /** The count of procedures of each package, by its npm name. */
  readonly packages: Readonly<Record<string, number>>;
  readonly procedures: readonly (Readonly<Record<string, unknown>> & { readonly key: string; readonly package: string; readonly host: string })[];
}

/**
 * This function gives the host of a procedure. The `mark` CLI loads each package that declares `client.procedures`,
 * and all the core procedures of the client. A procedure of another package runs only in a host that registers that
 * package, thus its host is the name of the package.
 */
export function hostOf(packageName: string, inCli: boolean, core: boolean): string {
  return inCli || core ? MARK_HOST : packageName;
}

/** This function makes the manifest. The procedures are in the order of their keys. */
export function repositoryManifest(sources: readonly ManifestSource[], options: { readonly format: string; readonly hashOf: (value: unknown) => string; readonly commit: string | null }): RepositoryManifest {
  const procedures = sources
    .map((source) => ({ ...source.entry, package: source.package, host: source.host }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const packages: Record<string, number> = {};
  for (const procedure of procedures) packages[procedure.package] = (packages[procedure.package] ?? 0) + 1;
  return { format: options.format, hash: options.hashOf(procedures), commit: options.commit, packages, procedures };
}

/**
 * This function gives the problems of a manifest against the count of the registry: each procedure is in it one
 * time, and the counts of the packages add up to the count of the registry. No problem gives an empty list.
 */
export function manifestProblems(manifest: RepositoryManifest, registryCount: number): readonly string[] {
  const problems: string[] = [];
  if (manifest.procedures.length !== registryCount) problems.push(`the manifest has ${manifest.procedures.length} procedures, and the registry has ${registryCount}.`);
  const keys = new Set(manifest.procedures.map((procedure) => procedure.key));
  if (keys.size !== manifest.procedures.length) problems.push(`the manifest has ${manifest.procedures.length - keys.size} keys two times.`);
  const sum = Object.values(manifest.packages).reduce((total, count) => total + count, 0);
  if (sum !== manifest.procedures.length) problems.push(`the counts of the packages add up to ${sum}, not ${manifest.procedures.length}.`);
  const nameless = manifest.procedures.filter((procedure) => procedure.package === "" || procedure.host === "").map((procedure) => procedure.key);
  if (nameless.length > 0) problems.push(`these procedures have no package or no host: ${nameless.slice(0, 5).join(", ")}.`);
  return problems;
}
