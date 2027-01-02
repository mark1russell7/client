/**
 * lib.audit procedure
 *
 * Validates the workspace packages against the package template, and checks for
 * pnpm settings that do not work in a workspace.
 *
 * The audit also examines the procedures of the registry of the host. This registry is the
 * place where the audit finds the procedures: it imports no package code. `mark` builds its
 * registry from the built `./module` entry of each package that declares `client.procedures`.
 * Thus the audit does not examine a package that has no build.
 */

import { basename, join } from "node:path";
import { PROCEDURE_REGISTRY, effectsOf, pathToKey, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import type {
  FlagNotice,
  LibAuditInput,
  LibAuditOutput,
  PackageAuditResult,
  PnpmIssue,
  ProcedureIssue,
} from "../../types.js";
import { libScan } from "./scan.js";
import { resolveWorkspaceRoot } from "../../workspace.js";
import { filesOf } from "../../files.js";
import { CLI_GLOBAL_FLAGS } from "../../cli-flags.js";

/**
 * The files and folders every client package has. dist/ is not in the list:
 * it is build output and does not exist before `pnpm build`.
 */
export const PACKAGE_TEMPLATE: { files: string[]; dirs: string[] } = {
  files: ["package.json", "tsconfig.json", "dependencies.json", ".gitignore"],
  dirs: ["src"],
};

/**
 * Folders under packages/ that are not client packages.
 * A workspace that comes from the template keeps its repository tool in packages/cli, which does not
 * use cue-config. This repository has no such folder since 2026-10-17.
 */
const NOT_CLIENT_PACKAGES = new Set(["cli"]);

/** This function tells if a path exists. A path that the system does not let it examine is an error, and not a missing path. */
async function pathExists(pathStr: string, ctx: ProcedureContext): Promise<boolean> {
  const result = await filesOf(ctx).call(["fs", "exists"], { path: pathStr });
  return result.exists;
}

/**
 * Package.json structure for pnpm validation
 */
interface PackageJson {
  name?: string;
  private?: boolean;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  pnpm?: unknown;
}

/**
 * Check for pnpm configuration that does not work in a workspace
 */
async function checkPnpmIssues(
  pkgPath: string,
  workspacePackages: Set<string>,
  ctx: ProcedureContext
): Promise<PnpmIssue[]> {
  const issues: PnpmIssue[] = [];

  if (await pathExists(join(pkgPath, "package-lock.json"), ctx)) {
    issues.push({
      type: "npm-lockfile",
      message: "Found package-lock.json - the workspace uses the root pnpm-lock.yaml",
    });
  }
  if (await pathExists(join(pkgPath, "pnpm-lock.yaml"), ctx)) {
    issues.push({
      type: "package-lockfile",
      message: "Found a per-package pnpm-lock.yaml - the workspace uses the root pnpm-lock.yaml",
    });
  }

  let pkgJson: PackageJson;
  try {
    const result = await filesOf(ctx).call(
      ["fs", "read", "json"],
      { path: join(pkgPath, "package.json") }
    );
    pkgJson = result.data as PackageJson;
  } catch {
    return issues;
  }

  if (pkgJson.pnpm !== undefined) {
    issues.push({
      type: "ignored-pnpm-field",
      message: 'The "pnpm" field of a workspace package is ignored - use the root pnpm-workspace.yaml',
    });
  }

  // A dependency on another workspace package must use the workspace link, not a git reference.
  // The users of a public package get the range of its `dependencies`, so it is a caret range. A peer range is always one.
  for (const [deps, link] of [[pkgJson.dependencies, pkgJson.private === true ? "workspace:*" : "workspace:^"], [pkgJson.devDependencies, "workspace:*"], [pkgJson.peerDependencies, "workspace:^"]] as const) {
    for (const [name, spec] of Object.entries(deps ?? {})) {
      if (workspacePackages.has(name) && !spec.startsWith("workspace:")) {
        issues.push({
          type: "not-workspace-link",
          message: `"${name}" is a workspace package but the dependency is "${spec}" - use "${link}"`,
          package: name,
        });
      }
    }
  }

  return issues;
}

/**
 * Audit a single package against the template
 */
async function auditPackage(
  pkgPath: string,
  pkgName: string,
  template: { files: string[]; dirs: string[] },
  workspacePackages: Set<string>,
  fix: boolean,
  ctx: ProcedureContext
): Promise<PackageAuditResult> {
  const missingFiles: string[] = [];
  const missingDirs: string[] = [];
  const fixedFiles: string[] = [];
  const fixedDirs: string[] = [];

  let pnpmIssues: PnpmIssue[] = [];
  let error: string | undefined;

  // The error of one package does not stop the audit of the others, and the result keeps the repairs before the error
  try {
    // Check required directories
    for (const dir of template.dirs) {
      const dirPath = join(pkgPath, dir);
      if (!(await pathExists(dirPath, ctx))) {
        missingDirs.push(dir);
        if (fix) {
          try {
            await filesOf(ctx).call(
              ["fs", "mkdir"],
              { path: dirPath, recursive: true }
            );
            fixedDirs.push(dir);
          } catch {
            // Could not fix
          }
        }
      }
    }

    // Check required files
    for (const file of template.files) {
      const filePath = join(pkgPath, file);
      if (!(await pathExists(filePath, ctx))) {
        missingFiles.push(file);
        if (fix) {
          // Only fix certain files with sensible defaults
          try {
            if (file === "dependencies.json") {
              // The mode create keeps a file that another writer made after the check
              await filesOf(ctx).call(
                ["fs", "write"],
                {
                  path: filePath,
                  mode: "create",
                  content: JSON.stringify(
                    { $schema: "./node_modules/@mark1russell7/cue/dependencies/schema.json", dependencies: ["ts", "node"] },
                    null,
                    2
                  ) + "\n"
                }
              );
              fixedFiles.push(file);
            } else if (file === ".gitignore") {
              await filesOf(ctx).call(
                ["fs", "write"],
                { path: filePath, mode: "create", content: "node_modules/\ndist/\n.tsbuildinfo\n" }
              );
              fixedFiles.push(file);
            }
            // Don't auto-create package.json or tsconfig.json - those need cue-config generate
          } catch {
            // Could not fix
          }
        }
      }
    }

    // Check pnpm configuration
    pnpmIssues = await checkPnpmIssues(pkgPath, workspacePackages, ctx);
  } catch (thrown) {
    ctx.signal?.throwIfAborted();
    error = thrown instanceof Error ? thrown.message : String(thrown);
  }

  // Remove fixed items from missing lists
  const stillMissingFiles = missingFiles.filter((f) => !fixedFiles.includes(f));
  const stillMissingDirs = missingDirs.filter((d) => !fixedDirs.includes(d));

  // Package is valid only if the audit ended, with no missing files/dirs AND no pnpm issues
  const isValid = error === undefined && stillMissingFiles.length === 0 && stillMissingDirs.length === 0 && pnpmIssues.length === 0;

  return {
    name: pkgName,
    path: pkgPath,
    valid: isValid,
    missingFiles: stillMissingFiles,
    missingDirs: stillMissingDirs,
    pnpmIssues,
    ...(fix && fixedFiles.length > 0 ? { fixedFiles } : {}),
    ...(fix && fixedDirs.length > 0 ? { fixedDirs } : {}),
    ...(error === undefined ? {} : { error }),
  };
}

/**
 * The field names of a procedure's input schema (a Zod object)
 */
function inputFieldNames(schema: unknown): string[] {
  const node = schema as { shape?: unknown; _def?: { shape?: () => Record<string, unknown> } } | undefined;
  if (node?.shape && typeof node.shape === "object") {
    return Object.keys(node.shape);
  }
  if (typeof node?._def?.shape === "function") {
    return Object.keys(node._def.shape());
  }
  return [];
}

/**
 * The procedure flags that hide a global flag of `mark` after the command path. `mark` gives a
 * flag after the path to the procedure when the procedure declares it, so the user must give
 * the global flag before the command. The server options (`--port`, `--host`, `--transport`)
 * are not reported: they are global only with `--server`, which takes no command.
 */
export function findFlagNotices(procedures: readonly AnyProcedure[]): FlagNotice[] {
  const notices: FlagNotice[] = [];
  const globals = CLI_GLOBAL_FLAGS.filter((flag) => !flag.serverOption);
  for (const procedure of procedures) {
    const name = procedure.path.join(" ");
    const shorts = ((procedure.metadata ?? {}) as { shorts?: Record<string, string> }).shorts ?? {};
    for (const [field, letter] of Object.entries(shorts)) {
      const global = globals.find((flag) => flag.short === letter);
      if (global) {
        notices.push({ procedure: name, flag: `-${letter} (${field})`, global: `-${letter} (--${global.long})` });
      }
    }
    for (const field of inputFieldNames(procedure.input)) {
      const kebab = field.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
      const global = globals.find((flag) => flag.long === field || flag.long === kebab);
      if (global) {
        notices.push({ procedure: name, flag: `--${kebab}`, global: `--${global.long}` });
      }
    }
  }
  return notices;
}

/**
 * This function gives a `missing-effects` issue for each procedure without `metadata.effects`,
 * in the order of the paths. A host with a capability refuses such a procedure. `procedure new`
 * writes no effects on purpose, because a default of "pure" can be false. The author writes them.
 */
export function findMissingEffects(procedures: readonly AnyProcedure[]): ProcedureIssue[] {
  return procedures
    .filter((procedure) => effectsOf(procedure) === undefined)
    .map((procedure) => pathToKey(procedure.path))
    .sort()
    .map((procedure) => ({
      type: "missing-effects",
      procedure,
      message: `${procedure} has no metadata.effects: a host with a capability refuses it`,
    }));
}

/**
 * Audit all client packages of the workspace against the package template. The result also
 * lists the procedure flags that hide a global flag of `mark` (information only), and the
 * procedures without `metadata.effects` (warnings). The two lists come from the registry of the
 * invocation, else from the global registry. They do not change `success`.
 */
export async function libAudit(input: LibAuditInput, ctx: ProcedureContext): Promise<LibAuditOutput> {
  const template = PACKAGE_TEMPLATE;
  const procedures = (ctx?.registry ?? PROCEDURE_REGISTRY).getAll();
  const flagNotices = findFlagNotices(procedures);
  const procedureIssues = findMissingEffects(procedures);
  const empty: LibAuditOutput = {
    success: false,
    flagNotices,
    procedureIssues,
    template,
    results: [],
    summary: { total: 0, valid: 0, invalid: 0 },
  };

  let rootPath: string;
  try {
    rootPath = resolveWorkspaceRoot(input.rootPath);
  } catch {
    return empty;
  }

  const scan = await libScan({ rootPath }, ctx);
  const workspacePackages = new Set(Object.keys(scan.packages));
  const results: PackageAuditResult[] = [];

  for (const info of Object.values(scan.packages)) {
    if (NOT_CLIENT_PACKAGES.has(basename(info.repoPath))) {
      continue;
    }
    results.push(await auditPackage(info.repoPath, info.name, template, workspacePackages, input.fix, ctx));
  }

  // The scan has no name for a package whose package.json it cannot read. A folder with no package.json is not a package.
  for (const { path, error } of scan.warnings) {
    if (error === undefined || NOT_CLIENT_PACKAGES.has(basename(path))) continue;
    results.push({ name: basename(path), path, valid: false, missingFiles: [], missingDirs: [], pnpmIssues: [], error });
  }

  const validCount = results.filter((r) => r.valid).length;
  const invalidCount = results.filter((r) => !r.valid).length;

  return {
    success: invalidCount === 0,
    flagNotices,
    procedureIssues,
    template,
    results,
    summary: {
      total: results.length,
      valid: validCount,
      invalid: invalidCount,
    },
  };
}
