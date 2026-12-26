/**
 * lib.new procedure
 *
 * Creates a new client package in the workspace, at packages/<name>, with the
 * structure the other client packages have: cue-config files, src/module.ts (the procedures as
 * data), src/register.ts (the only file with a side effect), src/index.ts, src/types.ts, the
 * "./module" and "./register" exports and the "client.procedures" field. Importing the package
 * root registers nothing (ARCHITECTURE-PROPOSALS-2026-10, P9). `mark procedure new` then adds
 * procedures to the module, and they compile.
 * Uses fs.* and shell.* procedures via ctx.client.call() for all operations.
 *
 * The new package joins the fixed group of changesets, and the devDependencies of the packages that
 * list each package (`mark` and the site). After it, do the steps that `operations` prints: the
 * install and the build, and later the coverage floor, which needs the tests of the package.
 */

import { dirname, join } from "node:path";
import type { ProcedureContext } from "@procedures/client";
import type { LibNewInput, LibNewOutput } from "../../types.js";
import { packagesDir, resolveWorkspaceRoot } from "../../workspace.js";

interface FsGlobOutput {
  pattern: string;
  matches: string[];
}

/** A new package joins the fixed group of changesets that holds this package. */
const GROUP_PACKAGE = "@procedures/client";

/**
 * The packages that list each package of the workspace in their devDependencies. A test of `mark`
 * and the data script of the site fail when one is missing.
 */
export const LISTING_PACKAGES: readonly string[] = ["@procedures/mark", "@procedures/site"];

/**
 * This function gives a manifest with a workspace package in its devDependencies. The name goes
 * before the first later name, so a sorted list stays sorted. It gives undefined when the manifest
 * already has the package as a dependency.
 */
export function withDevDependency(manifest: Record<string, unknown>, packageName: string): Record<string, unknown> | undefined {
  const dependencies = manifest["dependencies"] as Record<string, string> | undefined;
  const entries = Object.entries((manifest["devDependencies"] ?? {}) as Record<string, string>);
  if (dependencies?.[packageName] !== undefined || entries.some(([name]) => name === packageName)) return undefined;
  const later = entries.findIndex(([name]) => name > packageName);
  entries.splice(later < 0 ? entries.length : later, 0, [packageName, "workspace:*"]);
  return { ...manifest, devDependencies: Object.fromEntries(entries) };
}

/** The steps after `lib.new`, in their order. A person does them, because each one needs the code of the package. */
function nextSteps(name: string, packageName: string, rootPath: string): string[] {
  return [
    `Created ${packageName}. Next: run pnpm install and pnpm build in ${rootPath}`,
    `Then write its tests, and measure its coverage floor: node scripts/coverage.ts --update --packages ${name}`,
    "The catalogs PACKAGES.md and PROCEDURES.md come from the build, and git does not keep them. To read them: node packages/documentation/scripts/generate-packages.ts and node packages/documentation/scripts/generate-procedures.ts",
  ];
}

/** The fixed groups of a changeset config, with the new package in the group of `GROUP_PACKAGE`. */
export interface JoinedGroups {
  readonly fixed: string[][];
  /** This value is true when the group of `GROUP_PACKAGE` did not hold the new package before. */
  readonly changed: boolean;
}

/**
 * This function adds a package to the fixed group that holds `GROUP_PACKAGE`. It gives undefined
 * when the value is not a list of groups of names, or when no group holds `GROUP_PACKAGE`.
 */
export function joinGroup(fixed: unknown, packageName: string): JoinedGroups | undefined {
  if (!Array.isArray(fixed)) return undefined;
  const groups: string[][] = [];
  for (const group of fixed) {
    if (!Array.isArray(group) || !group.every((name) => typeof name === "string")) return undefined;
    groups.push([...(group as string[])]);
  }
  const group = groups.find((names) => names.includes(GROUP_PACKAGE));
  if (group === undefined) return undefined;
  const changed = !group.includes(packageName);
  if (changed) group.push(packageName);
  return { fixed: groups, changed };
}

/** The changeset config with the new package in the group of the client, and the version of the group. */
interface Group {
  readonly configPath: string;
  readonly config: Record<string, unknown>;
  readonly joined: JoinedGroups;
  readonly version: string;
  /** The manifest of `GROUP_PACKAGE`: the source of the publish fields of a new package. */
  readonly manifest: Record<string, unknown>;
  /** The folder of `GROUP_PACKAGE`: the source of the license file of a new package. */
  readonly folder: string;
}

/** The fields of a published package that each package of the group has with the same value. */
export const PUBLISH_FIELDS = ["homepage", "bugs", "license", "author", "publishConfig"] as const;

/**
 * This function gives the publish fields of a new package from the manifest of the group package.
 * The field `repository` keeps its URL and gets the folder of the new package. A field that the group package does not have stays out.
 */
export function publishFieldsOf(groupManifest: Record<string, unknown>, folder: string): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const key of PUBLISH_FIELDS) if (groupManifest[key] !== undefined) fields[key] = groupManifest[key];
  const repository = groupManifest["repository"];
  if (repository !== null && typeof repository === "object" && !Array.isArray(repository)) fields["repository"] = { ...repository, directory: folder };
  return fields;
}

/** One package of the workspace: the path and the data of its package.json. */
interface WorkspaceManifest {
  readonly path: string;
  readonly manifest: Record<string, unknown>;
}

/** This function reads the package.json of each package of the workspace. */
async function manifestsOf(rootPath: string, ctx: ProcedureContext): Promise<WorkspaceManifest[]> {
  const { matches } = await ctx.client.call<{ pattern: string; cwd: string; absolute: boolean }, FsGlobOutput>(
    ["fs", "glob"],
    { pattern: "packages/*/package.json", cwd: rootPath, absolute: true }
  );
  const manifests: WorkspaceManifest[] = [];
  for (const path of matches) {
    const { data } = await ctx.client.call<{ path: string }, { data: unknown }>(["fs", "read", "json"], { path });
    manifests.push({ path, manifest: (data ?? {}) as Record<string, unknown> });
  }
  return manifests;
}

/**
 * This function reads the fixed group of the client. The packages of a fixed group share one
 * version, so the version of `GROUP_PACKAGE` is the version of the group. A release can change
 * the version after the start of a package, so the merge of the package checks it again.
 */
async function groupOf(rootPath: string, packageName: string, manifests: readonly WorkspaceManifest[], ctx: ProcedureContext): Promise<Group | undefined> {
  const configPath = join(rootPath, ".changeset", "config.json");
  const { exists } = await ctx.client.call<{ path: string }, { exists: boolean }>(["fs", "exists"], { path: configPath });
  if (!exists) return undefined;
  const { data } = await ctx.client.call<{ path: string }, { data: unknown }>(["fs", "read", "json"], { path: configPath });
  const config = (data ?? {}) as Record<string, unknown>;
  const joined = joinGroup(config["fixed"], packageName);
  if (joined === undefined) return undefined;
  for (const { path, manifest } of manifests) {
    const { name, version } = manifest;
    if (name === GROUP_PACKAGE && typeof version === "string") return { configPath, config, joined, version, manifest, folder: dirname(path) };
  }
  return undefined;
}

interface ShellRunOutput {
  exitCode: number;
  stdout: string;
  stderr: string;
  success: boolean;
}

// The root registers nothing: `import "<package>/register"` or `createRegistry()` registers the procedures
const INDEX_TS = `// The root registers nothing: import "<package>/register", or give the module to createRegistry()
export * from "./module.js";
export * from "./types.js";
`;

// \`mark procedure new\` appends the types of each procedure, and adds the zod import then.
// An unused import here would fail noUnusedLocals (deep dive CLI-13).
const TYPES_TS = `/**
 * Type definitions of the procedures of this package
 *
 * mark procedure new adds the types of each new procedure here.
 */

export {};
`;

/** The names of a package folder in code: "my-package" gives "myPackage" and "MyPackage". */
function codeNames(name: string): { camel: string; pascal: string } {
  const pascal = name
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join("");
  return { camel: pascal[0]!.toLowerCase() + pascal.slice(1), pascal };
}

function moduleTs(name: string, packageName: string): string {
  const { camel, pascal } = codeNames(name);
  return `/**
 * The procedures of ${packageName} as data. Importing this file registers nothing.
 *
 * Scaffold a procedure with: mark procedure new <name> --path packages/${name}
 */

import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";

export const ${camel}Module: ProcedureModule = defineModule("${packageName}", []);

export default ${camel}Module;

/**
 * This function registers the procedures of ${packageName} in a registry. The default is the
 * global registry.
 */
export function register${pascal}Procedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [${camel}Module]);
}
`;
}

function registerTs(name: string, packageName: string): string {
  const { pascal } = codeNames(name);
  return `/**
 * Importing this file registers the procedures of ${packageName} in the global registry:
 * \`import "${packageName}/register"\`. The package root registers nothing.
 */

import { register${pascal}Procedures } from "./module.js";

export * from "./module.js";

register${pascal}Procedures();
`;
}

/** The negation of the build info file of tsc, which the cue presets write in `dist`. */
const NO_BUILD_INFO = "!dist/.tsbuildinfo";

/**
 * This function gives the field `files` of a new package with `!dist/.tsbuildinfo` after `dist`. So npm does not pack
 * the build info file of tsc (conventions rule `pack-no-buildinfo`). Cue 2.1.2 and earlier write `["dist", "src"]`.
 * A list without the entry `dist` stays as it is.
 */
function filesWithoutBuildInfo(files: unknown): unknown[] {
  const list: unknown[] = Array.isArray(files) ? files : ["dist", "src"];
  const at = list.indexOf("dist");
  if (at < 0 || list.includes(NO_BUILD_INFO)) return list;
  return [...list.slice(0, at + 1), NO_BUILD_INFO, ...list.slice(at + 1)];
}

/**
 * Run the workspace's cue-config CLI (not npx: a new package has no node_modules,
 * and npx would download an unrelated package from the registry).
 */
async function runCueConfig(
  cueCli: string,
  args: string[],
  cwd: string,
  ctx: ProcedureContext
): Promise<void> {
  const result = await ctx.client.call<
    { command: string; args: string[]; cwd: string },
    ShellRunOutput
  >(["shell", "run"], { command: process.execPath, args: [cueCli, ...args], cwd });
  if (!result.success) {
    throw new Error(`cue-config ${args.join(" ")} failed (exit ${result.exitCode}): ${result.stderr || result.stdout}`);
  }
}

/**
 * Create a new client package in the workspace
 */
export async function libNew(input: LibNewInput, ctx: ProcedureContext): Promise<LibNewOutput> {
  const operations: string[] = [];
  const created: string[] = [];
  const errors: string[] = [];
  const packageName = `@procedures/${input.name}`;

  let rootPath: string;
  try {
    rootPath = resolveWorkspaceRoot(input.rootPath);
  } catch (error) {
    return {
      success: false,
      packageName,
      packagePath: "",
      created: [],
      operations: [],
      errors: [error instanceof Error ? error.message : String(error)],
    };
  }

  const packagePath = join(packagesDir(rootPath), input.name);
  const cueCli = join(rootPath, "node_modules", "@mark1russell7", "cue", "dist", "cli.js");

  // Check if package already exists
  const existsResult = await ctx.client.call<{ path: string }, { exists: boolean; path: string }>(
    ["fs", "exists"],
    { path: packagePath }
  );
  if (existsResult.exists) {
    return {
      success: false,
      packageName,
      packagePath,
      created: [],
      operations: [],
      errors: [`Package directory already exists: ${packagePath}`],
    };
  }

  const files = [
    join(packagePath, "src", "index.ts"),
    join(packagePath, "src", "module.ts"),
    join(packagePath, "src", "register.ts"),
    join(packagePath, "src", "types.ts"),
    join(packagePath, "dependencies.json"),
    join(packagePath, "package.json"),
    join(packagePath, "tsconfig.json"),
    join(packagePath, ".gitignore"),
  ];

  if (input.dryRun) {
    return {
      success: true,
      packageName,
      packagePath,
      created: [`${packagePath}/`, `${join(packagePath, "src")}/`, ...files],
      operations: [
        "Would create packages/" + input.name + " with src/index.ts, src/module.ts, src/register.ts and src/types.ts",
        `Would run cue-config init --preset ${input.preset}`,
        "Would run cue-config generate",
        `Would set the package name to ${packageName}, the exports, the files without the build info of tsc, client.procedures and the client dependency`,
        `Would add ${packageName} to the fixed group of ${GROUP_PACKAGE} in .changeset/config.json, at the version of the group`,
        `Would add ${packageName} to the devDependencies of ${LISTING_PACKAGES.join(" and ")}`,
        "Then run pnpm install and pnpm build in the workspace root",
      ],
      errors: [],
    };
  }

  try {
    // Step 1: Create the folders and the source files
    operations.push("Creating directory structure");
    await ctx.client.call<{ path: string; recursive?: boolean }, { path: string; created: boolean }>(
      ["fs", "mkdir"],
      { path: join(packagePath, "src"), recursive: true }
    );
    created.push(`${packagePath}/`, `${join(packagePath, "src")}/`);

    for (const [file, content] of [
      [join(packagePath, "src", "index.ts"), INDEX_TS],
      [join(packagePath, "src", "module.ts"), moduleTs(input.name, packageName)],
      [join(packagePath, "src", "register.ts"), registerTs(input.name, packageName)],
      [join(packagePath, "src", "types.ts"), TYPES_TS],
    ] as const) {
      await ctx.client.call<{ path: string; content: string }, { path: string; bytesWritten: number }>(
        ["fs", "write"],
        { path: file, content }
      );
      created.push(file);
    }

    // Step 2: cue-config init and generate (dependencies.json, package.json, tsconfig.json, .gitignore)
    operations.push(`Running cue-config init --preset ${input.preset}`);
    await runCueConfig(cueCli, ["init", "--preset", input.preset, "--force"], packagePath, ctx);
    created.push(join(packagePath, "dependencies.json"));

    operations.push("Running cue-config generate");
    await runCueConfig(cueCli, ["generate"], packagePath, ctx);
    created.push(join(packagePath, "package.json"), join(packagePath, "tsconfig.json"), join(packagePath, ".gitignore"));

    // Step 3: cue-config writes the CUE default name ("unnamed") and no client fields.
    // Set what a client package needs (see documentation/BUGS-2026-07.md, C5).
    operations.push("Setting the package fields");
    const pkgJsonPath = join(packagePath, "package.json");
    const pkgReadResult = await ctx.client.call<{ path: string }, { path: string; data: unknown }>(
      ["fs", "read", "json"],
      { path: pkgJsonPath }
    );
    const pkgJson = (pkgReadResult.data ?? {}) as Record<string, unknown>;
    pkgJson["name"] = packageName;
    pkgJson["exports"] = {
      ".": { types: "./dist/index.d.ts", import: "./dist/index.js", default: "./dist/index.js" },
      "./module": { types: "./dist/module.d.ts", import: "./dist/module.js", default: "./dist/module.js" },
      "./register": { types: "./dist/register.d.ts", import: "./dist/register.js", default: "./dist/register.js" },
    };
    // Only the register entry has a side effect, so a bundler can drop the rest
    pkgJson["sideEffects"] = ["./dist/register.js"];
    pkgJson["files"] = filesWithoutBuildInfo(pkgJson["files"]);
    pkgJson["client"] = { procedures: "./dist/register.js" };
    pkgJson["dependencies"] = {
      ...((pkgJson["dependencies"] as Record<string, string> | undefined) ?? {}),
      // The published range is a caret range, so an app that installs two packages can get one copy of the client.
      "@procedures/client": "workspace:^",
      zod: "^4.6.5",
    };

    // Step 4: the new package joins the fixed group of the client, at the version of the group.
    // Before, it kept the version of cue (0.1.0), and the package check failed on two versions.
    const manifests = await manifestsOf(rootPath, ctx);
    const group = await groupOf(rootPath, packageName, manifests, ctx);
    if (group !== undefined) {
      pkgJson["version"] = group.version;
      operations.push(`Setting the version to ${group.version}, the version of the fixed group of ${GROUP_PACKAGE}`);
      // The package check and the conventions refuse a public package with no license, repository, homepage or author.
      Object.assign(pkgJson, publishFieldsOf(group.manifest, `packages/${input.name}`));
      operations.push(`Copying the publish fields of ${GROUP_PACKAGE}`);
      const licensePath = join(group.folder, "LICENSE");
      const { exists: hasLicense } = await ctx.client.call<{ path: string }, { exists: boolean }>(["fs", "exists"], { path: licensePath });
      if (hasLicense) {
        const { content } = await ctx.client.call<{ path: string }, { content: string }>(["fs", "read"], { path: licensePath });
        await ctx.client.call<{ path: string; content: string }, { path: string; bytesWritten: number }>(["fs", "write"], { path: join(packagePath, "LICENSE"), content });
        created.push(join(packagePath, "LICENSE"));
      }
    }
    await ctx.client.call<{ path: string; content: string }, { path: string; bytesWritten: number }>(
      ["fs", "write"],
      { path: pkgJsonPath, content: JSON.stringify(pkgJson, null, 2) + "\n" }
    );
    if (group?.joined.changed === true) {
      operations.push(`Adding ${packageName} to the fixed group of ${GROUP_PACKAGE} in .changeset/config.json`);
      await ctx.client.call<{ path: string; content: string }, { path: string; bytesWritten: number }>(
        ["fs", "write"],
        { path: group.configPath, content: JSON.stringify({ ...group.config, fixed: group.joined.fixed }, null, 2) + "\n" }
      );
    }

    // Step 5: the packages that list each package get the new one, so the first CI run finds it
    for (const { path, manifest } of manifests) {
      const listing = LISTING_PACKAGES.find((name) => name === manifest["name"]);
      const changed = listing === undefined ? undefined : withDevDependency(manifest, packageName);
      if (changed === undefined) continue;
      operations.push(`Adding ${packageName} to the devDependencies of ${listing}`);
      await ctx.client.call<{ path: string; content: string }, { path: string; bytesWritten: number }>(
        ["fs", "write"],
        { path, content: JSON.stringify(changed, null, 2) + "\n" }
      );
    }
    operations.push(...nextSteps(input.name, packageName, rootPath));
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  return {
    success: errors.length === 0,
    packageName,
    packagePath,
    created,
    operations,
    errors,
  };
}
