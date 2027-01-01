/**
 * Tests of lib.scan, lib.audit and lib.new against a temporary workspace.
 *
 * The procedures reach the file system, git and the shell only through `ctx.client.call()`.
 * A fake client serves `fs.*` from a temporary folder, and `git.*` and `shell.run` from fixed values.
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProcedureContext } from "@procedures/client";
import { libScan } from "./scan.js";
import { libAudit } from "./audit.js";
import { libNew } from "./new.js";

type Handler = (input: Record<string, unknown>) => unknown;

function fakeContext(calls: string[] = [], extra: Record<string, Handler> = {}): ProcedureContext {
  const handlers: Record<string, Handler> = {
    "fs.readdir": ({ path }) => ({
      path,
      entries: readdirSync(path as string, { withFileTypes: true }).map((entry) => ({
        name: entry.name,
        path: join(path as string, entry.name),
        type: entry.isDirectory() ? "directory" : "file",
      })),
    }),
    "fs.read.json": ({ path, allowMissing }) =>
      allowMissing === true && !existsSync(path as string) ? { path, data: null, stats: null } : { path, data: JSON.parse(readFileSync(path as string, "utf8")), stats: {} },
    "fs.read": ({ path, allowMissing }) => ({ path, content: allowMissing === true && !existsSync(path as string) ? null : readFileSync(path as string, "utf8") }),
    "fs.exists": ({ path }) => ({ path, exists: existsSync(path as string) }),
    // The one pattern of these procedures: packages/*/package.json
    "fs.glob": ({ pattern, cwd }) => ({
      pattern,
      matches: readdirSync(join(cwd as string, "packages")).map((name) => join(cwd as string, "packages", name, "package.json")).filter((path) => existsSync(path)),
    }),
    "git.status": () => ({ branch: "main" }),
    "git.remote": () => ({ name: "origin", url: "git@github.com:mark1russell7/client.git" }),
    ...extra,
  };
  return {
    client: {
      call: async (path: string[], input: Record<string, unknown>) => {
        const key = path.join(".");
        calls.push(key);
        const handler = handlers[key];
        if (!handler) {
          throw new Error(`Unexpected procedure call: ${key}`);
        }
        return handler(input);
      },
    },
  } as unknown as ProcedureContext;
}

function writeJson(file: string, data: unknown): void {
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
}

/** Make a package folder with the files of the package template */
function makePackage(root: string, folder: string, pkg: Record<string, unknown>): string {
  const dir = join(root, "packages", folder);
  mkdirSync(join(dir, "src"), { recursive: true });
  writeJson(join(dir, "package.json"), pkg);
  writeJson(join(dir, "tsconfig.json"), {});
  writeJson(join(dir, "dependencies.json"), { dependencies: ["ts", "node"] });
  writeFileSync(join(dir, ".gitignore"), "node_modules/\n");
  return dir;
}

describe("workspace lib procedures", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "client-lib-scan-"));
    writeFileSync(join(root, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n");
    mkdirSync(join(root, "packages"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  describe("lib.scan", () => {
    it("lists the workspace packages with their ecosystem dependencies", async () => {
      makePackage(root, "b", {
        name: "@mark1russell7/b",
        dependencies: { "@mark1russell7/a": "workspace:*", zod: "^3.24.0" },
        devDependencies: { "@mark1russell7/cue": "github:mark1russell7/cue#main" },
      });
      makePackage(root, "a", { name: "@mark1russell7/a" });
      writeFileSync(join(root, "packages", "notes.txt"), "not a package");

      const calls: string[] = [];
      const result = await libScan({ rootPath: root }, fakeContext(calls));

      expect(Object.keys(result.packages)).toEqual(["@mark1russell7/a", "@mark1russell7/b"]);
      expect(result.packages["@mark1russell7/b"]).toEqual({
        name: "@mark1russell7/b",
        repoPath: join(root, "packages", "b"),
        currentBranch: "main",
        gitRemote: "git@github.com:mark1russell7/client.git",
        mark1russell7Deps: ["@mark1russell7/a", "@mark1russell7/cue"],
      });
      expect(result.warnings).toEqual([]);
      // One repository: the branch is read once, not once per package
      expect(calls.filter((c) => c === "git.status")).toHaveLength(1);
    });

    it("warns about folders without a usable package.json", async () => {
      mkdirSync(join(root, "packages", "empty"));
      makePackage(root, "nameless", {});

      const result = await libScan({ rootPath: root }, fakeContext());

      expect(result.packages).toEqual({});
      expect(result.warnings.map((w) => w.issue)).toEqual([
        "Failed to read package.json",
        "package.json has no name",
      ]);
    });

    it.each(["null", "[]", "5"])("gives an error for a package.json that exists and holds %s", async (text) => {
      mkdirSync(join(root, "packages", "odd"));
      writeFileSync(join(root, "packages", "odd", "package.json"), text);

      const result = await libScan({ rootPath: root }, fakeContext());

      expect(result.warnings).toEqual([{ path: join(root, "packages", "odd"), issue: "Failed to read package.json", error: "package.json does not hold a JSON object" }]);
    });

    it("warns when the root is not a workspace", async () => {
      const folder = mkdtempSync(join(tmpdir(), "client-lib-plain-"));
      try {
        const result = await libScan({ rootPath: folder }, fakeContext());

        expect(result.packages).toEqual({});
        expect(result.warnings).toEqual([{ path: folder, issue: expect.stringContaining("Not a workspace root") }]);
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    });

    it("warns when the workspace has no packages folder", async () => {
      rmSync(join(root, "packages"), { recursive: true });

      const result = await libScan({ rootPath: root }, fakeContext());

      expect(result.packages).toEqual({});
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]?.issue).toContain("Failed to list workspace packages");
    });
  });

  describe("lib.audit", () => {
    it("passes a package that matches the template", async () => {
      makePackage(root, "a", { name: "@mark1russell7/a" });

      const result = await libAudit({ rootPath: root, fix: false }, fakeContext());

      expect(result.success).toBe(true);
      expect(result.summary).toEqual({ total: 1, valid: 1, invalid: 0 });
    });

    it("reports missing files and workspace problems", async () => {
      makePackage(root, "a", { name: "@mark1russell7/a" });
      const b = makePackage(root, "b", {
        name: "@mark1russell7/b",
        dependencies: { "@mark1russell7/a": "github:mark1russell7/a#main" },
        pnpm: { onlyBuiltDependencies: [] },
      });
      writeFileSync(join(b, "pnpm-lock.yaml"), "");
      rmSync(join(b, "dependencies.json"));

      const result = await libAudit({ rootPath: root, fix: false }, fakeContext());
      const audit = result.results.find((r) => r.name === "@mark1russell7/b");

      expect(result.success).toBe(false);
      expect(audit?.missingFiles).toEqual(["dependencies.json"]);
      expect(audit?.pnpmIssues.map((i) => i.type).sort()).toEqual([
        "ignored-pnpm-field",
        "not-workspace-link",
        "package-lockfile",
      ]);
    });

    it.each([
      ["a public package", {}, "workspace:^"],
      ["a private package", { private: true }, "workspace:*"],
    ])("tells the link of each kind of dependency for %s", async (_, fields, link) => {
      for (const name of ["a", "b", "c"]) makePackage(root, name, { name: `@mark1russell7/${name}` });
      makePackage(root, "d", {
        name: "@mark1russell7/d",
        ...fields,
        dependencies: { "@mark1russell7/a": "1.0.0" },
        devDependencies: { "@mark1russell7/b": "1.0.0" },
        peerDependencies: { "@mark1russell7/c": "1.0.0" },
      });

      const result = await libAudit({ rootPath: root, fix: false }, fakeContext());

      expect(result.results.find((r) => r.name === "@mark1russell7/d")?.pnpmIssues.map(({ package: name, message }) => [name, message.split(" - ")[1]])).toEqual([
        ["@mark1russell7/a", `use "${link}"`],
        ["@mark1russell7/b", 'use "workspace:*"'],
        ["@mark1russell7/c", 'use "workspace:^"'],
      ]);
    });

    it("gives the error of a package that the system does not let it examine, and the audit of the others", async () => {
      const calls: string[] = [];
      const closed = makePackage(root, "a", { name: "@mark1russell7/a" });
      makePackage(root, "b", { name: "@mark1russell7/b" });
      const exists: Handler = ({ path }) => {
        if ((path as string).startsWith(closed)) throw Object.assign(new Error("EACCES: no access"), { code: "EACCES" });
        return { path, exists: existsSync(path as string) };
      };
      const result = await libAudit({ rootPath: root, fix: true }, fakeContext(calls, { "fs.exists": exists }));

      expect(result.success).toBe(false);
      expect(result.summary).toEqual({ total: 2, valid: 1, invalid: 1 });
      expect(result.results.find(({ name }) => name === "@mark1russell7/a")).toMatchObject({ valid: false, error: "EACCES: no access", missingFiles: [], missingDirs: [] });
      expect(result.results.find(({ name }) => name === "@mark1russell7/b")).not.toHaveProperty("error");
      expect(calls.filter((call) => call === "fs.write" || call === "fs.mkdir")).toEqual([]);
    });

    it("gives the error of a package.json that it cannot read, and no result for a folder with no package.json", async () => {
      makePackage(root, "b", { name: "@mark1russell7/b" });
      const broken = makePackage(root, "broken", {});
      writeFileSync(join(broken, "package.json"), "{");
      mkdirSync(join(root, "packages", "empty"));
      const result = await libAudit({ rootPath: root, fix: false }, fakeContext());

      expect(result.success).toBe(false);
      expect(result.results.map(({ name, valid }) => [name, valid])).toEqual([["@mark1russell7/b", true], ["broken", false]]);
      expect(result.results[1]?.error).toMatch(/JSON/);
    });

    it("skips packages/cli, the repository tool of the template", async () => {
      mkdirSync(join(root, "packages", "cli", "src"), { recursive: true });
      writeJson(join(root, "packages", "cli", "package.json"), { name: "@procedures/repo-cli" });

      const result = await libAudit({ rootPath: root, fix: false }, fakeContext());

      expect(result.results).toEqual([]);
    });
  });

  describe("lib.new", () => {
    it("plans packages/<name> in a dry run and creates nothing", async () => {
      const result = await libNew({ name: "demo", preset: "lib", rootPath: root, dryRun: true }, fakeContext());

      expect(result.success).toBe(true);
      expect(result.packageName).toBe("@procedures/demo");
      expect(result.packagePath).toBe(join(root, "packages", "demo"));
      expect(result.created).toContain(join(root, "packages", "demo", "src", "register.ts"));
      expect(existsSync(join(root, "packages", "demo"))).toBe(false);
    });

    /** This context writes the files to the disk, and a fake `shell.run` stands for `cue-config`. */
    function writingContext(runs: Array<{ command: string; args: string[]; cwd: string }>, fail = false): ProcedureContext {
      return fakeContext([], {
        "fs.mkdir": ({ path }) => ({ path, created: mkdirSync(path as string, { recursive: true }) !== undefined }),
        "fs.write": ({ path, content, mode }) => {
          writeFileSync(path as string, content as string, { flag: mode === "create" ? "wx" : "w" });
          return { path, bytesWritten: (content as string).length };
        },
        "shell.run": (input) => {
          const run = input as { command: string; args: string[]; cwd: string };
          runs.push(run);
          if (fail) return { success: false, exitCode: 2, stdout: "", stderr: "bad preset" };
          if (run.args[1] === "generate") writeJson(join(run.cwd, "package.json"), { name: "unnamed", dependencies: { tslib: "^2.8.1" } });
          return { success: true, exitCode: 0, stdout: "", stderr: "" };
        },
      });
    }

    it("writes the source files, runs cue-config and sets the package fields", async () => {
      const runs: Array<{ command: string; args: string[]; cwd: string }> = [];
      const result = await libNew({ name: "my-demo", preset: "lib", rootPath: root, dryRun: false }, writingContext(runs));

      const dir = join(root, "packages", "my-demo");
      expect(result.errors).toEqual([]);
      expect(result.success).toBe(true);
      expect(readFileSync(join(dir, "src", "module.ts"), "utf8")).toContain('export const myDemoModule: ProcedureModule = defineModule("@procedures/my-demo", []);');
      expect(readFileSync(join(dir, "src", "register.ts"), "utf8")).toContain("registerMyDemoProcedures();");
      const cueCli = join(root, "node_modules", "@mark1russell7", "cue", "dist", "cli.js");
      expect(runs).toEqual([
        { command: process.execPath, args: [cueCli, "init", "--preset", "lib", "--force"], cwd: dir },
        { command: process.execPath, args: [cueCli, "generate"], cwd: dir },
      ]);
      const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as Record<string, unknown>;
      expect(pkg["name"]).toBe("@procedures/my-demo");
      expect(pkg["client"]).toEqual({ procedures: "./dist/register.js" });
      expect(pkg["dependencies"]).toEqual({ tslib: "^2.8.1", "@procedures/client": "workspace:^", zod: "^4.6.5" });
    });

    it("gives an error for a folder of the workspace that it cannot read", async () => {
      const context = writingContext([]);
      const client = context.client as unknown as { call: (path: string[], input: Record<string, unknown>) => Promise<object> };
      const call = client.call.bind(client);
      client.call = async (path, input) => ({ ...(await call(path, input)), ...(path.join(".") === "fs.glob" ? { skipped: ["packages/closed"] } : {}) });
      const result = await libNew({ name: "demo", preset: "lib", rootPath: root, dryRun: false }, context);

      expect(result.success).toBe(false);
      expect(result.errors).toEqual(["The system did not let the search read the folder packages/closed"]);
    });

    it("gives the error of a cue-config run that fails", async () => {
      const runs: Array<{ command: string; args: string[]; cwd: string }> = [];
      const result = await libNew({ name: "demo", preset: "lib", rootPath: root, dryRun: false }, writingContext(runs, true));

      expect(result.success).toBe(false);
      expect(result.errors).toEqual(["cue-config init --preset lib --force failed (exit 2): bad preset"]);
      expect(runs).toHaveLength(1);
    });

    it("refuses a root that is not a workspace", async () => {
      const folder = mkdtempSync(join(tmpdir(), "client-lib-plain-"));
      try {
        const result = await libNew({ name: "demo", preset: "lib", rootPath: folder, dryRun: true }, fakeContext());

        expect(result.success).toBe(false);
        expect(result.errors[0]).toContain("Not a workspace root");
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    });

    it("refuses a package folder that exists", async () => {
      makePackage(root, "demo", { name: "@procedures/demo" });

      const result = await libNew({ name: "demo", preset: "lib", rootPath: root, dryRun: false }, fakeContext());

      expect(result.success).toBe(false);
      expect(result.errors[0]).toContain("already exists");
    });
  });
});
