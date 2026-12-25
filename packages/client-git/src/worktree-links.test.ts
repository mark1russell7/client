import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { SpanStatusCode } from "@opentelemetry/api";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { gitWorktreeUnlink } from "./procedures/git/worktree/unlink.js";
import { gitDirsOf } from "./procedures/git/files.js";
import { gitDirOf, outsideLinks, removeLink, unlinkOutside, unlinkRefusal } from "./worktree-links.js";

const capture = captureTelemetry();
const container = (main: string): string => `${main}-wt`;
const link = (target: string, path: string): void => symlinkSync(target, path, "junction");

let base: string;
let main: string;
let tree: string;

let unregister: () => void = () => undefined;
beforeAll(() => {
  unregister = capture.register();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
});

beforeEach(async () => {
  await capture.reset();
  base = realpathSync(mkdtempSync(join(tmpdir(), "worktree-links-")));
  main = join(base, "app");
  tree = join(base, "app-wt", "one");
  mkdirSync(join(main, "node_modules", "left"), { recursive: true });
  writeFileSync(join(main, "node_modules", "left", "index.js"), "shared");
  const git = (...args: string[]): void => void execFileSync("git", ["-C", main, "-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { stdio: "ignore" });
  git("init", "-q", "-b", "main");
  git("commit", "-q", "--allow-empty", "-m", "one");
  git("worktree", "add", "-q", "-b", "one", tree);
});

afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("the links of a worktree", () => {
  it("removes each link that goes out of the tree, and a delete of the tree then keeps the shared files", async () => {
    link(join(main, "node_modules"), join(tree, "node_modules"));
    mkdirSync(join(tree, "packages", "a", "node_modules", "@scope"), { recursive: true });
    link(join(main, "node_modules", "left"), join(tree, "packages", "a", "node_modules", "@scope", "left"));
    const result = unlinkOutside(tree, { container });
    expect(result).toEqual({
      ok: true,
      removed: [
        { path: join(tree, "node_modules"), target: join(main, "node_modules") },
        { path: join(tree, "packages", "a", "node_modules", "@scope", "left"), target: join(main, "node_modules", "left") },
      ],
    });
    expect(existsSync(join(tree, "node_modules"))).toBe(false);
    rmSync(tree, { recursive: true });
    expect(readFileSync(join(main, "node_modules", "left", "index.js"), "utf8")).toBe("shared");
    expect((await capture.spans()).map(({ name, attributes }) => ({ name, attributes }))).toEqual([{ name: "git worktree unlink", attributes: { "git.unlink.outcome": "removed", "git.unlink.links": 2 } }]);
  });

  it("keeps a link in the tree, a link out of a node_modules folder and a true folder", () => {
    mkdirSync(join(tree, "node_modules", ".store", "left"), { recursive: true });
    link(join(tree, "node_modules", ".store", "left"), join(tree, "node_modules", "left"));
    link(join(main, "node_modules"), join(tree, "docs"));
    expect(outsideLinks(tree)).toEqual([]);
    expect(unlinkOutside(tree)).toEqual({ ok: true, removed: [] });
    expect(removeLink(join(tree, "node_modules", ".store"))).toBe(false);
    expect(removeLink(join(tree, "absent"))).toBe(false);
    expect(existsSync(join(tree, "docs", "left"))).toBe(true);
  });

  it("finds a link whose target is absent, and a link in the tree that leads out through a second link", () => {
    mkdirSync(join(tree, "node_modules"));
    link(join(base, "gone"), join(tree, "node_modules", "gone"));
    link(join(main, "node_modules"), join(tree, "through"));
    link(join(tree, "through", "left"), join(tree, "node_modules", "left"));
    expect(outsideLinks(tree).map(({ path }) => path)).toEqual([join(tree, "node_modules", "gone"), join(tree, "node_modules", "left")]);
  });

  it("is the work of git.worktree.unlink, with a path from the working folder and the refusal as an answer", () => {
    link(join(main, "node_modules"), join(tree, "node_modules"));
    const removed = [{ path: join(tree, "node_modules"), target: join(main, "node_modules") }];
    expect(gitWorktreeUnlink({ cwd: main, path: "../app-wt/one", dryRun: true })).toEqual({ path: tree, removed });
    expect(gitWorktreeUnlink({ cwd: main, path: "../app-wt/one" })).toEqual({ path: tree, removed });
    expect(gitWorktreeUnlink({ path: tree })).toEqual({ path: tree, removed: [] });
    expect(gitWorktreeUnlink({ path: main })).toEqual({ path: main, removed: [], refusal: `${main} is not a linked worktree` });
    expect(readFileSync(join(main, "node_modules", "left", "index.js"), "utf8")).toBe("shared");
  });

  it("removes nothing in a dry run", () => {
    link(join(main, "node_modules"), join(tree, "node_modules"));
    expect(unlinkOutside(tree, { dryRun: true })).toMatchObject({ ok: true, removed: [{ path: join(tree, "node_modules") }] });
    expect(existsSync(join(tree, "node_modules", "left"))).toBe(true);
  });

  it("refuses a main checkout, a submodule, an absent folder, a link and a tree out of its place", async () => {
    link(join(base, "app-wt"), join(main, "node_modules", "out"));
    expect(unlinkOutside(main)).toEqual({ ok: false, refusal: `${main} is not a linked worktree` });
    expect(existsSync(join(main, "node_modules", "out"))).toBe(true);
    const module = join(base, "module");
    mkdirSync(module);
    writeFileSync(join(module, ".git"), `gitdir: ${join(main, ".git", "modules", "module")}\n`);
    expect(unlinkRefusal(module)).toMatch(/is not a linked worktree/);
    expect(unlinkRefusal(join(base, "absent"))).toMatch(/does not exist/);
    link(tree, join(base, "alias"));
    expect(unlinkRefusal(join(base, "alias"))).toMatch(/is itself a link/);
    expect(unlinkRefusal(tree, { container })).toBeUndefined();
    expect(unlinkRefusal(tree, { container: (at) => `${at}-other` })).toMatch(/is not in .*app-other/);
    expect(unlinkRefusal(tree, { container: () => tree })).toMatch(/is not in/);
    expect((await capture.spans())[0]?.attributes).toEqual({ "git.unlink.outcome": "refused" });
  });

  it("marks the span of a read that fails", async () => {
    if (process.platform === "win32" || process.getuid?.() === 0) return;
    const closed = join(tree, "closed");
    mkdirSync(closed);
    chmodSync(closed, 0);
    expect(() => unlinkOutside(tree)).toThrow(/EACCES/);
    chmodSync(closed, 0o700);
    expect((await capture.spans())[0]).toMatchObject({ attributes: { "git.unlink.outcome": "failed", "error.type": "EACCES" }, status: { code: SpanStatusCode.ERROR } });
  });
});

describe("the git folder of a checkout", () => {
  it("gives the same folder as the async read, and nothing for a folder with no .git", async () => {
    for (const root of [main, tree]) expect(gitDirOf(root)).toBe((await gitDirsOf(root)).gitDir);
    expect(gitDirOf(base)).toBeUndefined();
    writeFileSync(join(base, ".git"), "no line");
    expect(gitDirOf(base)).toBeUndefined();
  });
});
