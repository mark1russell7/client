/**
 * Each procedure of the module through a registry with the fake shell of `@procedures/shell/testing`,
 * the lookup of pnpm on each platform, and `pnpm.store.path` with the same fake shell. The module of
 * a host with a lease runs install, add, remove and update under the lease, as an argument list.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";
import { usePnpmEnv } from "../test/pnpm-env.js";
import type { PnpmStorePathOutput } from "./types.js";

const { createPnpmModule, pnpmModule, registerPnpmProcedures } = await import("./module.js");
const { resolvePnpm, runPnpm } = await import("./procedures/pnpm/shared.js");
const { pnpmInstall } = await import("./procedures/pnpm/install.js");
const { PnpmInstallInputSchema } = await import("./types.js");

const env = usePnpmEnv();

describe("the procedures of the module", () => {
  let shell: FakeShell;
  let script: string;

  beforeEach(() => {
    script = env.script();
    shell = fakeShell({ stdout: "[]" });
  });

  async function call(path: ProcedurePath, input: unknown): Promise<string[]> {
    const registry = createRegistry(shell.module, pnpmModule);
    await outputValue(await invokePath(path, input, { registry }));
    const index = shell.calls.length - 1;
    expect(shell.calls[index]?.args[0]).toBe(script);
    return shell.args(index).slice(1);
  }

  it("give the argument list of each command", async () => {
    expect(await call(["pnpm", "install"], { packages: ["zod"], dev: true })).toEqual(["install", "zod", "--save-dev"]);
    expect(await call(["pnpm", "add"], { packages: ["zod"], global: true })).toEqual(["add", "zod", "--global"]);
    expect(await call(["pnpm", "remove"], { packages: ["zod"], global: true })).toEqual(["remove", "zod", "--global"]);
    expect(await call(["pnpm", "link"], { path: "../lib", global: true })).toEqual(["link", "../lib", "--global"]);
    expect(await call(["pnpm", "link"], {})).toEqual(["link"]);
    expect(await call(["pnpm", "run"], { script: "build" })).toContain("build");
    expect(await call(["pnpm", "exec"], { command: "tsc" })).toEqual(["exec", "--", "tsc"]);
    expect(await call(["pnpm", "list"], {})).toContain("list");
    expect(await call(["pnpm", "why"], { packages: ["zod"] })).toContain("why");
    expect(await call(["pnpm", "outdated"], { prod: true, dev: true, packages: ["zod"] })).toEqual([
      "outdated",
      "--format",
      "json",
      "--prod",
      "--dev",
      "zod",
    ]);
    expect(await call(["pnpm", "update"], { latest: true, prod: true, dev: true, packages: ["zod"] })).toEqual([
      "update",
      "--latest",
      "--prod",
      "--dev",
      "zod",
    ]);
    expect(await call(["pnpm", "pack"], { dryRun: true, destination: "-out" })).toEqual(["pack", "--json", "--dry-run", "--pack-destination=-out"]);
  });

  it("give each option of an install", async () => {
    const options = { noFrozen: true, offline: true, preferOffline: true, ignoreScripts: true, lockfileOnly: true };
    expect(await call(["pnpm", "install"], options)).toEqual(["install", "--no-frozen-lockfile", "--offline", "--prefer-offline", "--ignore-scripts", "--lockfile-only"]);
  });

  it("have a resource model for each command that changes the dependencies, with each input that changes its memory", () => {
    const withModel = pnpmModule.procedures.filter((procedure) => procedure.metadata.job !== undefined);
    expect(withModel.map((procedure) => procedure.path[1])).toEqual(["install", "add", "remove", "link", "update"]);
    for (const { path, metadata, input } of withModel) {
      const names = Object.keys((input as unknown as typeof PnpmInstallInputSchema).shape);
      // The filter has a place of its own in the typed call, and the other three do not change the memory
      const expected = names.filter((name) => !["cwd", "filter", "failIfNoMatch", "timeout"].includes(name));
      expect(metadata.job, path.join(".")).toEqual({ kind: "install", inputs: expected, ...(names.includes("filter") ? { filter: "filter" } : {}) });
    }
  });

  it("put --fail-if-no-match before the command, and let pnpm add packages with no option for the lockfile", async () => {
    expect(await call(["pnpm", "run"], { script: "build", filter: ["app"], failIfNoMatch: true })).toEqual(["--filter=app", "--fail-if-no-match", "run", "build"]);
    expect(await call(["pnpm", "install"], { packages: ["zod"], noFrozen: true })).toEqual(["install", "zod"]);
  });

  it("refuse an input with which pnpm always fails", async () => {
    const registry = createRegistry(shell.module, pnpmModule);
    const inputs: [string, object][] = [
      ["install", { dev: true }],
      ["install", { dev: true, packages: [] }],
      ["add", { packages: [] }],
      ["remove", { packages: [] }],
    ];
    for (const [name, input] of inputs) await expect(invokePath(["pnpm", name], input, { registry }), name).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    // A valid input of each procedure, with a wrong time limit
    const valid: Record<string, object> = { add: { packages: ["x"] }, remove: { packages: ["x"] }, why: { packages: ["x"] }, run: { script: "x" }, exec: { command: "x" } };
    for (const { path } of pnpmModule.procedures) {
      const result = invokePath(path, { ...valid[path[1]!], timeout: -1 }, { registry });
      await expect(result, path.join(".")).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
    expect(shell.calls).toEqual([]);
  });

  it("refuse a name that pnpm reads as an option", async () => {
    const registry = createRegistry(shell.module, pnpmModule);
    const named = pnpmModule.procedures.flatMap(({ path, input }) => {
      const { shape } = input as unknown as { shape: Record<string, unknown> };
      const field = ["packages", "script", "command", "path"].find((name) => name in shape);
      return field === undefined ? [] : [[path, { [field]: field === "packages" ? ["--global"] : "--global" }] as const];
    });
    expect(named.map(([path]) => path[1])).toEqual(["install", "add", "remove", "link", "run", "exec", "list", "why", "outdated", "update"]);
    for (const [path, input] of named) {
      const result = invokePath(path, input, { registry }).then((output) => outputValue(output));
      await expect(result, path.join(".")).rejects.toThrow('starts with "-"');
    }
    expect(shell.calls).toEqual([]);
  });

  it("refuse an install with frozen and noFrozen", async () => {
    const registry = createRegistry(shell.module, pnpmModule);
    const result = invokePath(["pnpm", "install"], { frozen: true, noFrozen: true }, { registry }).then((output) => outputValue(output));
    await expect(result).rejects.toThrow("takes frozen or noFrozen");
    expect(shell.calls).toEqual([]);
    // The schema refuses the input, so a host asks for no lease
    expect(PnpmInstallInputSchema.safeParse({ frozen: true, noFrozen: true }).error?.issues.map((issue) => issue.path)).toEqual([["noFrozen"]]);
  });

  it("register in a registry", async () => {
    const registry = createRegistry();
    registerPnpmProcedures(registry);
    expect(registry.has(["pnpm", "link"])).toBe(true);
    expect(registry.has(["shell", "run"])).toBe(true);
  });
});

describe("the module of a host with a lease", () => {
  const lease = ["lease", "run", "--mem", "auto", "--wait", "8m", "--"];
  let shell: FakeShell;
  let script: string;

  beforeEach(() => {
    script = env.script();
    shell = fakeShell({ stdout: "[]" });
  });

  /** The last shell.run call of a procedure of a registry. */
  async function lastCall(modules: Parameters<typeof createRegistry>, path: ProcedurePath, input: unknown): Promise<{ command: string; args: string[] }> {
    const registry = createRegistry(shell.module, ...modules);
    await outputValue(await invokePath(path, input, { registry }));
    const call = shell.calls.at(-1)!;
    return { command: call.command, args: call.args };
  }

  it("runs install, add, remove and update under the lease, as an argument list", async () => {
    const leased = [createPnpmModule({ lease })];
    const under = (...args: string[]): { command: string; args: string[] } => ({ command: "lease", args: [...lease.slice(1), process.execPath, script, ...args] });
    expect(await lastCall(leased, ["pnpm", "install"], { frozen: true, filter: ["@scope/app"] })).toEqual(under("--filter=@scope/app", "install", "--frozen-lockfile"));
    expect(await lastCall(leased, ["pnpm", "add"], { packages: ["zod"], dev: true })).toEqual(under("add", "zod", "--save-dev"));
    expect(await lastCall(leased, ["pnpm", "remove"], { packages: ["zod"] })).toEqual(under("remove", "zod"));
    expect(await lastCall(leased, ["pnpm", "update"], { packages: ["zod"], latest: true })).toEqual(under("update", "--latest", "zod"));
  });

  it("gives one argument for each word: a word with a space or a shell character stays one argument", async () => {
    const words = ["C:\\Program Files\\lease.exe", "run", "--name", "a & b", "--"];
    const call = await lastCall([createPnpmModule({ lease: words })], ["pnpm", "install"], { packages: ["x; y"] });
    expect(call).toEqual({ command: words[0], args: [...words.slice(1), process.execPath, script, "install", "x; y"] });
  });

  it("runs the other commands with no lease", async () => {
    const leased = [createPnpmModule({ lease })];
    const direct: [ProcedurePath, unknown][] = [
      [["pnpm", "list"], {}],
      [["pnpm", "why"], { packages: ["zod"] }],
      [["pnpm", "outdated"], {}],
      [["pnpm", "run"], { script: "build" }],
      [["pnpm", "exec"], { command: "tsc" }],
      [["pnpm", "link"], {}],
      [["pnpm", "pack"], { dryRun: true }],
      [["pnpm", "store", "path"], {}],
    ];
    for (const [path, input] of direct) {
      const call = await lastCall(leased, path, input);
      expect(call.command, path.join(".")).toBe(process.execPath);
      expect(call.args[0], path.join(".")).toBe(script);
    }
  });

  it("gives pnpmModule for no lease, and pnpmModule runs pnpm directly", async () => {
    expect(createPnpmModule()).toBe(pnpmModule);
    expect(createPnpmModule({})).toBe(pnpmModule);
    expect(createPnpmModule({ lease: undefined })).toBe(pnpmModule);
    expect(await lastCall([pnpmModule], ["pnpm", "install"], {})).toEqual({ command: process.execPath, args: [script, "install"] });
  });

  it("has the paths, the effects and the rule of a root of pnpmModule", () => {
    const leased = createPnpmModule({ lease });
    expect(leased).not.toBe(pnpmModule);
    expect(leased.name).toBe(pnpmModule.name);
    expect(leased.requires).toEqual(pnpmModule.requires);
    expect(leased.procedures.map((procedure) => procedure.path)).toEqual(pnpmModule.procedures.map((procedure) => procedure.path));
    expect(leased.procedures.map((procedure) => procedure.metadata)).toEqual(pnpmModule.procedures.map((procedure) => procedure.metadata));
  });

  it("takes the place of pnpmModule in a registry when it comes first", async () => {
    expect((await lastCall([createPnpmModule({ lease }), pnpmModule], ["pnpm", "install"], {})).command).toBe("lease");
  });

  it("keeps its own copy of the words", async () => {
    const words = ["lease", "--"];
    const leased = [createPnpmModule({ lease: words })];
    words.push("--other");
    expect((await lastCall(leased, ["pnpm", "install"], {})).args).toEqual(["--", process.execPath, script, "install"]);
  });

  it("refuses a lease with no program, and a word with no text", () => {
    for (const wrong of [[], ["lease", ""], ["lease", 8], "lease run --"]) {
      expect(() => createPnpmModule({ lease: wrong as string[] })).toThrow("a list of words with text");
    }
  });

  it("gives the lease to a command function, and a wrong lease is the error of the command", async () => {
    const ctx = { client: shell.client } as unknown as Parameters<typeof runPnpm>[2];
    await pnpmInstall({ frozen: true }, ctx, { lease: ["lease", "--"] });
    expect(shell.calls.at(-1)).toMatchObject({ command: "lease", args: ["--", process.execPath, script, "install", "--frozen-lockfile"] });
    const failed = await runPnpm(["install"], {}, ctx, { lease: [] });
    expect(failed).toMatchObject({ success: false, exitCode: 1 });
    expect(failed.stderr).toContain("a list of words with text");
    expect(shell.calls).toHaveLength(1);
  });

  it("gives the result of the lease when it refuses the command", async () => {
    shell = fakeShell({ exitCode: 75, stderr: "no memory for the lease" });
    const registry = createRegistry(shell.module, createPnpmModule({ lease }));
    const result = await outputValue(await invokePath(["pnpm", "install"], {}, { registry }));
    expect(result).toMatchObject({ success: false, exitCode: 75, stderr: "no memory for the lease" });
  });
});

describe("resolvePnpm", () => {
  beforeEach(() => {
    delete process.env["npm_execpath"];
  });

  it("takes pnpm from npm_execpath: its script or its executable", () => {
    const dir = env.folder();
    const exe = join(dir, "pnpm.exe");
    writeFileSync(exe, "");
    process.env["npm_execpath"] = exe;
    expect(resolvePnpm()).toEqual({ command: exe, prefix: [] });
  });

  it("gives pnpm on the PATH outside Windows", () => {
    env.platform("linux");
    expect(resolvePnpm()).toEqual({ command: "pnpm", prefix: [] });
  });

  it("finds pnpm.exe or the pnpm script on the PATH on Windows, and fails when there is none", () => {
    env.platform("win32");
    // Windows reads only a full path of PATH, with a drive or two slashes. Linux reads two slashes as one
    const windowsPath = (...folders: string[]): string => folders.map((folder) => (folder.startsWith("/") ? `/${folder}` : folder)).join(";");
    const empty = env.folder();
    const withExe = env.folder();
    writeFileSync(join(withExe, "pnpm.exe"), "");
    const withScript = env.folder();
    mkdirSync(join(withScript, "node_modules", "pnpm", "bin"), { recursive: true });
    writeFileSync(join(withScript, "node_modules", "pnpm", "bin", "pnpm.cjs"), "");

    process.env["PATH"] = windowsPath(empty, withExe);
    expect(resolvePnpm()).toEqual({ command: join(withExe, "pnpm.exe"), prefix: [] });
    process.env["PATH"] = windowsPath(empty, withScript);
    expect(resolvePnpm()).toEqual({ command: process.execPath, prefix: [join(withScript, "node_modules", "pnpm", "bin", "pnpm.cjs")] });
    process.env["PATH"] = windowsPath(empty);
    expect(() => resolvePnpm()).toThrow("pnpm was not found");
  });
});

describe("pnpm.store.path", () => {
  let shell: FakeShell;
  let script: string;

  beforeEach(() => {
    script = env.script();
    // By default pnpm fails, so the procedure gives the default of the platform
    shell = fakeShell({ exitCode: 1, stderr: "pnpm is not installed" });
  });

  async function storePath(input: object = {}): Promise<PnpmStorePathOutput> {
    const registry = createRegistry(shell.module, pnpmModule);
    return (await outputValue(await invokePath(["pnpm", "store", "path"], input, { registry }))) as PnpmStorePathOutput;
  }

  /** This function makes the folders of a store, one for each format. */
  function makeStore(folder: string, ...formats: string[]): string {
    for (const format of formats) mkdirSync(`${folder}/${format}`, { recursive: true });
    return folder;
  }

  /** A home folder with no store, and no variable that names another place. */
  function emptyHome(): string {
    const home = env.folder();
    for (const name of ["PNPM_HOME", "XDG_DATA_HOME", "LOCALAPPDATA", "APPDATA", "USERPROFILE"]) delete process.env[name];
    process.env["HOME"] = home;
    return home;
  }

  it("gives the path that pnpm prints, from argv through shell.run", async () => {
    const dir = env.folder();
    shell = fakeShell({ stdout: `${dir}\n` });
    expect(await storePath({ cwd: dir, timeout: 5_000 })).toEqual({ path: dir, exists: true, platform: process.platform, success: true, exitCode: 0, stderr: "" });
    expect(shell.calls).toHaveLength(1);
    expect(shell.calls[0]).toMatchObject({ args: [script, "store", "path"], cwd: dir, timeout: 5_000 });
  });

  it("tells that the path is a default when pnpm fails, and does not take the output of the failure", async () => {
    const home = emptyHome();
    env.platform("linux");
    shell = fakeShell({ exitCode: 1, stdout: "/a/path/of/an/error", stderr: "ERR_PNPM_INVALID_SETTING" });
    expect(await storePath()).toEqual({
      path: `${home}/.local/share/pnpm/store/v11`,
      exists: false,
      platform: "linux",
      success: false,
      exitCode: 1,
      stderr: "ERR_PNPM_INVALID_SETTING",
    });
    shell = fakeShell({ stdout: "  \n" });
    expect(await storePath()).toMatchObject({ path: `${home}/.local/share/pnpm/store/v11`, success: false, exitCode: 0 });
  });

  it("gives the default of Windows with the reason when pnpm is not found", async () => {
    const local = emptyHome();
    env.platform("win32");
    delete process.env["npm_execpath"];
    process.env["PATH"] = env.folder();
    process.env["LOCALAPPDATA"] = local;
    const result = await storePath();
    expect(result).toMatchObject({ path: `${local.replaceAll("/", "\\")}\\pnpm\\store\\v11`, exists: false, platform: "win32", success: false });
    expect(result.stderr).toContain("pnpm was not found");
    expect(shell.calls).toEqual([]);
    delete process.env["LOCALAPPDATA"];
    process.env["USERPROFILE"] = "C:\\Users\\me";
    expect((await storePath()).path).toBe("C:\\Users\\me\\AppData\\Local\\pnpm\\store\\v11");
  });

  it("takes the newest format of a store, by its number", async () => {
    const home = emptyHome();
    env.platform("linux");
    const store = makeStore(`${home}/.local/share/pnpm/store`, "v3", "v9", "v10", "v11-old", "tmp");
    expect(await storePath()).toMatchObject({ path: `${store}/v10`, exists: true, success: false });
  });

  it("looks in the folders in the order of pnpm, and passes a folder with no store", async () => {
    const home = emptyHome();
    env.platform("linux");
    const expectStore = async (folder: string): Promise<void> => {
      makeStore(folder, "v10");
      expect((await storePath()).path).toBe(`${folder}/v10`);
    };
    await expectStore(`${home}/.pnpm-store`);
    await expectStore(`${home}/.local/share/pnpm/store`);
    env.platform("darwin");
    await expectStore(`${home}/Library/pnpm/store`);
    process.env["XDG_DATA_HOME"] = `${home}/data`;
    await expectStore(`${home}/data/pnpm/store`);
    process.env["PNPM_HOME"] = `${home}/pnpm-home`;
    await expectStore(`${home}/pnpm-home/store`);
  });

  it("uses the home folder of the user when no variable names it", async () => {
    emptyHome();
    env.platform("linux");
    delete process.env["HOME"];
    expect((await storePath()).path.startsWith(homedir())).toBe(true);
  });
});
