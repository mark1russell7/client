/**
 * lib.new end to end in a temporary workspace: the new package passes the conventions rule `pack-no-buildinfo`.
 *
 * A fake cue CLI in the workspace writes the files of a cue version. The tsconfig writes the build info file of tsc in
 * `dist`. The field `files` of cue 2.1.2 is `["dist", "src"]`, and cue 2.1.3 adds `!dist/.tsbuildinfo`. The real CLI
 * needs the `cue` program, so the test does not start it.
 */

import { afterAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runChecks, type RuleResult } from "@mark1russell7/conventions";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { libModule } from "../../module.js";
import { joinGroup, publishFieldsOf, withDevDependency } from "./new.js";
import type { LibNewOutput } from "../../types.js";

const root = mkdtempSync(join(tmpdir(), "client-lib-new-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** The fake cue CLI: `init` writes `dependencies.json`, and `generate` writes the field `files` of `cue-files.json`. */
const FAKE_CUE = [
  'const { readFileSync, writeFileSync } = require("node:fs");',
  'const { join } = require("node:path");',
  'const json = (file, data) => writeFileSync(file, JSON.stringify(data, null, 2) + "\\n");',
  'if (process.argv[2] === "init") json("dependencies.json", { features: ["ts"] });',
  'if (process.argv[2] === "generate") {',
  '  const files = JSON.parse(readFileSync(join("..", "..", "cue-files.json"), "utf8"));',
  '  json("package.json", { name: "unnamed", version: "0.1.0", type: "module", files });',
  '  const options = { composite: true, incremental: true, outDir: "${configDir}/dist", rootDir: "${configDir}/src", tsBuildInfoFile: "${configDir}/dist/.tsbuildinfo" };',
  '  json("tsconfig.json", { compilerOptions: options });',
  '  writeFileSync(".gitignore", "dist\\n");',
  "}",
  "",
].join("\n");

writeFileSync(join(root, "pnpm-workspace.yaml"), 'packages:\n  - "packages/*"\n');
writeFileSync(join(root, "package.json"), `${JSON.stringify({ name: "workspace", private: true })}\n`);
mkdirSync(join(root, "packages"));
mkdirSync(join(root, "node_modules", "@mark1russell7", "cue", "dist"), { recursive: true });
writeFileSync(join(root, "node_modules", "@mark1russell7", "cue", "dist", "cli.js"), FAKE_CUE);

/** A registry with only the module of this package: the module brings each module that lib.new calls. */
const registry = createRegistry(libModule);

function check(): RuleResult {
  const result = runChecks({ root, only: ["pack-no-buildinfo"], today: "2026-12-01" }).rules[0];
  if (result === undefined) throw new Error("the rule pack-no-buildinfo gave no result");
  return result;
}

/** This function starts lib.new with the field `files` of a cue version, and gives the path of the new manifest. */
async function libNew(name: string, cueFiles: string[]): Promise<string> {
  await libNewResult(name, cueFiles);
  return join(root, "packages", name, "package.json");
}

/** This function starts lib.new, and gives its answer. */
async function libNewResult(name: string, cueFiles: string[]): Promise<LibNewOutput> {
  writeFileSync(join(root, "cue-files.json"), JSON.stringify(cueFiles));
  const result = await outputValue(await invokePath<LibNewOutput>(["lib", "new"], { name, rootPath: root }, { registry }));
  expect(result.errors).toEqual([]);
  expect(result.success).toBe(true);
  return result;
}

function manifestOf(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
}

describe("lib.new", () => {
  it("writes a package that passes the conventions rule pack-no-buildinfo with the files of cue 2.1.2", async () => {
    const manifestPath = await libNew("fresh", ["dist", "src"]);
    const manifest = manifestOf(manifestPath);
    expect(manifest["name"]).toBe("@procedures/fresh");
    // A workspace with no changeset config keeps the version of cue
    expect(manifest["version"]).toBe("0.1.0");
    expect(manifest["files"]).toEqual(["dist", "!dist/.tsbuildinfo", "src"]);
    // The conventions rule workspace-protocol refuses "workspace:*" in the dependencies of a public package
    expect(manifest["dependencies"]).toMatchObject({ "@procedures/client": "workspace:^" });
    expect(check().status).toBe("pass");

    // The rule breaks on the files of cue 2.1.2 alone, so a regression of lib.new fails this test
    writeFileSync(manifestPath, `${JSON.stringify({ ...manifest, files: ["dist", "src"] }, null, 2)}\n`);
    expect(check().status).toBe("break");
    rmSync(join(root, "packages", "fresh"), { recursive: true, force: true });
  });

  it("keeps one negation with the files of cue 2.1.3", async () => {
    const manifestPath = await libNew("current", ["dist", "!dist/.tsbuildinfo", "src"]);
    expect(manifestOf(manifestPath)["files"]).toEqual(["dist", "!dist/.tsbuildinfo", "src"]);
    expect(check().status).toBe("pass");
  });

  it("joins a fixed group of the client, at the version of the group", async () => {
    const configPath = join(root, ".changeset", "config.json");
    mkdirSync(join(root, ".changeset"));
    mkdirSync(join(root, "packages", "client"));
    writeFileSync(join(root, "packages", "client", "package.json"), `${JSON.stringify({ name: "@procedures/client", version: "0.60.1" })}
`);
    const config = { baseBranch: "main", fixed: [["@procedures/other"], ["@procedures/client", "@procedures/mark"]] };
    writeFileSync(configPath, `${JSON.stringify(config, null, 2)}
`);

    expect(manifestOf(await libNew("joined", ["dist", "src"]))["version"]).toBe("0.60.1");
    expect(JSON.parse(readFileSync(configPath, "utf8"))).toEqual({
      baseBranch: "main",
      fixed: [["@procedures/other"], ["@procedures/client", "@procedures/mark", "@procedures/joined"]],
    });

    // With no group of the client, the package keeps the version of cue, and the config does not change
    writeFileSync(configPath, `${JSON.stringify({ fixed: [["@procedures/other"]] }, null, 2)}
`);
    expect(manifestOf(await libNew("alone", ["dist", "src"]))["version"]).toBe("0.1.0");
    expect(JSON.parse(readFileSync(configPath, "utf8"))).toEqual({ fixed: [["@procedures/other"]] });
    rmSync(join(root, ".changeset"), { recursive: true, force: true });
    rmSync(join(root, "packages", "client"), { recursive: true, force: true });
  });

  it("copies the publish fields and the license file of the client, with the folder of the new package", async () => {
    mkdirSync(join(root, ".changeset"));
    mkdirSync(join(root, "packages", "client"));
    const repository = { type: "git", url: "git+https://github.com/example/client.git", directory: "packages/client" };
    const group = { name: "@procedures/client", version: "0.60.1", license: "MIT", author: "Ann", homepage: "https://example.org/", bugs: { url: "https://example.org/issues" }, publishConfig: { access: "public" }, repository };
    writeFileSync(join(root, "packages", "client", "package.json"), `${JSON.stringify(group)}\n`);
    writeFileSync(join(root, "packages", "client", "LICENSE"), "MIT License\n\nCopyright (c) Ann\n");
    // Each package has a version of its own: no group
    writeFileSync(join(root, ".changeset", "config.json"), `${JSON.stringify({ fixed: [] })}\n`);

    const manifest = manifestOf(await libNew("published", ["dist", "src"]));
    expect(manifest["version"]).toBe("0.1.0");
    expect(manifest).toMatchObject({ license: "MIT", author: "Ann", homepage: "https://example.org/", bugs: { url: "https://example.org/issues" }, publishConfig: { access: "public" } });
    expect(manifest["repository"]).toEqual({ ...repository, directory: "packages/published" });
    expect(readFileSync(join(root, "packages", "published", "LICENSE"), "utf8")).toBe("MIT License\n\nCopyright (c) Ann\n");
    // Each entry resolves for require too
    for (const entry of Object.values(manifest["exports"] as Record<string, Record<string, string>>)) expect(entry["default"]).toBe(entry["import"]);
    rmSync(join(root, ".changeset"), { recursive: true, force: true });
    rmSync(join(root, "packages", "client"), { recursive: true, force: true });
  });

  it("adds the package to the devDependencies of mark and the site, and prints the command of the coverage floor", async () => {
    const lists = {
      mark: { name: "@procedures/mark", dependencies: { "@procedures/client": "workspace:*" }, devDependencies: { "@procedures/dag": "workspace:*", "@procedures/docker": "workspace:*", vitest: "^5.0.3" } },
      site: { name: "@procedures/site", private: true, scripts: { build: "astro build" }, devDependencies: { "@procedures/access": "workspace:*" } },
      other: { name: "@procedures/other", devDependencies: { vitest: "^5.0.3" } },
    };
    for (const [folder, manifest] of Object.entries(lists)) {
      mkdirSync(join(root, "packages", folder));
      writeFileSync(join(root, "packages", folder, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    }

    const { operations } = await libNewResult("datalog", ["dist", "src"]);

    // The name goes to its place in the sorted list, and the other fields do not change
    expect(readFileSync(join(root, "packages", "mark", "package.json"), "utf8")).toBe(
      `${JSON.stringify({ ...lists.mark, devDependencies: { "@procedures/dag": "workspace:*", "@procedures/datalog": "workspace:*", "@procedures/docker": "workspace:*", vitest: "^5.0.3" } }, null, 2)}\n`,
    );
    expect(readFileSync(join(root, "packages", "site", "package.json"), "utf8")).toBe(
      `${JSON.stringify({ ...lists.site, devDependencies: { "@procedures/access": "workspace:*", "@procedures/datalog": "workspace:*" } }, null, 2)}\n`,
    );
    expect(manifestOf(join(root, "packages", "other", "package.json"))).toEqual(lists.other);

    expect(operations).toContainEqual(expect.stringContaining("node scripts/coverage.ts --update --packages datalog"));
    expect(operations).toContainEqual(expect.stringContaining("node packages/documentation/scripts/generate-packages.ts"));
    for (const folder of [...Object.keys(lists), "datalog"]) rmSync(join(root, "packages", folder), { recursive: true, force: true });
  });
});

describe("withDevDependency", () => {
  it("adds the first and the last name of a list, and makes the list when there is none", () => {
    const list = { devDependencies: { b: "1" } };
    expect(Object.keys(withDevDependency(list, "a")!["devDependencies"] as object)).toEqual(["a", "b"]);
    expect(Object.keys(withDevDependency(list, "c")!["devDependencies"] as object)).toEqual(["b", "c"]);
    expect(withDevDependency({}, "a")).toEqual({ devDependencies: { a: "workspace:*" } });
  });

  it("gives undefined for a package that is already a dependency", () => {
    expect(withDevDependency({ dependencies: { a: "workspace:*" } }, "a")).toBeUndefined();
    expect(withDevDependency({ devDependencies: { a: "workspace:*" } }, "a")).toBeUndefined();
  });
});

describe("publishFieldsOf", () => {
  it("keeps only the fields that the group package has, and gives no repository for a text", () => {
    expect(publishFieldsOf({ license: "MIT", repository: "github:example/client", name: "x" }, "packages/y")).toEqual({ license: "MIT" });
    expect(publishFieldsOf({}, "packages/y")).toEqual({});
  });
});

describe("joinGroup", () => {
  it("adds a package to the group of the client one time", () => {
    expect(joinGroup([["@procedures/client"]], "@procedures/new")).toEqual({ fixed: [["@procedures/client", "@procedures/new"]], changed: true });
    expect(joinGroup([["@procedures/client", "@procedures/new"]], "@procedures/new")).toEqual({ fixed: [["@procedures/client", "@procedures/new"]], changed: false });
  });

  it("gives undefined for a value that is not a list of groups of names, or with no group of the client", () => {
    expect(joinGroup(undefined, "@procedures/new")).toBeUndefined();
    expect(joinGroup([["@procedures/client", 7]], "@procedures/new")).toBeUndefined();
    expect(joinGroup(["@procedures/client"], "@procedures/new")).toBeUndefined();
    expect(joinGroup([["@procedures/other"]], "@procedures/new")).toBeUndefined();
  });

  it("does not change the groups that it gets", () => {
    const fixed = [["@procedures/client"]];
    joinGroup(fixed, "@procedures/new");
    expect(fixed).toEqual([["@procedures/client"]]);
  });
});
