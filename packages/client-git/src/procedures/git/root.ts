/**
 * Git under the root of the files of a host (roadmap R33, tracker item O35).
 *
 * A host with a root (`confineToRoot()` of `@procedures/fs`) examines the path inputs of each
 * `git.*` procedure, and it gives the handler the root in `ctx.fsRoot`. The handler then runs in
 * `underGitRoot()`, and each `git()` call of the handler gets these changes:
 *
 * - The working folder must be in the root. `GIT_CEILING_DIRECTORIES` is the parent of the root, so
 *   git does not look for a repository above the root.
 * - The configuration of the system does not apply (`GIT_CONFIG_NOSYSTEM`). The global
 *   configuration is a file of this process with only the identity of the user of the host
 *   (`GIT_CONFIG_GLOBAL`). The variables that move the repository (`GIT_DIR`, `GIT_WORK_TREE` and
 *   the others) do not apply.
 * - The options of `SAFE_CONFIG` turn off the hooks, `core.fsmonitor`, the transports `file` and
 *   `ext` (and each transport other than https, http, ssh and git), the recursion into
 *   submodules, and the automatic maintenance.
 * - Before the first git command in a folder, `examineRepository()` examines the repository: its
 *   folders, its links and its alternates must be in the root, and its configuration must not
 *   start a program (`refusedConfigKeys()`). A repository with submodules is refused.
 * - Before a command that continues a rebase, the todo file must have no `exec` line.
 * - A `git diff` with a ref or a path in a folder with no repository is refused, because it reads its refs as paths.
 *
 * A refusal is `FORBIDDEN` with the reason `outside-root`. Without a root, nothing changes.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { rmSync } from "node:fs";
import { access, mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { InvocationError, type ProcedurePath } from "@procedures/client";
import { inRoot, isInside, outsideRoot, realPathIsInside, resolveRoot, type ResolvedRoot } from "@procedures/fs/root";
import { runCommand } from "@procedures/shell/command";
import { alternateFolders, continuesRebase, isMissing, linksIn, programOfOpenRebase } from "./repository-files.js";

/** The root of one call of a git procedure. */
export interface GitRoot {
  /** The root, and its real path. */
  readonly root: ResolvedRoot;
  /** The procedure, for the errors. */
  readonly procedure: ProcedurePath;
  /**
   * The examinations of the repositories, by working folder. Each gives the git folder, or `undefined`
   * for a folder with no repository. One call examines a repository one time.
   */
  readonly examined: Map<string, Promise<string | undefined>>;
}

const roots = new AsyncLocalStorage<GitRoot>();

/**
 * This function runs the handler of a git procedure. With a root, each `git()` call of the handler
 * stays in the root. Without a root, it only runs the handler.
 */
export async function underGitRoot<T>(folder: string | undefined, procedure: ProcedurePath, handler: () => Promise<T>): Promise<T> {
  if (folder === undefined) return handler();
  const root = await resolveRoot(folder, "the git procedures");
  return roots.run({ root, procedure, examined: new Map() }, handler);
}

/** This function gives the root of the current call, or undefined without a root. */
export function currentGitRoot(): GitRoot | undefined {
  return roots.getStore();
}

/**
 * This function gives the absolute path of a path that a git procedure makes from its input, for
 * example the folder of a clone. Under a root, a path outside the root is refused.
 */
export async function pathInGitRoot(path: string): Promise<string> {
  const current = currentGitRoot();
  if (current === undefined) return resolve(path);
  return inRoot(current.root, path, current.procedure);
}

/**
 * This function refuses, under a root, the URL of a remote that starts a program: the form
 * `<transport>::<address>` starts the remote helper `git-remote-<transport>`, and `ext::` starts
 * a command.
 */
export function remoteUrlInGitRoot(url: string): string {
  const current = currentGitRoot();
  if (current !== undefined && url.includes("::")) {
    throw outsideRoot(current.procedure, `under the root ${current.root.folder}, a remote URL with "::" is refused, because it starts a program: ${url}`);
  }
  return url;
}

// =============================================================================
// The command line and the environment of git under a root
// =============================================================================

/**
 * The configuration of each git command under a root, as `-c` options. A `-c` option overrides each
 * configuration file. Git gives these options to the git commands that it starts.
 */
export function safeConfig(hooks: string): string[] {
  return noProgramConfig(hooks, "never");
}

/**
 * The `-c` options that stop git from starting a program of the repository: no hook, no
 * `core.fsmonitor`, no `ext::`, no remote helper and no git in a submodule. `file` is the rule of
 * the transport of a local path. A root gives `never`, because the path can be outside the root.
 */
export function noProgramConfig(hooks: string, file: "always" | "never"): string[] {
  return [
    // No hook runs: the folder is empty
    `core.hooksPath=${hooks}`,
    "core.fsmonitor=false",
    // Only the transports of git: no ext:: and no remote helper. The rule of a transport overrides
    // protocol.allow, so file and ext get their own rule.
    "protocol.allow=never",
    `protocol.file.allow=${file}`,
    "protocol.ext.allow=never",
    "protocol.https.allow=always",
    "protocol.http.allow=always",
    "protocol.ssh.allow=always",
    "protocol.git.allow=always",
    // Git does not start git in a submodule
    "diff.ignoreSubmodules=all",
    "submodule.recurse=false",
    "fetch.recurseSubmodules=false",
    "push.recurseSubmodules=no",
    "status.submoduleSummary=false",
    // No automatic maintenance: its gc starts the program of gc.recentObjectsHook
    "gc.auto=0",
    "maintenance.auto=false",
    // The default text of a line of a todo file: a line break in this format makes an exec line
    "rebase.instructionFormat=",
    // git log does not start the program that examines a signature
    "log.showSignature=false",
  ].flatMap((option) => ["-c", option]);
}

/**
 * The variables of the environment that move the repository, add configuration or allow a
 * transport. Under a root, git does not get them.
 */
const REMOVED_VARIABLES = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_COMMON_DIR",
  "GIT_INDEX_FILE",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_NAMESPACE",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_PREFIX",
  "GIT_GRAFT_FILE",
  "GIT_SHALLOW_FILE",
  "GIT_CONFIG",
  "GIT_CONFIG_SYSTEM",
  "GIT_CONFIG_PARAMETERS",
  "GIT_CONFIG_COUNT",
  "GIT_EXTERNAL_DIFF",
  "GIT_TEMPLATE_DIR",
  "GIT_ATTR_SOURCE",
  "GIT_ALLOW_PROTOCOL",
] as const;

/** The folders of `GIT_CEILING_DIRECTORIES` for a root: the parent of the root, as given and as its real path. */
export function ceilingOf(root: ResolvedRoot): string {
  const parents = new Set<string>();
  for (const folder of [root.folder, root.real]) {
    const parent = dirname(folder);
    // A root at the top of a drive has no parent
    if (parent !== folder) parents.add(parent);
  }
  return [...parents].join(delimiter);
}

/** This function gives the environment of git under a root. */
export function rootEnvironment(root: ResolvedRoot, setup: GitRootSetup): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {};
  for (const name of REMOVED_VARIABLES) env[name] = undefined;
  env["GIT_CEILING_DIRECTORIES"] = ceilingOf(root);
  env["GIT_CONFIG_NOSYSTEM"] = "1";
  env["GIT_CONFIG_GLOBAL"] = setup.globalConfig;
  // No prompt for a password: the call has no terminal
  env["GIT_TERMINAL_PROMPT"] = "0";
  return env;
}

/** The files of this process for git under a root. */
export interface GitRootSetup {
  /** An empty folder: the hooks folder of each repository under a root. */
  readonly hooks: string;
  /** The global configuration under a root: only the identity of the user of the host. */
  readonly globalConfig: string;
  /**
   * The global configurations of the repositories, by git folder. It is undefined when the global configuration of
   * the host has no conditional include: then `globalConfig` is right for each repository.
   */
  readonly byRepository?: Map<string, Promise<string>> | undefined;
}

/** The keys of the global configuration that git under a root keeps. They start no program. */
const KEPT_GLOBAL_KEYS = ["user.name", "user.email", "init.defaultbranch"] as const;

/** The pattern of the keys that the setup reads: the kept keys, and each conditional include. */
const GLOBAL_KEYS_PATTERN = "^(user\\.(name|email)|init\\.defaultbranch|includeif\\..*)$";

/** The values that the global configuration of the host has in a folder. Git reads the conditional includes for that folder. */
async function hostGlobalConfig(cwd: string, env?: Record<string, string | undefined>): Promise<ReadonlyMap<string, string>> {
  const listed = await runCommand("git", { args: ["config", "--global", "--includes", "-z", "--get-regexp", GLOBAL_KEYS_PATTERN], cwd, env });
  const values = new Map<string, string>();
  for (const entry of listed.success ? listed.stdout.split("\0") : []) {
    const end = entry.indexOf("\n");
    // The last value of a key wins, as in git
    if (end > 0) values.set(entry.slice(0, end), entry.slice(end + 1));
  }
  return values;
}

/** This function writes the kept keys of the host to a configuration file of this process. */
async function writeGlobalConfig(file: string, values: ReadonlyMap<string, string>): Promise<string> {
  await writeFile(file, "");
  for (const key of KEPT_GLOBAL_KEYS) {
    const value = values.get(key);
    // Git writes the value, so a special character of the value stays correct
    if (value !== undefined) await runCommand("git", { args: ["config", "--file", file, key, value], cwd: dirname(file) });
  }
  return file;
}

/**
 * This function gives the global configuration for an examined repository. A conditional include of the host, for
 * example `[includeIf "gitdir:~/work/"]`, can give a repository its own identity.
 */
async function globalConfigOf(files: GitRootSetup, folder: string, gitDir: string, env: Record<string, string | undefined>): Promise<string> {
  const { byRepository } = files;
  if (byRepository === undefined) return files.globalConfig;
  let config = byRepository.get(gitDir);
  if (config === undefined) {
    const file = join(dirname(files.globalConfig), `repository-${byRepository.size}.gitconfig`);
    config = hostGlobalConfig(folder, { ...env, GIT_CONFIG_GLOBAL: process.env["GIT_CONFIG_GLOBAL"] }).then((values) => writeGlobalConfig(file, values));
    byRepository.set(gitDir, config);
    // The next call tries again
    config.catch(() => byRepository.delete(gitDir));
  }
  return config;
}

let setup: Promise<GitRootSetup> | undefined;

/** The folder of the files of git under a root, when they exist. */
let setupFolder: string | undefined;

/**
 * This function makes the files of git under a root one time for each process: a new folder in
 * the temporary folder, with an empty hooks folder and a global configuration. The configuration
 * has only the identity of the user from the global configuration of the host, so a commit works.
 * The identity can be in a file that the global configuration includes, also with a condition (`globalConfigOf()`).
 * The process deletes the folder at its end (`removeGitRootSetup()`).
 */
export function gitRootSetup(): Promise<GitRootSetup> {
  setup ??= makeSetup();
  return setup;
}

/**
 * This function deletes the files of git under a root. The process starts it at its end. The next
 * git command under a root makes the files again.
 */
export function removeGitRootSetup(): void {
  if (setupFolder !== undefined) rmSync(setupFolder, { recursive: true, force: true });
  setupFolder = undefined;
  setup = undefined;
}

async function makeSetup(): Promise<GitRootSetup> {
  try {
    const folder = await mkdtemp(join(tmpdir(), "procedures-git-root-"));
    setupFolder = folder;
    process.once("exit", removeGitRootSetup);
    const hooks = join(folder, "hooks");
    await mkdir(hooks);
    const globalConfig = join(folder, "global.gitconfig");
    const values = await hostGlobalConfig(folder);
    await writeGlobalConfig(globalConfig, values);
    const conditional = [...values.keys()].some((key) => key.startsWith("includeif."));
    return { hooks, globalConfig, byRepository: conditional ? new Map() : undefined };
  } catch (error) {
    // The next call tries again
    setup = undefined;
    throw error;
  }
}

// =============================================================================
// The configuration of a repository
// =============================================================================

/** The keys (section.name, or section.subsection.name as section.*.name) that start a program. */
const PROGRAM_KEYS: ReadonlySet<string> = new Set([
  "core.sshcommand",
  "core.gitproxy",
  "core.askpass",
  "core.editor",
  "core.pager",
  "core.alternaterefscommand",
  "sequence.editor",
  "diff.external",
  "diff.tool",
  "diff.guitool",
  "merge.tool",
  "merge.guitool",
  "credential.helper",
  "credential.*.helper",
  "gpg.program",
  "gpg.*.program",
  "gpg.ssh.defaultkeycommand",
  "filter.*.clean",
  "filter.*.smudge",
  "filter.*.process",
  "diff.*.command",
  "diff.*.textconv",
  "merge.*.driver",
  "difftool.*.cmd",
  "difftool.*.path",
  "mergetool.*.cmd",
  "mergetool.*.path",
  "remote.*.uploadpack",
  "remote.*.receivepack",
  "remote.*.vcs",
  "uploadpack.packobjectshook",
  "gc.recentobjectshook",
  "interactive.difffilter",
  "tar.*.command",
  "trailer.*.command",
  "trailer.*.cmd",
  // A transport that the -c options do not name, for example the remote helper of foo://
  "protocol.*.allow",
]);

/** The keys that name a file outside the repository. */
const OUTSIDE_KEYS: ReadonlySet<string> = new Set([
  "core.worktree",
  "core.excludesfile",
  "core.attributesfile",
  "commit.template",
  "include.path",
  "includeif.*.path",
  "init.templatedir",
  "mailmap.file",
  "blame.ignorerevsfile",
  "diff.orderfile",
  "gpg.ssh.allowedsignersfile",
  "gpg.ssh.revocationfile",
  "format.signaturefile",
  // A folder that gets the filtered packs
  "gc.repackfilterto",
  // A bundle URI can be a local file
  "fetch.bundleuri",
  "transfer.bundleuri",
  ...["sslcert", "sslkey", "sslcainfo", "sslcapath", "cookiefile", "proxysslcert", "proxysslkey", "proxysslcainfo", "pinnedpubkey"].flatMap((name) => [
    `http.${name}`,
    `http.*.${name}`,
  ]),
]);

/** The sections that start a program: `pager.<command>` and the hooks of the configuration. */
const PROGRAM_SECTIONS: ReadonlySet<string> = new Set(["pager", "hook"]);

/** The sections that a root also refuses as a whole: `protocol.*` allows a transport again, and a bundle URI can be a local file. */
const ROOT_SECTIONS: ReadonlySet<string> = new Set(["protocol", "bundle"]);

/** The keys that start the program of the signatures when they are not false. */
const SIGNING_KEYS: ReadonlySet<string> = new Set(["commit.gpgsign", "tag.gpgsign", "tag.forcesignannotated", "push.gpgsign", "merge.verifysignatures"]);

/** The values that turn off a boolean key. */
const FALSE_VALUES: ReadonlySet<string> = new Set(["false", "no", "off", "0"]);

/** The parts of a configuration key: the section and the name in lower case, and the subsection. */
function partsOf(key: string): { section: string; subsection: string | undefined; name: string } {
  const first = key.indexOf(".");
  const last = key.lastIndexOf(".");
  if (first === -1) return { section: key.toLowerCase(), subsection: undefined, name: "" };
  return {
    section: key.slice(0, first).toLowerCase(),
    subsection: first === last ? undefined : key.slice(first + 1, last),
    name: key.slice(last + 1).toLowerCase(),
  };
}

/** True when a set of keys has the key of these parts. */
function hasKey(keys: ReadonlySet<string>, section: string, subsection: string | undefined, name: string): boolean {
  if (keys.has(subsection === undefined ? `${section}.${name}` : `${section}.*.${name}`)) return true;
  // gpg.ssh.defaultKeyCommand and gpg.ssh.allowedSignersFile have a fixed subsection
  return subsection !== undefined && keys.has(`${section}.${subsection.toLowerCase()}.${name}`);
}

/** True when a key of the configuration of a repository starts a program or names a file outside it. A root refuses these keys. */
export function isRefusedConfigKey(key: string, value: string | undefined): boolean {
  const { section, subsection, name } = partsOf(key);
  return ROOT_SECTIONS.has(section) || hasKey(OUTSIDE_KEYS, section, subsection, name) || startsProgram(key, value);
}

/**
 * True when a key of the configuration of a repository starts a program. The key counts also when
 * the next git command does not start that program: the examination does not know the next commands.
 */
export function startsProgram(key: string, value: string | undefined): boolean {
  const { section, subsection, name } = partsOf(key);
  if (PROGRAM_SECTIONS.has(section) || hasKey(PROGRAM_KEYS, section, subsection, name)) return true;
  if (subsection === undefined && SIGNING_KEYS.has(`${section}.${name}`)) return !FALSE_VALUES.has((value ?? "true").trim().toLowerCase());
  // A remote helper: `<transport>::<address>`, also as the base of url.<base>.insteadOf
  if (section === "remote" && (name === "url" || name === "pushurl")) return (value ?? "").includes("::");
  if (section === "url" && (subsection ?? "").includes("::")) return true;
  // `!command` as the update of a submodule
  if (section === "submodule" && name === "update") return (value ?? "").trim().startsWith("!");
  return false;
}

/** One entry of `git config --list --show-scope -z`. */
export interface ConfigEntry {
  readonly scope: string;
  readonly key: string;
  readonly value: string | undefined;
}

/**
 * The scopes of the configuration of the host: its programs are programs of the host, not of the
 * project. A root has no system configuration, and its global configuration is a file of this process.
 */
const HOST_SCOPES: ReadonlySet<string> = new Set(["system", "global", "command"]);

/** This function reads the output of `git config --list --show-scope -z`: the scope, then the key and the value. */
export function parseConfigList(output: string): ConfigEntry[] {
  const fields = output.split("\0");
  const entries: ConfigEntry[] = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const scope = fields[i]!;
    const entry = fields[i + 1]!;
    const newline = entry.indexOf("\n");
    entries.push(newline === -1 ? { scope, key: entry, value: undefined } : { scope, key: entry.slice(0, newline), value: entry.slice(newline + 1) });
  }
  return entries;
}

/**
 * This function gives the keys of the configuration of a repository that `refuses` refuses. The
 * default is the rule of a root, `isRefusedConfigKey()`. It examines the files of the repository
 * (the scopes `local` and `worktree`), not the configuration of the host (`HOST_SCOPES`).
 */
export function refusedConfigKeys(entries: readonly ConfigEntry[], refuses: (key: string, value: string | undefined) => boolean = isRefusedConfigKey): string[] {
  const refused = new Set<string>();
  for (const entry of entries) {
    if (HOST_SCOPES.has(entry.scope)) continue;
    if (refuses(entry.key, entry.value)) refused.add(entry.key);
  }
  return [...refused];
}

// =============================================================================
// The examination of a repository
// =============================================================================

/** This function runs git for an examination, with the environment of the root. */
async function examine(args: string[], cwd: string, env: Record<string, string | undefined>, hooks: string, input?: string) {
  return runCommand("git", { args: [...safeConfig(hooks), ...args], cwd, env, input });
}

/** True when the real path of a path is in the root. A network path of another share is outside, and the check does not open it. */
async function isInRoot(root: ResolvedRoot, path: string): Promise<boolean> {
  return realPathIsInside(root, path);
}

/** True when a file or a folder exists. */
export async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

/** True when a folder has the files of a git folder: `HEAD`, `objects` and `refs`, as a bare repository has. */
async function isGitFolder(folder: string): Promise<boolean> {
  for (const name of ["HEAD", "objects", "refs"]) if (!(await exists(join(folder, name)))) return false;
  return true;
}

/**
 * True when a folder from the working folder up to the root has `.git`, or is a git folder. Git
 * then found a repository that it could not examine.
 */
async function looksLikeRepository(cwd: string, root: string): Promise<boolean> {
  let folder = cwd;
  for (;;) {
    if ((await exists(join(folder, ".git"))) || (await isGitFolder(folder))) return true;
    const parent = dirname(folder);
    if (!isInside(root, parent) || parent === folder) return false;
    folder = parent;
  }
}

/**
 * This function examines the repository of a working folder under a root, and it gives the git
 * folder. It refuses:
 * - a repository whose folders are outside the root (a `.git` file can name another folder);
 * - a symlink in the git folder that leads out of the root: git reads and writes through it;
 * - an alternate object folder outside the root, also of an alternate (`alternateFolders()`);
 * - a configuration with a key that starts a program or names a file outside the repository;
 * - a repository with submodules: git starts git in each submodule, with its configuration.
 *
 * A folder that is not in a repository gives `undefined`: the command makes one (`git init`,
 * `git clone`), or it fails.
 */
export async function examineRepository(current: GitRoot, cwd: string, env: Record<string, string | undefined>, hooks: string): Promise<string | undefined> {
  const { root, procedure } = current;
  const refuse = (message: string) => outsideRoot(procedure, `under the root ${root.folder}, ${message}`);

  const located = await examine(["rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir", "--is-bare-repository"], cwd, env, hooks);
  const [gitDir, commonDir, bare] = located.success ? located.stdout.split(/\r?\n/) : [];
  if (!gitDir || !commonDir) {
    // The text of the error of git depends on the language, so the folders decide
    if (await looksLikeRepository(cwd, root.folder)) {
      throw refuse(`git cannot examine the repository of ${cwd}: ${located.stderr.trim()}`);
    }
    return undefined;
  }

  for (const path of [gitDir, commonDir]) {
    if (!(await isInRoot(root, path))) throw refuse(`the repository of ${cwd} is outside the root: ${path}`);
  }
  // The git folder of a linked working tree is in the common folder
  await refuseLinksOut(root, isInside(commonDir, gitDir) ? [commonDir] : [commonDir, gitDir], refuse);

  const alternates = await alternateFolders(join(commonDir, "objects"), (path) => isInRoot(root, path)).catch((error: unknown) => {
    throw refuse(`the alternates of the repository ${gitDir} cannot be read: ${(error as Error).message}`);
  });
  if (alternates.refused !== undefined) throw refuse(`the repository ${gitDir} reads objects outside the root: ${alternates.refused}`);
  await refuseLinksOut(root, alternates.folders, refuse);

  const config = await examine(["config", "--list", "--no-includes", "--show-scope", "-z"], cwd, env, hooks);
  if (!config.success) throw refuse(`git cannot read the configuration of the repository ${gitDir}: ${config.stderr.trim()}`);
  const keys = refusedConfigKeys(parseConfigList(config.stdout));
  if (keys.length > 0) {
    throw refuse(`the configuration of the repository ${gitDir} can start a program or read a file outside the root: ${keys.join(", ")}`);
  }

  // A submodule: .gitmodules in the working tree, in the index or at HEAD
  let modules = false;
  if (bare !== "true") {
    const top = await examine(["rev-parse", "--show-toplevel"], cwd, env, hooks);
    if (top.success && (await exists(join(top.stdout.trim(), ".gitmodules")))) modules = true;
  }
  if (!modules) {
    const objects = await examine(["cat-file", "--batch-check"], cwd, env, hooks, ":.gitmodules\nHEAD:.gitmodules\n");
    if (!objects.success) throw refuse(`git cannot examine the repository ${gitDir}: ${objects.stderr.trim()}`);
    modules = objects.stdout.split(/\r?\n/).some((line) => line !== "" && !line.endsWith(" missing"));
  }
  if (modules) {
    throw refuse(`the repository ${gitDir} has submodules (.gitmodules), and git starts git in each submodule with the configuration of the submodule`);
  }
  return gitDir;
}

/**
 * This function refuses a symlink in the folders whose real path is outside the root. It also examines the folder that
 * a link in the root points to, because git goes through the link. A folder that the process cannot list is refused too.
 */
async function refuseLinksOut(root: ResolvedRoot, folders: readonly string[], refuse: (message: string) => Error): Promise<void> {
  const open = [...folders];
  const examined: string[] = [];
  for (const folder of open) {
    try {
      const real = await realpath(folder).catch((error: unknown) => {
        if (isMissing(error)) return undefined;
        throw error;
      });
      if (real === undefined || examined.some((done) => isInside(done, real))) continue;
      examined.push(real);
      for await (const link of linksIn(folder)) {
        if (!(await isInRoot(root, link))) throw refuse(`a link in the repository leads out of the root: ${link}`);
        // A link to a file has no entries
        open.push(link);
      }
    } catch (error) {
      if (error instanceof InvocationError) throw error;
      throw refuse(`the files of the repository cannot be examined: ${(error as Error).message}`);
    }
  }
}

/** The subcommands that recurse into submodules without `--no-recurse-submodules`. */
const RECURSING = new Set(["fetch", "pull"]);

/**
 * This function gives the arguments, the working folder and the environment of one git command
 * under a root. It examines the repository of the working folder before the first command there.
 */
export async function confinedGitCommand(
  current: GitRoot,
  args: readonly string[],
  cwd: string | undefined,
  env: Record<string, string | undefined> | undefined,
): Promise<{ args: string[]; cwd: string; env: Record<string, string | undefined> }> {
  const folder = await inRoot(current.root, cwd ?? current.root.folder, current.procedure);
  const files = await gitRootSetup();
  const rootEnv = rootEnvironment(current.root, files);
  let examined = current.examined.get(folder);
  if (examined === undefined) {
    examined = examineRepository(current, folder, rootEnv, files.hooks);
    current.examined.set(folder, examined);
  }
  const gitDir = await examined;
  if (gitDir === undefined) {
    // The command can make a repository here, so the next command examines the folder again
    current.examined.delete(folder);
    // A diff that names nothing gets the error of git, as each other command
    if (args[0] === "diff" && args.slice(1).some((arg) => arg === "-" || !arg.startsWith("-"))) {
      throw outsideRoot(current.procedure, `under the root ${current.root.folder}, ${folder} is in no git repository, and git diff then reads each ref as a path`);
    }
  } else {
    if (continuesRebase(args)) {
      const program = await programOfOpenRebase(gitDir);
      if (program !== undefined) throw outsideRoot(current.procedure, `under the root ${current.root.folder}, ${program}`);
    }
    rootEnv["GIT_CONFIG_GLOBAL"] = await globalConfigOf(files, folder, gitDir, rootEnv);
  }

  const command = [...args];
  // The checkout shows the changes of the working tree, also of a submodule that it brings: quiet, it does not
  if (command[0] === "checkout") command.splice(1, 0, "--quiet");
  if (RECURSING.has(command[0] ?? "")) command.splice(1, 0, "--no-recurse-submodules");
  return { args: [...safeConfig(files.hooks), ...command], cwd: folder, env: { ...rootEnv, ...env } };
}
