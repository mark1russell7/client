// The test of one copy: npm and pnpm install an app from a registry on this computer. The registry has small packages
// with the names, the ranges and the versions that the release plan gives (scripts/lib/release-plan.ts). An app must
// have one copy of the client, because an error class of a second copy is a different class. Start the test with:
// node --test scripts/one-copy.test.ts
//
// scripts/check-packages.ts does the same check with the real packages, in CI and before each release.

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { promisify } from "node:util";
import { CLIENT, planOf, withCarry, type PlanPackage, type PlanState } from "./lib/release-plan.ts";
import { installedCopies } from "./lib/workspace.ts";

const start = promisify(execFile);

const SHELL = "@procedures/shell";
const GIT = "@procedures/git";

/** The three packages before the first release: `git` needs the client and `shell`, and `shell` needs the client. */
const packages: readonly PlanPackage[] = [
  { name: CLIENT, version: "0.77.0" },
  { name: SHELL, version: "0.77.0", dependencies: { [CLIENT]: "workspace:^" } },
  { name: GIT, version: "0.77.0", dependencies: { [CLIENT]: "workspace:^", [SHELL]: "workspace:^" } },
];

/** The code of the packages. `run` of a package throws the error of the client that the package imports. */
const CODE: Readonly<Record<string, string>> = {
  [CLIENT]: 'export class ClientError extends Error { code = "TEST"; }\n',
  [SHELL]: `import { ClientError } from "${CLIENT}";\nexport const run = () => { throw new ClientError("shell"); };\n`,
  [GIT]: `import { ClientError } from "${CLIENT}";\nexport { run as shell } from "${SHELL}";\nexport const run = () => { throw new ClientError("git"); };\n`,
};

/** The app catches the error of each package with the class of the client that it imports. */
const APP = `import { ClientError } from "${CLIENT}";
import * as shell from "${SHELL}";
import * as git from "${GIT}";
const same = (run) => { try { run(); } catch (error) { return error instanceof ClientError; } };
console.log(JSON.stringify({ shell: same(shell.run), git: same(git.run), shellOfGit: same(git.shell) }));
`;

interface Published {
  readonly manifest: Readonly<Record<string, unknown>> & { readonly name: string; readonly version: string };
  readonly file: Buffer;
}

/** A registry with the two requests of an install: the versions of a package, and one tarball. */
class Registry {
  readonly #published = new Map<string, Published>();
  readonly #folder: string;
  readonly #server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? "/", "http://localhost").pathname).slice(1);
    const file = this.#published.get(path.replace(/\.tgz$/, ""))?.file;
    if (path.endsWith(".tgz") && file !== undefined) return void response.end(file);
    const versions = [...this.#published].filter(([, { manifest }]) => manifest.name === path);
    if (versions.length === 0) return void response.writeHead(404).end("{}");
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({
      name: path,
      "dist-tags": { latest: versions.at(-1)?.[1].manifest.version },
      time: Object.fromEntries(versions.map(([, { manifest }]) => [manifest.version, "2026-01-01T00:00:00.000Z"])),
      versions: Object.fromEntries(versions.map(([id, { manifest, file: bytes }]) => [manifest.version, { ...manifest, dist: { tarball: `${this.url}${id}.tgz`, integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}` } }])),
    }));
  });

  constructor(folder: string) {
    this.#folder = folder;
  }

  get url(): string {
    return `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}/`;
  }

  listen(): Promise<void> {
    return new Promise((resolve) => this.#server.listen(0, "127.0.0.1", resolve));
  }

  close(): void {
    this.#server.closeAllConnections();
    this.#server.close();
  }

  /** This method publishes each version that the registry does not have, as pnpm writes it: a caret range for `workspace:^`. */
  async publish(state: PlanState): Promise<void> {
    const versions = new Map(state.packages.map(({ name, version }) => [name, version]));
    for (const { name, version, dependencies = {} } of state.packages) {
      const id = `${name}@${version}`;
      if (this.#published.has(id)) continue;
      const manifest = { name, version, type: "module", exports: "./index.js", dependencies: Object.fromEntries(Object.keys(dependencies).map((needed) => [needed, `^${versions.get(needed)}`])) };
      const parent = join(this.#folder, id.replace("/", "-"));
      mkdirSync(join(parent, "package"), { recursive: true });
      writeFileSync(join(parent, "package", "package.json"), JSON.stringify(manifest));
      writeFileSync(join(parent, "package", "index.js"), CODE[name] as string);
      await start("tar", ["-czf", "package.tgz", "package"], { cwd: parent });
      this.#published.set(id, { manifest, file: readFileSync(join(parent, "package.tgz")) });
    }
  }
}

type Rule = (state: PlanState) => PlanState;

/** This function gives the packages after a release with a break of one package. */
function release(state: readonly PlanPackage[], broken: string, rule: Rule): PlanPackage[] {
  const plan = planOf(rule({ ignore: [], fixed: [], packages: state, changesets: [{ id: "a-break", releases: [{ name: broken, type: "minor" }] }] }));
  return state.map((pkg) => ({ ...pkg, version: plan.get(pkg.name)?.to ?? pkg.version }));
}

const stateWith = (state: readonly PlanPackage[]): PlanState => ({ ignore: [], fixed: [], packages: state, changesets: [] });
const rangesOf = (state: readonly PlanPackage[]): Record<string, string> => Object.fromEntries(state.map(({ name, version }) => [name, `^${version}`]));

/** The install command of each package manager. Each one reads its cache and its store from the folder of the test. */
const MANAGERS = {
  npm: (folder: string, url: string) => ["install", "--no-audit", "--no-fund", "--ignore-scripts", `--registry=${url}`, `--cache=${join(folder, "npm-cache")}`],
  pnpm: (folder: string, url: string) => ["install", "--ignore-scripts", `--registry=${url}`, `--store-dir=${join(folder, "pnpm-store")}`, `--config.cache-dir=${join(folder, "pnpm-cache")}`],
} as const;

for (const manager of ["npm", "pnpm"] as const) {
  describe(`an app that ${manager} installs`, () => {
    let folder: string;
    before(() => {
      folder = mkdtempSync(join(tmpdir(), "one-copy-"));
    });
    after(() => {
      rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
    });

    /** This function makes the releases, installs an app with the ranges, and starts it. */
    async function install(name: string, releases: readonly (readonly PlanPackage[])[], ranges: Readonly<Record<string, string>>): Promise<{ readonly versions: Record<string, string[]>; readonly same: unknown }> {
      const work = join(folder, name);
      mkdirSync(join(work, "app"), { recursive: true });
      const registry = new Registry(join(work, "packages"));
      await registry.listen();
      try {
        for (const state of releases) await registry.publish(stateWith(state));
        writeFileSync(join(work, "app", "package.json"), JSON.stringify({ name: "app", private: true, type: "module", dependencies: ranges }));
        writeFileSync(join(work, "app", "index.js"), APP);
        await start(manager, MANAGERS[manager](work, registry.url), { cwd: join(work, "app"), shell: process.platform === "win32" });
      } finally {
        registry.close();
      }
      const versions = Object.fromEntries(installedCopies(join(work, "app")));
      const { stdout } = await start(process.execPath, ["index.js"], { cwd: join(work, "app") });
      return { versions, same: JSON.parse(stdout) as unknown };
    }

    const all = { shell: true, git: true, shellOfGit: true };

    it("has one copy of each package when the packages have different versions", async () => {
      const next = release(packages, SHELL, withCarry);
      assert.deepEqual(next.map(({ version }) => version), ["0.77.1", "0.78.0", "0.77.1"], "only the package with the break starts a line");
      const { versions, same } = await install("different", [packages, next], rangesOf(next));
      assert.deepEqual(versions, { [CLIENT]: ["0.77.1"], [SHELL]: ["0.78.0"], [GIT]: ["0.77.1"] });
      assert.deepEqual(same, all);
    });

    it("keeps one copy with its old ranges after a break of the client", async () => {
      const next = release(packages, CLIENT, withCarry);
      const { versions, same } = await install("old-ranges", [packages, next], rangesOf(packages));
      assert.deepEqual(versions, { [CLIENT]: ["0.77.0"], [SHELL]: ["0.77.0"], [GIT]: ["0.77.0"] });
      assert.deepEqual(same, all);
    });

    it("has one client, but two copies of a broken package, when it keeps the old range of that package", async () => {
      const next = release(packages, SHELL, withCarry);
      const { versions, same } = await install("old-range-of-shell", [packages, next], rangesOf(packages));
      // The patch of git needs the new line of the shell. The errors are of the one client in both copies.
      assert.deepEqual([...(versions[SHELL] ?? [])].sort(), ["0.77.0", "0.78.0"]);
      assert.deepEqual([versions[CLIENT], versions[GIT]], [["0.77.1"], ["0.77.1"]]);
      assert.deepEqual(same, all);
    });

    it("gets a second client, and a second error class, when the dependents of a broken client get only a patch", async () => {
      const next = release(packages, CLIENT, (state) => state);
      const { versions, same } = await install("no-rule", [packages, next], rangesOf(packages));
      // npm makes a copy for each dependent, and pnpm makes one for each version
      assert.deepEqual([...new Set(versions[CLIENT])], ["0.77.0", "0.78.0"]);
      assert.deepEqual(same, { shell: false, git: false, shellOfGit: false });
    });
  });
}
