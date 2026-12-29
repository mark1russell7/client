/**
 * The command manifest of mark (roadmap 1.3): the build writes it, it matches the registry, and
 * a new build of a package makes it stale. A stale manifest makes this test fail in CI.
 */

import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createProcedure, outputSchema, PROCEDURE_REGISTRY, pathToKey, type AnyProcedure, type ProcedureRegistry } from "@procedures/client";
import * as z from "zod";
import { discoverFromEcosystem, loadEcosystemProcedures, loadEcosystemRegistry } from "./ecosystem.js";
import { MANIFEST_VERSION, commandsOf, computeFingerprint, readFreshManifest, type Manifest } from "./manifest.js";

const markDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

let registry: ProcedureRegistry;
let index: Record<string, string[]>;

describe("the manifest of mark", () => {
  beforeAll(async () => {
    // The registry of mark (roadmap 3.1) first: it imports the module entries, which register
    // nothing. Then the old global loading, for the comparison below.
    ({ registry, index } = await loadEcosystemRegistry(false, false));
    await loadEcosystemProcedures(false, false);
  }, 120000);

  it("has the procedures that the old global loading gave", () => {
    const keys = (all: ReturnType<ProcedureRegistry["getAll"]>) => all.map((procedure) => pathToKey(procedure.path)).sort();
    expect(registry).not.toBe(PROCEDURE_REGISTRY);
    expect(keys(registry.getAll())).toEqual(keys(PROCEDURE_REGISTRY.getAll()));
  });

  it("mark depends on each package that has procedures, so the build of mark comes after them", () => {
    const pkg = JSON.parse(readFileSync(join(markDir, "package.json"), "utf8")) as Record<string, Record<string, string>>;
    const dependencies = new Set([...Object.keys(pkg["dependencies"] ?? {}), ...Object.keys(pkg["devDependencies"] ?? {})]);
    const missing = discoverFromEcosystem()
      .map((found) => found.name)
      .filter((name) => !dependencies.has(name));
    expect(missing, `Add these packages to the devDependencies of mark (workspace:*): ${missing.join(", ")}`).toEqual([]);
  });

  it("is current after the build, and has the commands of the registry", async () => {
    const manifest = readFreshManifest();
    expect(manifest, "dist/manifest.json is missing or stale: build mark (pnpm --filter @procedures/mark build)").not.toBeNull();
    const expected = JSON.parse(JSON.stringify(await commandsOf(registry.getAll(), index)));
    expect(manifest!.commands).toEqual(expected);
  }, 120000);

  it("gives the fields of the input with their types, and the JSON Schema", () => {
    const manifest = readFreshManifest();
    const status = manifest?.commands.find((command) => command.path.join(".") === "git.commit");
    expect(status?.metadata.shorts).toMatchObject({ message: "m" });
    expect(status?.fields.find((field) => field.name === "message")).toMatchObject({ fieldType: { kind: "string" } });
    expect(status?.inputSchema).toMatchObject({ type: "object" });
  });
});

describe("the metadata of a command", () => {
  it("has each key that the parse of a command line reads", async () => {
    // A key that the manifest drops gives one parse with the manifest and another one without it
    const meta = {
      description: "Show the plan",
      args: ["files"],
      shorts: { only: "o" },
      aliases: { allowFields: ["allow-field"] },
      separators: { only: "," },
      output: "json",
      interactive: false,
    };
    const procedure = createProcedure()
      .path(["demo", "plan"])
      .input(z.object({ files: z.array(z.string()), only: z.array(z.string()), allowFields: z.array(z.string()) }))
      .output(outputSchema<unknown>())
      .meta({ ...meta, calls: ["demo.other"] })
      .handler(async (input: unknown) => input)
      .build() as unknown as AnyProcedure;
    expect((await commandsOf([procedure]))[0]?.metadata).toEqual(meta);
  });
});

describe("the fingerprint", () => {
  /** A workspace with one package that has procedures and a build */
  function workspace(): { root: string; info: string } {
    const root = mkdtempSync(join(tmpdir(), "mark-manifest-"));
    dirs.push(root);
    writeFileSync(join(root, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n");
    const pkg = join(root, "packages", "demo");
    mkdirSync(join(pkg, "dist"), { recursive: true });
    writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: "demo", client: { procedures: "./dist/register.js" } }));
    writeFileSync(join(pkg, "dist", "register.js"), "");
    const info = join(pkg, "dist", ".tsbuildinfo");
    writeFileSync(info, "{}");
    return { root, info };
  }

  it("changes when a package is built again", () => {
    const { root, info } = workspace();
    const before = computeFingerprint(root, markDir);
    const later = new Date(Date.now() + 60_000);
    utimesSync(info, later, later);
    expect(computeFingerprint(root, markDir)).not.toBe(before);
  });

  it("changes when a package with procedures is added", () => {
    const { root } = workspace();
    const before = computeFingerprint(root, markDir);
    const other = join(root, "packages", "other");
    mkdirSync(other);
    writeFileSync(join(other, "package.json"), JSON.stringify({ name: "other", client: { procedures: "./dist/register.js" } }));
    expect(computeFingerprint(root, markDir)).not.toBe(before);
  });

  it("of an installed copy differs from the build, so the package leaves out the manifest", () => {
    // An installed copy has no workspace and no `dist/.tsbuildinfo` of mark: the files list leaves it out
    const install = mkdtempSync(join(tmpdir(), "mark-install-"));
    dirs.push(install);
    expect(computeFingerprint(null, install)).not.toBe(computeFingerprint());
    const pkg = JSON.parse(readFileSync(join(markDir, "package.json"), "utf8")) as { files: string[] };
    expect(pkg.files).toContain("!dist/.tsbuildinfo");
    expect(pkg.files, "a shipped manifest differs after each build, and an install never reads it").toContain("!dist/manifest.json");
  });

  it("makes a manifest with another fingerprint stale", () => {
    const root = mkdtempSync(join(tmpdir(), "mark-manifest-"));
    dirs.push(root);
    const file = join(root, "manifest.json");
    const manifest: Manifest = { version: MANIFEST_VERSION, fingerprint: "old", generatedAt: "", commands: [] };
    writeFileSync(file, JSON.stringify(manifest));
    expect(readFreshManifest(file)).toBeNull();
    writeFileSync(file, JSON.stringify({ ...manifest, fingerprint: computeFingerprint() }));
    expect(readFreshManifest(file)).not.toBeNull();
  });
});
