/**
 * Each procedure of the module through a registry with the fake shell of `@procedures/shell/testing`,
 * the lookup of pnpm on each platform, and `pnpm.store.path` with the same fake shell. The module of
 * a host with a lease runs install, add, remove and update under the lease, as an argument list.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { fakeShell, type FakeShell } from "@procedures/shell/testing";

const { createPnpmModule, pnpmModule, registerPnpmProcedures } = await import("./module.js");
const { resolvePnpm, runPnpm } = await import("./procedures/pnpm/shared.js");
const { pnpmInstall } = await import("./procedures/pnpm/install.js");
const { PnpmInstallInputSchema } = await import("./types.js");

const saved = { execPath: process.env["npm_execpath"], path: process.env["PATH"] };
const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
const savedEnv = ["LOCALAPPDATA", "APPDATA", "USERPROFILE", "HOME", "XDG_DATA_HOME"].map((name) => [name, process.env[name]] as const);

function restore(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

afterEach(() => {
  restore("npm_execpath", saved.execPath);
  restore("PATH", saved.path);
  for (const [name, value] of savedEnv) restore(name, value);
  Object.defineProperty(process, "platform", platform);
});

function setPlatform(value: string): void {
  Object.defineProperty(process, "platform", { ...platform, value });
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "pnpm-module-"));
}

describe("the procedures of the module", () => {
  let shell: FakeShell;
  let script: string;

  beforeEach(() => {
    script = join(tempDir(), "pnpm.cjs");
    writeFileSync(script, "");
    process.env["npm_execpath"] = script;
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

  it("give each option of an install, and put each one that changes its memory in the typed call", async () => {
    const options = { noFrozen: true, offline: true, preferOffline: true, ignoreScripts: true, lockfileOnly: true };
    expect(await call(["pnpm", "install"], options)).toEqual(["install", "--no-frozen-lockfile", "--offline", "--prefer-offline", "--ignore-scripts", "--lockfile-only"]);
    const install = createRegistry(shell.module, pnpmModule).get(["pnpm", "install"])!;
    // The filter has a place of its own in the typed call, and the other two do not change the memory
    const noInput = ["cwd", "filter", "timeout"];
    expect([...install.metadata.job!.inputs!, ...noInput].sort()).toEqual(Object.keys(PnpmInstallInputSchema.shape).sort());
  });

  it("refuse an install with frozen and noFrozen", async () => {
    const registry = createRegistry(shell.module, pnpmModule);
    const result = invokePath(["pnpm", "install"], { frozen: true, noFrozen: true }, { registry }).then((output) => outputValue(output));
    await expect(result).rejects.toThrow("takes frozen or noFrozen");
    expect(shell.calls).toEqual([]);
    // The schema refuses the input, so a host asks for no lease
    expect(PnpmInstallInputSchema.safeParse({ frozen: true, noFrozen: true }).error?.issues.map((issue) => issue.path)).toEqual([["noFrozen"]]);
  });

  it("refuse a link path that starts with -", async () => {
    const registry = createRegistry(shell.module, pnpmModule);
    const result = invokePath(["pnpm", "link"], { path: "--dir=/" }, { registry }).then((output) => outputValue(output));
    await expect(result).rejects.toThrow('starts with "-"');
    expect(shell.calls).toEqual([]);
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
    script = join(tempDir(), "pnpm.cjs");
    writeFileSync(script, "");
    process.env["npm_execpath"] = script;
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
    expect(() => createPnpmModule({ lease: [] })).toThrow("has no program");
    expect(() => createPnpmModule({ lease: ["lease", ""] })).toThrow("a string with text");
    expect(() => createPnpmModule({ lease: ["lease", 8] as unknown as string[] })).toThrow("a string with text");
    expect(() => createPnpmModule({ lease: "lease run --" as unknown as string[] })).toThrow("has no program");
  });

  it("gives the lease to a command function, and a wrong lease is the error of the command", async () => {
    const ctx = { client: shell.client } as unknown as Parameters<typeof runPnpm>[2];
    await pnpmInstall({ frozen: true }, ctx, { lease: ["lease", "--"] });
    expect(shell.calls.at(-1)).toMatchObject({ command: "lease", args: ["--", process.execPath, script, "install", "--frozen-lockfile"] });
    const failed = await runPnpm(["install"], {}, ctx, { lease: [] });
    expect(failed).toMatchObject({ success: false, exitCode: 1 });
    expect(failed.stderr).toContain("has no program");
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
    const dir = tempDir();
    const exe = join(dir, "pnpm.exe");
    writeFileSync(exe, "");
    process.env["npm_execpath"] = exe;
    expect(resolvePnpm()).toEqual({ command: exe, prefix: [] });
  });

  it("gives pnpm on the PATH outside Windows", () => {
    setPlatform("linux");
    expect(resolvePnpm()).toEqual({ command: "pnpm", prefix: [] });
  });

  it("finds pnpm.exe or the pnpm script on the PATH on Windows, and fails when there is none", () => {
    setPlatform("win32");
    // Windows reads only a full path of PATH, with a drive or two slashes. Linux reads two slashes as one
    const windowsPath = (...folders: string[]): string => folders.map((folder) => (folder.startsWith("/") ? `/${folder}` : folder)).join(";");
    const empty = tempDir();
    const withExe = tempDir();
    writeFileSync(join(withExe, "pnpm.exe"), "");
    const withScript = tempDir();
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
    script = join(tempDir(), "pnpm.cjs");
    writeFileSync(script, "");
    process.env["npm_execpath"] = script;
    // By default pnpm fails, so the procedure gives the default of the platform
    shell = fakeShell({ exitCode: 1, stderr: "pnpm is not installed" });
  });

  async function storePath(input: object = {}): Promise<{ path: string; exists: boolean; platform: string }> {
    const registry = createRegistry(shell.module, pnpmModule);
    return (await outputValue(await invokePath(["pnpm", "store", "path"], input, { registry }))) as { path: string; exists: boolean; platform: string };
  }

  it("gives the path that pnpm prints, from argv through shell.run", async () => {
    const dir = tempDir();
    shell = fakeShell({ stdout: `${dir}\n` });
    expect(await storePath({ cwd: dir })).toMatchObject({ path: dir, exists: true });
    expect(shell.calls).toHaveLength(1);
    expect(shell.calls[0]).toMatchObject({ args: [script, "store", "path"], cwd: dir });
  });

  it("gives the default when pnpm is not found or prints nothing", async () => {
    setPlatform("linux");
    const home = tempDir();
    process.env["HOME"] = home;
    delete process.env["XDG_DATA_HOME"];
    shell = fakeShell({ stdout: "  \n" });
    expect((await storePath()).path).toBe(`${home}/.local/share/pnpm/store/v3`);
    setPlatform("win32");
    delete process.env["npm_execpath"];
    process.env["PATH"] = tempDir();
    process.env["LOCALAPPDATA"] = home;
    delete process.env["APPDATA"];
    expect(await storePath()).toMatchObject({ path: `${home}\\pnpm\\store\\v3`, exists: false, platform: "win32" });
    expect(shell.calls).toHaveLength(1);
  });

  it("gives the default of Windows when pnpm does not run", async () => {
    setPlatform("win32");
    const local = tempDir();
    const roaming = tempDir();
    process.env["LOCALAPPDATA"] = local;
    process.env["APPDATA"] = roaming;
    expect((await storePath()).path).toBe(`${local}\\pnpm\\store\\v3`);
    mkdirSync(`${roaming}\\pnpm\\store\\v3`, { recursive: true });
    expect(await storePath()).toMatchObject({ path: `${roaming}\\pnpm\\store\\v3`, exists: true, platform: "win32" });
    mkdirSync(`${local}\\pnpm\\store\\v3`, { recursive: true });
    expect((await storePath()).path).toBe(`${local}\\pnpm\\store\\v3`);
    delete process.env["LOCALAPPDATA"];
    delete process.env["APPDATA"];
    process.env["USERPROFILE"] = local;
    expect((await storePath()).path).toBe(`${local}\\AppData\\Local\\pnpm\\store\\v3`);
  });

  it("gives the default of macOS and Linux when pnpm does not run", async () => {
    setPlatform("linux");
    const home = tempDir();
    process.env["HOME"] = home;
    delete process.env["XDG_DATA_HOME"];
    expect((await storePath()).path).toBe(`${home}/.local/share/pnpm/store/v3`);
    mkdirSync(`${home}/.pnpm-store/v3`, { recursive: true });
    expect((await storePath()).path).toBe(`${home}/.pnpm-store/v3`);
    process.env["XDG_DATA_HOME"] = join(home, "data");
    mkdirSync(`${join(home, "data")}/pnpm/store/v3`, { recursive: true });
    expect(await storePath()).toMatchObject({ path: `${join(home, "data")}/pnpm/store/v3`, exists: true, platform: "linux" });
  });
});
