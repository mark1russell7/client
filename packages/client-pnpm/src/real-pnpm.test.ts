/**
 * Each pnpm procedure with the real pnpm, in a temporary project. The one package of the project is a folder beside its
 * `package.json`, so no command needs the network. The argument lists of the other tests are only as good as this file:
 * the fake shell accepts an option that pnpm refuses.
 */

import { beforeEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { pnpmModule } from "./module.js";
import { pnpmErrorCode } from "./procedures/pnpm/shared.js";
import type { PnpmJsonOutput, PnpmStorePathOutput } from "./types.js";
import { usePnpmEnv } from "../test/pnpm-env.js";

const env = usePnpmEnv();
const registry = createRegistry(pnpmModule);
let project: string;

/** This function calls a procedure in the project, for example `store.path`. */
async function call<T = PnpmJsonOutput>(name: string, input: object = {}): Promise<T> {
  return outputValue(await invokePath<T>(["pnpm", ...name.split(".")], { cwd: project, timeout: 60_000, ...input }, { registry }));
}

/** This function calls a procedure and expects that pnpm accepts the command. */
async function succeed(name: string, input: object = {}): Promise<PnpmJsonOutput> {
  const result = await call(name, input);
  expect(result.success, `${name}: ${result.stderr}${result.stdout}`).toBe(true);
  return result;
}

interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const manifest = (): Manifest => JSON.parse(readFileSync(join(project, "package.json"), "utf8")) as Manifest;

beforeEach(() => {
  project = env.folder();
  writeFileSync(join(project, "package.json"), JSON.stringify({ name: "fixture", version: "1.0.0", scripts: { hello: "node lib/hello.cjs" } }));
  mkdirSync(join(project, "lib"));
  writeFileSync(join(project, "lib", "package.json"), JSON.stringify({ name: "lib", version: "1.0.0", bin: { hello: "hello.cjs" } }));
  writeFileSync(join(project, "lib", "hello.cjs"), "#!/usr/bin/env node\nconsole.log('hello from lib');\n");
});

describe("the real pnpm", () => {
  it("installs, adds and removes a package", async () => {
    await succeed("install", { packages: ["./lib"], dev: true, noFrozen: true, offline: true, ignoreScripts: true });
    expect(Object.keys(manifest().devDependencies ?? {})).toEqual(["lib"]);
    await succeed("install", { frozen: true, preferOffline: true });
    await succeed("install", { lockfileOnly: true, noFrozen: true });
    await succeed("remove", { packages: ["lib"] });
    expect(manifest().devDependencies ?? {}).toEqual({});
    await succeed("add", { packages: ["./lib"] });
    expect(Object.keys(manifest().dependencies ?? {})).toEqual(["lib"]);
  }, 120_000);

  it("links a folder, and runs a program of it and a script", async () => {
    await succeed("link", { path: "./lib" });
    expect(existsSync(join(project, "node_modules", "lib", "package.json"))).toBe(true);
    expect((await succeed("exec", { command: "hello" })).stdout).toContain("hello from lib");
    expect((await succeed("run", { script: "hello" })).stdout).toContain("hello from lib");
  }, 120_000);

  it("reads and updates the dependencies, and gives JSON", async () => {
    await succeed("add", { packages: ["./lib"] });
    expect((await succeed("list", { depth: 0, prod: true, dev: true })).data).toEqual([expect.objectContaining({ dependencies: { lib: expect.anything() } })]);
    expect((await succeed("why", { packages: ["lib"], depth: 1 })).data).toBeInstanceOf(Array);
    expect((await succeed("outdated", { prod: true })).data).toEqual({});
    await succeed("update", { packages: ["lib"], prod: true });
    expect((await succeed("pack", { dryRun: true })).data).toMatchObject({ name: "fixture", version: "1.0.0" });
    await succeed("pack", { destination: "out" });
    expect(existsSync(join(project, "out", "fixture-1.0.0.tgz"))).toBe(true);
  }, 120_000);

  it("gives the store path, or the reason of the failure with a default", async () => {
    const store = await call<PnpmStorePathOutput>("store.path");
    expect(store).toMatchObject({ success: true, exitCode: 0 });
    writeFileSync(join(project, "pnpm-workspace.yaml"), "packages: 5\n");
    const failed = await call<PnpmStorePathOutput>("store.path");
    expect(failed.success).toBe(false);
    expect(failed.exitCode).not.toBe(0);
  }, 120_000);

  it("gives success for a filter that matches no package, and a failure with failIfNoMatch", async () => {
    await succeed("run", { script: "hello", filter: ["no-such-package"] });
    expect(await call("run", { script: "hello", filter: ["no-such-package"], failIfNoMatch: true })).toMatchObject({ success: false });
  }, 120_000);

  it("gives the error code of a lockfile that does not fit package.json", async () => {
    await succeed("install", { noFrozen: true });
    writeFileSync(join(project, "package.json"), JSON.stringify({ name: "fixture", version: "1.0.0", dependencies: { lib: "link:lib" } }));
    expect(pnpmErrorCode(await call("install", { frozen: true }))).toBe("ERR_PNPM_OUTDATED_LOCKFILE");
  }, 120_000);
});
