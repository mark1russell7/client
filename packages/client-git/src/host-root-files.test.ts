/**
 * The files of a repository under the root of a host: no link, no alternate and no ref takes git out
 * of the root, and no configuration key and no todo file starts a program. Each test makes the
 * attack with the real `git` in a temporary folder, without the network.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createRegistry, invokePath, outputValue, type Capability, type ProcedureRegistry } from "@procedures/client";
import { confineToRoot } from "@procedures/fs/module";
import { gitModule } from "./module.js";
import { isRefusedConfigKey, noProgramConfig, removeGitRootSetup, startsProgram } from "./procedures/git/root.js";
import { alternateFolders, continuesRebase, linksIn, programOfOpenRebase } from "./procedures/git/repository-files.js";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const posix = process.platform !== "win32";
/** The version of the installed git as a number: 2.047 for 2.47. The hook of the gc is in git from 2.42. */
const gitVersion = Number(execFileSync("git", ["--version"], { encoding: "utf8" }).replace(/^\D*(\d+)\.(\d+)[^]*$/, (_text, major: string, minor: string) => `${major}.${minor.padStart(3, "0")}`));
const plain = createRegistry(gitModule);
/** A capability of a host that does not permit `process`. */
const noProcess: Capability = { effects: { reads: ["fs", "network"], writes: ["fs"] } };
const ENV = ["GIT_CONFIG_GLOBAL", "GIT_CONFIG_NOSYSTEM", "GIT_CEILING_DIRECTORIES"] as const;
const saved = new Map<string, string | undefined>();
let hostConfig: string;
let base: string;
let root: string;
let repo: string;
let outside: string;
let rooted: ProcedureRegistry;

/** This function runs git for the setup of a test, without a root. */
function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

/** This function makes a repository with one commit of `a.txt`. */
function initRepo(path: string, content: string): string {
  mkdirSync(path, { recursive: true });
  git(path, "init", "-q", "--initial-branch=main");
  for (const [key, value] of [["user.name", "Test"], ["user.email", "test@example.com"], ["core.autocrlf", "false"]]) git(path, "config", key!, value!);
  writeFileSync(join(path, "a.txt"), content);
  git(path, "add", "a.txt");
  git(path, "commit", "-q", "-m", "first");
  return git(path, "rev-parse", "HEAD:a.txt").trim();
}

async function call<T>(key: string, input: unknown, at: ProcedureRegistry = rooted, capability?: Capability): Promise<T> {
  return outputValue(await invokePath<T>(key.split("."), input, { registry: at, ...(capability === undefined ? {} : { capability }) }));
}

/** The message of a refusal: `FORBIDDEN` with its reason. */
async function refused(key: string, input: unknown, reason = "outside-root", at?: ProcedureRegistry, capability?: Capability): Promise<string> {
  const error = await call(key, input, at, capability).then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toMatchObject({ code: "FORBIDDEN", reason });
  return (error as Error).message;
}

/** This function makes a program that writes a marker file, and it gives the two paths. */
function program(name: string): { script: string; marker: string } {
  const marker = join(base, `${name}-ran`);
  const script = join(base, `${name}.sh`);
  writeFileSync(script, `#!/bin/sh\necho ran >> "${marker.replaceAll("\\", "/")}"\n`);
  chmodSync(script, 0o755);
  return { script: script.replaceAll("\\", "/"), marker };
}

/** This function makes two branches that change `a.txt`, and starts a rebase of `side` that stops on the conflict. */
function openRebase(): void {
  git(repo, "checkout", "-q", "-b", "side");
  writeFileSync(join(repo, "a.txt"), "side\n");
  git(repo, "commit", "-q", "-am", "side");
  git(repo, "checkout", "-q", "main");
  writeFileSync(join(repo, "a.txt"), "main\n");
  git(repo, "commit", "-q", "-am", "main");
  git(repo, "checkout", "-q", "side");
  expect(() => git(repo, "rebase", "main")).toThrow();
  writeFileSync(join(repo, "a.txt"), "both\n");
  git(repo, "add", "a.txt");
}

beforeAll(() => {
  for (const name of ENV) saved.set(name, process.env[name]);
  hostConfig = join(mkdtempSync(join(tmpdir(), "git-root-files-config-")), "gitconfig");
  writeFileSync(hostConfig, "");
  process.env["GIT_CONFIG_GLOBAL"] = hostConfig;
  process.env["GIT_CONFIG_NOSYSTEM"] = "1";
  delete process.env["GIT_CEILING_DIRECTORIES"];
});

afterAll(() => {
  removeGitRootSetup();
  rmSync(dirname(hostConfig), { recursive: true, force: true });
  for (const [name, value] of saved) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "git-root-files-"));
  root = join(base, "root");
  repo = join(root, "repo");
  outside = join(base, "outside");
  initRepo(repo, "one\n");
  rooted = createRegistry(gitModule);
  confineToRoot(rooted, root);
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true, maxRetries: 5 });
});

describe("the alternates of a repository under a root", () => {
  let secret: string;
  const alternates = (folder: string) => join(folder, ".git", "objects", "info", "alternates");
  const objectsOf = (folder: string) => join(folder, ".git", "objects").replaceAll("\\", "/");

  beforeEach(() => {
    secret = initRepo(outside, "TOPSECRET\n");
  });

  /** The repository reads the object without a root, and the root refuses it. */
  async function isRefused(): Promise<void> {
    expect(await call("git.objects.read", { cwd: repo, names: [secret] }, plain)).toMatchObject({ objects: [{ content: "TOPSECRET\n" }] });
    expect(await refused("git.objects.read", { cwd: "repo", names: [secret] })).toMatch(/outside the root|out of the root/);
  }

  it("refuse a plain path outside the root, absolute and relative", async () => {
    writeFileSync(alternates(repo), `# a comment\n\n${objectsOf(outside)}\n`);
    await isRefused();
    writeFileSync(alternates(repo), "../../../../outside/.git/objects\n");
    await isRefused();
  });

  it("refuse a path in quotes, which git reads as a C string", async () => {
    writeFileSync(alternates(repo), `"${objectsOf(outside)}"\n`);
    await isRefused();
  });

  it("refuse the alternate of an alternate", async () => {
    initRepo(join(root, "middle"), "middle\n");
    writeFileSync(alternates(join(root, "middle")), `${objectsOf(outside)}\n`);
    writeFileSync(alternates(repo), `${objectsOf(join(root, "middle"))}\n`);
    await isRefused();
  });

  it.runIf(posix)("refuse a link to the outside, also with a carriage return or a `..` after it, or in the alternate", async () => {
    symlinkSync(objectsOf(outside), join(root, "link\r"));
    writeFileSync(alternates(repo), "../../../link\r\n");
    await isRefused();
    // By its text, the path is root/middle/.git/objects. By its links, it is the folder outside
    mkdirSync(join(outside, "deep"));
    symlinkSync(join(outside, "deep"), join(root, "step"));
    mkdirSync(join(root, ".git", "objects"), { recursive: true });
    writeFileSync(alternates(repo), `${root}/step/../.git/objects\n`);
    await refused("git.objects.read", { cwd: "repo", names: [secret] });
    // A link in the object folder of an alternate in the root
    initRepo(join(root, "middle"), "middle\n");
    symlinkSync(join(outside, ".git", "objects", secret.slice(0, 2)), join(root, "middle", ".git", "objects", secret.slice(0, 2)));
    writeFileSync(alternates(repo), `${objectsOf(join(root, "middle"))}\n`);
    await isRefused();
  });

  it("read an alternate in the root, also in a circle and with a folder that does not exist", async () => {
    const middle = initRepo(join(root, "middle"), "middle\n");
    writeFileSync(alternates(join(root, "middle")), `${objectsOf(repo)}\n`);
    writeFileSync(alternates(repo), `${join(root, "gone").replaceAll("\\", "/")}\n${objectsOf(join(root, "middle"))}\n`);
    expect(await call("git.objects.read", { cwd: "repo", names: [middle] })).toMatchObject({ objects: [{ content: "middle\n" }] });
  });

  it("refuse the folder that an older git opens: the path without its `..` is a different folder", async () => {
    initRepo(join(root, "middle"), "middle\n");
    writeFileSync(alternates(join(root, "middle")), `${objectsOf(outside)}\n`);
    // The folder "gone" does not exist, and an older git removes it from the text. Git 2.47 ignores the entry
    writeFileSync(alternates(repo), `${root.replaceAll("\\", "/")}/gone/../middle/.git/objects\n`);
    expect(await refused("git.objects.read", { cwd: "repo", names: [secret] })).toContain("outside the root");
  });

  it("refuse a file that is not UTF-8", async () => {
    writeFileSync(alternates(repo), Buffer.from([0x2f, 0xff, 0x0a]));
    const objects = join(repo, ".git", "objects");
    expect((await alternateFolders(objects, () => Promise.resolve(true))).refused).toContain("not UTF-8");
  });
});

describe.runIf(posix)("a link in the git folder under a root", () => {
  beforeEach(() => {
    initRepo(outside, "TOPSECRET\n");
  });

  it("does not let a commit write a file outside the root", async () => {
    const victim = join(base, "victim.txt");
    for (const name of ["COMMIT_EDITMSG", "logs/HEAD"]) {
      const path = join(repo, ".git", name);
      const before = existsSync(path) ? readFileSync(path) : undefined;
      rmSync(path, { force: true });
      writeFileSync(victim, "kept\n");
      symlinkSync(victim, path);
      writeFileSync(join(repo, "a.txt"), `${name}\n`);
      expect(await refused("git.commit", { cwd: "repo", message: "attack", all: true }), name).toContain(name);
      expect(readFileSync(victim, "utf8")).toBe("kept\n");
      // Without the check, git writes through the link
      await call("git.commit", { cwd: repo, message: "attack", all: true }, plain);
      expect(readFileSync(victim, "utf8"), name).not.toBe("kept\n");
      rmSync(path);
      if (before !== undefined) writeFileSync(path, before);
    }
  });

  it("is refused behind a link to a folder in the root", async () => {
    const victim = join(base, "victim.txt");
    writeFileSync(victim, "kept\n");
    const logs = join(repo, ".git", "logs");
    renameSync(logs, join(root, "hold"));
    symlinkSync(join(root, "hold"), logs);
    // A link to a folder in the root is good, also in a circle
    symlinkSync(root, join(root, "hold", "circle"));
    await call("git.status", { cwd: "repo" });
    rmSync(join(root, "hold", "HEAD"));
    symlinkSync(victim, join(root, "hold", "HEAD"));
    writeFileSync(join(repo, "a.txt"), "two\n");
    expect(await refused("git.commit", { cwd: "repo", message: "attack", all: true })).toContain("HEAD");
    expect(readFileSync(victim, "utf8")).toBe("kept\n");
  });

  it("is refused in an object folder that is a link to a folder in the root", async () => {
    const objects = join(repo, ".git", "objects");
    renameSync(objects, join(root, "store"));
    symlinkSync(join(root, "store"), objects);
    await call("git.status", { cwd: "repo" });
    symlinkSync(join(outside, ".git", "objects"), join(root, "store", "ab"));
    expect(await refused("git.status", { cwd: "repo" })).toContain("out of the root");
  });

  it("does not let a branch of an embedded git folder make a file outside the root", async () => {
    cpSync(join(repo, ".git"), join(root, "evil"), { recursive: true });
    git(join(root, "evil"), "config", "core.bare", "true");
    mkdirSync(join(base, "target"));
    symlinkSync(join(base, "target"), join(root, "evil", "refs", "heads", "x"));
    expect(await refused("git.branch.add", { cwd: "evil", name: "x/evil" })).toContain("out of the root");
    expect(existsSync(join(base, "target", "evil"))).toBe(false);
  });

  it("is refused for the objects, the refs, the configuration and the index", async () => {
    for (const name of ["objects", "refs", "config", "index"]) {
      const path = join(repo, ".git", name);
      renameSync(path, `${path}.kept`);
      symlinkSync(join(outside, ".git", name), path);
      expect(await refused("git.status", { cwd: "repo" }), name).toContain(join(".git", name));
      rmSync(path);
      renameSync(`${path}.kept`, path);
    }
    await call("git.status", { cwd: "repo" });
  });

  it("is refused in the git folder of a linked working tree, and passes when its target is in the root", async () => {
    git(repo, "worktree", "add", "-q", join(root, "tree"), "-b", "tree");
    symlinkSync(join(repo, "a.txt"), join(repo, ".git", "description.link"));
    await call("git.status", { cwd: "tree" });
    symlinkSync(join(base, "victim.txt"), join(repo, ".git", "worktrees", "tree", "COMMIT_EDITMSG"));
    await refused("git.status", { cwd: "tree" });
  });

  it("stops the examination when a folder cannot be listed", async () => {
    await expect(linksIn(join(repo, "gone")).next()).resolves.toEqual({ done: true, value: undefined });
    // A user with all the rights lists each folder
    if (process.getuid?.() === 0) return;
    const closed = join(repo, ".git", "refs", "closed");
    mkdirSync(closed, { mode: 0o311 });
    expect(await refused("git.status", { cwd: "repo" })).toContain("cannot be examined");
    chmodSync(closed, 0o755);
  });
});

describe("a repository with a linked git folder or with submodules", () => {
  it("is refused when only the common folder is outside the root", async () => {
    initRepo(outside, "TOPSECRET\n");
    const linked = join(root, "linked");
    mkdirSync(join(linked, ".git"), { recursive: true });
    writeFileSync(join(linked, ".git", "HEAD"), "ref: refs/heads/main\n");
    writeFileSync(join(linked, ".git", "commondir"), `${join(outside, ".git").replaceAll("\\", "/")}\n`);
    expect(await call("git.log", { cwd: linked }, plain)).toMatchObject({ commits: [{ message: "first" }] });
    expect(await refused("git.log", { cwd: "linked" })).toContain("outside the root");
  });

  it("is refused when .gitmodules is only at HEAD", async () => {
    writeFileSync(join(repo, ".gitmodules"), '[submodule "sub"]\n\tpath = sub\n');
    git(repo, "add", ".gitmodules");
    git(repo, "commit", "-q", "-m", "modules");
    git(repo, "rm", "-q", ".gitmodules");
    expect(existsSync(join(repo, ".gitmodules"))).toBe(false);
    expect(await refused("git.status", { cwd: "repo" })).toContain("submodules");
  });
});

describe.runIf(posix)("a program of the repository", () => {
  const limited = (key: string, input: unknown) => call(key, input, plain, noProcess);

  it("does not run through gc.recentObjectsHook", async () => {
    const { script, marker } = program("gc");
    git(repo, "config", "gc.recentObjectsHook", script);
    expect(await refused("git.status", { cwd: "repo" })).toContain("gc.recentobjectshook");
    expect(await refused("git.status", { cwd: repo }, "effects-exceeded", plain, noProcess)).toContain("gc.recentobjectshook");
    expect(existsSync(marker)).toBe(false);
  });

  it.runIf(gitVersion >= 2.042)("does not run in an automatic gc: the options turn it off", () => {
    const { script, marker } = program("auto");
    git(repo, "config", "gc.recentObjectsHook", script);
    for (const [key, value] of [["gc.autoPackLimit", "1"], ["gc.autoDetach", "false"], ["maintenance.autoDetach", "false"]]) git(repo, "config", key!, value!);
    // Two packs are more than the limit, so the next commit starts the gc
    for (const text of ["two", "three"]) {
      writeFileSync(join(repo, "a.txt"), text);
      git(repo, "-c", "gc.auto=0", "commit", "-q", "-a", "-m", text);
      git(repo, "repack", "-q", "-d");
    }
    // The gc reads the hook for an old object that nothing uses
    writeFileSync(join(repo, "loose"), "an old object");
    const old = git(repo, "hash-object", "-w", "loose").trim();
    rmSync(join(repo, "loose"));
    utimesSync(join(repo, ".git", "objects", old.slice(0, 2), old.slice(2)), 1_600_000_000, 1_600_000_000);
    git(repo, ...noProgramConfig(join(base, "no-hooks"), "never"), "commit", "-q", "--allow-empty", "-m", "many");
    expect(existsSync(marker)).toBe(false);
    // Without the options, the same commit starts the program
    git(repo, "commit", "-q", "--allow-empty", "-m", "more");
    expect(existsSync(marker)).toBe(true);
  });

  it("does not run through rebase.instructionFormat", async () => {
    const { script, marker } = program("format");
    git(repo, "checkout", "-q", "-b", "side");
    git(repo, "commit", "-q", "--allow-empty", "-m", "side");
    git(repo, "checkout", "-q", "main");
    git(repo, "commit", "-q", "--allow-empty", "-m", "main");
    git(repo, "checkout", "-q", "side");
    git(repo, "config", "rebase.instructionFormat", `%s%nexec ${script}`);
    expect(await call("git.rebase", { cwd: "repo", upstream: "main" })).toMatchObject({ completed: true });
    expect(existsSync(marker)).toBe(false);
    git(repo, "commit", "-q", "--amend", "--allow-empty", "-m", "side again");
    git(repo, "checkout", "-q", "main");
    git(repo, "commit", "-q", "--allow-empty", "-m", "main again");
    git(repo, "checkout", "-q", "side");
    // Without the options, the format starts the program
    git(repo, "rebase", "-q", "main");
    expect(existsSync(marker)).toBe(true);
  });

  it("does not run through the todo file of an open rebase", async () => {
    const { script, marker } = program("todo");
    openRebase();
    const todo = join(repo, ".git", "rebase-merge", "git-rebase-todo");
    const before = readFileSync(todo, "utf8");
    for (const line of [`exec ${script}`, `\tx ${script}`]) {
      writeFileSync(todo, `${before}${line}\n`);
      expect(await refused("git.rebase.continue", { cwd: "repo" })).toContain("exec line");
    }
    expect(existsSync(marker)).toBe(false);
    writeFileSync(todo, before);
    // A strategy that git does not have starts git-merge-<name>, or the alias of that name
    writeFileSync(join(repo, ".git", "rebase-merge", "strategy"), "evil\n");
    expect(await refused("git.rebase.continue", { cwd: "repo" })).toContain("strategy");
    rmSync(join(repo, ".git", "rebase-merge", "strategy"));
    // The other commands read the repository, and a rebase with no program continues
    await call("git.status", { cwd: "repo" });
    expect(await call("git.rebase.continue", { cwd: "repo" })).toMatchObject({ completed: true });
  });

  it("does not run through the todo file under a capability without process", async () => {
    const { script, marker } = program("limited");
    openRebase();
    const todo = join(repo, ".git", "rebase-merge", "git-rebase-todo");
    writeFileSync(todo, `exec ${script}\n`);
    await expect(limited("git.rebase.continue", { cwd: repo })).rejects.toMatchObject({ code: "FORBIDDEN", reason: "effects-exceeded" });
    expect(existsSync(marker)).toBe(false);
  });
});

describe("the todo file of an open rebase", () => {
  it("is read as git reads it", async () => {
    const folder = join(base, "rebase-merge");
    expect(await programOfOpenRebase(base)).toBeUndefined();
    mkdirSync(folder);
    for (const [todo, runs] of [
      ["pick 1234567 exec the plan\nlabel x\n", false],
      ["# exec true\nexecute\nxx\n", false],
      ["pick 1234567 one\n  exec true\n", true],
      ["x\ttrue\n", true],
      ["exec\r\n", true],
    ] as const) {
      writeFileSync(join(folder, "git-rebase-todo"), todo);
      expect((await programOfOpenRebase(base)) !== undefined, JSON.stringify(todo)).toBe(runs);
    }
    rmSync(join(folder, "git-rebase-todo"));
    writeFileSync(join(folder, "strategy"), "ort\n");
    expect(await programOfOpenRebase(base)).toBeUndefined();
  });

  it("is read only by a command that continues the rebase", () => {
    expect([["rebase", "--continue"], ["rebase", "--skip"], ["rebase", "main"], ["rebase"], ["rebase", "main", "--abort"]].every(continuesRebase)).toBe(true);
    expect([["rebase", "--abort"], ["rebase", "--quit"], ["status"]].some(continuesRebase)).toBe(false);
  });
});

describe("the refs of a diff under a root", () => {
  it("are never paths, in a folder with no repository", async () => {
    mkdirSync(join(root, "empty"));
    mkdirSync(outside);
    writeFileSync(join(outside, "salary.txt"), "1\n2\n");
    expect(await refused("git.diff", { cwd: root, ref: outside, paths: ["empty"] })).not.toContain("salary");
    await refused("git.nameStatus", { cwd: root, ref: join(outside, "salary.txt"), to: join(root, "repo", "a.txt") });
  });

  it("a question with no ref gives false in a folder with no repository", async () => {
    mkdirSync(join(root, "empty"));
    for (const key of ["git.hasStagedChanges", "git.hasUnstagedChanges", "git.hasChanges"]) expect(await call(key, { cwd: "empty" }), key).toEqual({ value: false });
  });

  it("are never paths, in a repository", async () => {
    mkdirSync(outside);
    writeFileSync(join(outside, "one.txt"), "one\n");
    writeFileSync(join(outside, "two.txt"), "two\n");
    // Before, git compared the two files, and the answer told if they are equal
    await expect(call("git.nameStatus", { cwd: "repo", ref: join(outside, "one.txt"), to: join(outside, "two.txt") })).rejects.toThrow(/bad revision|unknown revision/);
    await expect(call("git.diff", { cwd: "repo", ref: join(outside, "one.txt") })).rejects.toThrow(/bad revision|unknown revision/);
    expect(await call("git.nameStatus", { cwd: "repo", ref: "HEAD" })).toEqual({ entries: [] });
  });
});

describe("the identity under a root", () => {
  it("can be in a file that the global configuration includes", async () => {
    writeFileSync(join(dirname(hostConfig), "identity"), "[user]\n\tname = Included User\n\temail = included@example.com\n");
    writeFileSync(hostConfig, "[include]\n\tpath = identity\n");
    removeGitRootSetup();
    for (const key of ["user.name", "user.email"]) git(repo, "config", "--unset", key);
    writeFileSync(join(repo, "a.txt"), "two\n");
    await call("git.commit", { cwd: "repo", message: "second", all: true });
    expect(git(repo, "log", "-1", "--format=%an <%ae>").trim()).toBe("Included User <included@example.com>");
    writeFileSync(hostConfig, "");
    removeGitRootSetup();
  });

  it("can depend on the folder of the repository", async () => {
    const other = join(root, "work", "app");
    initRepo(other, "one\n");
    writeFileSync(join(dirname(hostConfig), "work"), "[user]\n\temail = work@example.com\n");
    const folder = `${join(root, "work").replaceAll("\\", "/")}/`;
    writeFileSync(hostConfig, `[user]\n\tname = Host User\n\temail = home@example.com\n[includeIf "gitdir:${folder}"]\n\tpath = work\n`);
    removeGitRootSetup();
    for (const [cwd, email] of [["repo", "home@example.com"], ["work/app", "work@example.com"], ["repo", "home@example.com"]] as const) {
      const at = join(root, cwd);
      for (const key of ["user.name", "user.email"]) if (git(at, "config", "--local", "--list").includes(key)) git(at, "config", "--unset", key);
      writeFileSync(join(at, "a.txt"), `${readFileSync(join(at, "a.txt"), "utf8")}more\n`);
      await call("git.commit", { cwd, message: "second", all: true });
      expect(git(at, "log", "-1", "--format=%an <%ae>").trim()).toBe(`Host User <${email}>`);
    }
    writeFileSync(hostConfig, "");
    removeGitRootSetup();
  });
});

/** The sections that no git command of the procedures reads, or that hold only flags, colors and levels. */
const SAFE_SECTIONS: ReadonlySet<string> = new Set([
  ...["advice", "color", "column", "fsck", "receive", "uploadpackfilter", "status", "stash", "sparse", "extensions", "feature"],
  // The commands of these sections are not procedures: git gui, send-email, imap-send, cvsserver, instaweb and help
  ...["gui", "guitool", "sendemail", "imap", "gitcvs", "instaweb", "help", "man", "web", "browser", "completion"],
  // No procedure starts format-patch. Its key that names a file to read is refused.
  "format",
]);

/**
 * The other keys of git whose name tells of a program or a file, and that a repository can have
 * under a root. Git starts no program of the repository for them, and it reads and writes no file
 * outside the repository for them.
 */
const KNOWN_SAFE: ReadonlySet<string> = new Set([
  // An option of each command overrides these
  ...["core.hooksPath", "core.fsmonitorHookVersion", "rebase.instructionFormat"],
  // An alias does not replace a command of git, and the procedures start only commands of git
  "alias.*",
  // Numbers, flags and formats
  ...["clean.requireForce", "commit.cleanup", "commitGraph.changedPathsVersion", "commitGraph.readChangedPaths", "core.bigFileThreshold", "core.fileMode"],
  ...["core.filesRefLockTimeout", "core.fsyncObjectFiles", "core.hideDotFiles", "core.quotePath", "core.repositoryFormatVersion", "credential.interactive"],
  ...["credential.useHttpPath", "gpg.format", "interactive.singleKey", "notes.rewrite.<command>", "push.useForceIfIncludes", "rebase.abbreviateCommands", "trace2.maxFiles"],
  ...["diff.<driver>.binary", "diff.<driver>.cachetextconv", "diff.<driver>.trustExitCode", "diff.<driver>.wordRegex", "diff.<driver>.xfuncname"],
  ...["merge.<driver>.name", "merge.<driver>.recursive"],
  // The flags of difftool and mergetool: the keys of their programs are refused
  ...["difftool.guiDefault", "difftool.prompt", "difftool.trustExitCode", "mergetool.<tool>.hideResolved", "mergetool.<tool>.trustExitCode", "mergetool.guiDefault"],
  ...["mergetool.hideResolved", "mergetool.keepBackup", "mergetool.keepTemporaries", "mergetool.meld.hasOutput", "mergetool.meld.useAutoMerge", "mergetool.prompt", "mergetool.writeToTemp"],
  // The address of a proxy on the network, not a program and not a file
  ...["http.proxy", "http.proxyAuthMethod", "http.proxySSLCertPasswordProtected", "remote.<name>.proxy", "remote.<name>.proxyAuthMethod"],
  // What the server of a fetch permits
  ...["uploadpack.allowAnySHA1InWant", "uploadpack.allowFilter", "uploadpack.allowReachableSHA1InWant", "uploadpack.allowRefInWant", "uploadpack.allowTipSHA1InWant"],
  ...["uploadpack.hideRefs", "uploadpack.keepAlive"],
]);

describe("the keys that git documents", () => {
  // The lists are complete for git 2.47. A newer git can have a new key, and the test then tells nothing about this code
  it.runIf(gitVersion <= 2.047)("are refused, or they are in the list of the safe keys", () => {
    const words = /command|cmd|program|hook|helper|driver|editor|pager|askpass|proxy|vcs|uploadpack|receivepack|tool\.|process|clean|smudge|textconv|external|path|file|template|format|filterto|include|alias|interactive|browser/i;
    const keys = git(base, "help", "--config").split("\n").filter((key) => /^[\w.<>*-]+$/.test(key) && key.includes(".") && words.test(key));
    expect(keys.length).toBeGreaterThan(50);
    const unknown = keys.filter((key) => {
      const real = key.replaceAll(/<[^>]*>|\*/g, "x").toLowerCase();
      return !SAFE_SECTIONS.has(key.slice(0, key.indexOf("."))) && !KNOWN_SAFE.has(key) && !isRefusedConfigKey(real, "ext::x");
    });
    expect(unknown).toEqual([]);
  });

  it("have the keys of a program in the rule of a capability too", () => {
    for (const key of ["gc.recentobjectshook", "interactive.difffilter", "tar.zip.command", "merge.verifysignatures"]) expect(startsProgram(key, "value"), key).toBe(true);
    expect(startsProgram("gc.repackfilterto", "/outside")).toBe(false);
    expect(isRefusedConfigKey("gc.repackfilterto", "/outside")).toBe(true);
  });
});
