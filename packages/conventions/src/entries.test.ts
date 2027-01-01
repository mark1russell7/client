/**
 * The tests of the generated procedures of the entries `/permissions` and `/workspace` of
 * `@mark1russell7/conventions`. Each procedure gives the value of the function of its entry, through JSON.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as root from "@mark1russell7/conventions";
import * as permissions from "@mark1russell7/conventions/permissions";
import * as workspace from "@mark1russell7/conventions/workspace";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import unwrapped from "../wraps.unwrapped.json" with { type: "json" };
import { conventionsManifest, conventionsModule, conventionsPermissionsManifest, conventionsWorkspaceManifest } from "./module.js";

const registry = createRegistry(conventionsModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["conventions", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

/** A repository with one package that has a report of its API. */
const folder = mkdtempSync(join(tmpdir(), "procedures-conventions-entries-"));
mkdirSync(join(folder, "packages", "a"), { recursive: true });
writeFileSync(join(folder, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n");
writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "root", private: true }));
writeFileSync(join(folder, "packages", "a", "package.json"), JSON.stringify({ name: "@s/a", version: "1.0.0" }));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const SHA = "a".repeat(40);
/** A caller that grants less than the called workflow asks for. */
const CALLER = `permissions:\n  contents: read\njobs:\n  release:\n    uses: o/template/.github/workflows/release.yml@${SHA}\n`;
const CALLED = "jobs:\n  publish:\n    permissions:\n      contents: write\n      id-token: write\n    runs-on: ubuntu-latest\n";
/** A caller of a workflow file of its own repository. */
const LOCAL_CALLER = "permissions:\n  contents: read\njobs:\n  own:\n    uses: ./.github/workflows/own.yml\n";
const FILE = { path: ".github/workflows/release.yml", sha: SHA };
const CALLS = permissions.checkedCalls(CALLER, "o");
const KNOWN = new Map([[permissions.fileKey(FILE), CALLED]]);
const GAPS = permissions.walkGaps(CALLS, "o", KNOWN);
const READ = { base: "read", scopes: {} } as const;
const WRITE = { base: "none", scopes: { contents: "write" } } as const;

/** One call of each procedure: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  "permissions.checkedCalls": [{ text: CALLER, owner: "o" }, CALLS],
  "permissions.checkedLocalCalls": [{ text: LOCAL_CALLER }, permissions.checkedLocalCalls(LOCAL_CALLER)],
  "permissions.fileKey": [{ file: FILE }, `${FILE.path}@${SHA}`],
  "permissions.gapLine": [{ path: "ci.yml", g: GAPS.gaps[0] }, permissions.gapLine("ci.yml", GAPS.gaps[0]!)],
  "permissions.grantOf": [{ value: "read-all" }, READ],
  "permissions.localCalls": [{ text: LOCAL_CALLER }, permissions.localCalls(LOCAL_CALLER)],
  "permissions.missingPermissions": [{ granted: READ, asked: WRITE }, [{ scope: "contents", asked: "write", granted: "read" }]],
  "permissions.templateCalls": [{ text: CALLER, owner: "o" }, permissions.templateCalls(CALLER, "o")],
  "permissions.walkGaps": [{ calls: CALLS, owner: "o", known: [...KNOWN] }, GAPS],
  "workspace.reportFolders": [{ root: folder, globs: ["packages/*"] }, [join(folder, "packages", "a")]],
};

const MANIFESTS = [conventionsPermissionsManifest, conventionsWorkspaceManifest];
const DECISIONS = { ...unwrapped.homes["@mark1russell7/conventions/permissions"], ...unwrapped.homes["@mark1russell7/conventions/workspace"] };

describe("the generated procedures of the entries of @mark1russell7/conventions", () => {
  it.each(Object.entries(CASES))("conventions.%s gives the value of its function", async (name, [input, value]) => {
    expect(value).toBeDefined();
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("have a case for each procedure", () => {
    const procedures = MANIFESTS.flatMap((manifest) => manifest.procedures);
    expect(procedures.map(({ path }) => path.slice(1).join(".")).sort()).toEqual(Object.keys(CASES).sort());
  });

  it("have a procedure or a decision for each function of the entries", () => {
    const functions = [permissions, workspace].flatMap((entry) => Object.entries(entry).filter(([, value]) => typeof value === "function").map(([name]) => name));
    expect([...MANIFESTS.flatMap((manifest) => manifest.procedures.map(({ name }) => name)), ...Object.keys(DECISIONS)].sort()).toEqual(functions.sort());
    expect(MANIFESTS.flatMap((manifest) => manifest.exempt.map(({ name }) => name)).sort()).toEqual(Object.keys(DECISIONS).sort());
  });

  it("leave the functions of the root to the root: each one is the same function, with a procedure", () => {
    const rooted = Object.entries(unwrapped.homes["@mark1russell7/conventions/workspace"]).filter(([, { kind }]) => kind === "other-entry");
    expect(rooted.length).toBeGreaterThan(0);
    for (const [name] of rooted) {
      expect(workspace[name as "packageFolders"], name).toBe(root[name as "packageFolders"]);
      expect(conventionsManifest.procedures.map((procedure) => procedure.name)).toContain(name);
    }
  });

  it("read no file, except the folders of a repository, which a host root refuses", () => {
    for (const { effects, name } of conventionsPermissionsManifest.procedures) expect(effects, name).toEqual({ reads: [], writes: [] });
    expect(conventionsWorkspaceManifest.procedures[0]).toMatchObject({ effects: { reads: ["fs"], writes: [] }, fsRoot: { refuse: expect.any(String) as string } });
  });

  it("walk the calls of a workflow to its gaps, with only calls", async () => {
    const calls = await call("permissions.checkedCalls", { text: CALLER, owner: "o" });
    const first = await call<{ gaps: unknown[]; needs: { path: string; sha: string }[] }>("permissions.walkGaps", { calls, owner: "o", known: [] });
    expect(first).toEqual({ gaps: [], needs: [FILE] });
    const key = await call("permissions.fileKey", { file: first.needs[0] });
    const { gaps, needs } = await call<{ gaps: { missing: { scope: string }[] }[]; needs: unknown[] }>("permissions.walkGaps", { calls, owner: "o", known: [[key, CALLED]] });
    expect(needs).toEqual([]);
    expect(gaps.flatMap(({ missing }) => missing.map(({ scope }) => scope))).toEqual(["contents", "id-token"]);
  });

  it("ask for no more than the caller grants exactly when no permission is missing", async () => {
    const access = fc.constantFrom("none", "read", "write");
    const grant = fc.record({ base: access, scopes: fc.dictionary(fc.constantFrom("contents", "issues", "pages"), access) });
    await fc.assert(
      fc.asyncProperty(grant, grant, async (granted, asked) => {
        expect(await call("permissions.missingPermissions", { granted, asked })).toEqual(asJson(permissions.missingPermissions(granted, asked)));
        expect(await call("permissions.missingPermissions", { granted, asked: granted })).toEqual([]);
      }),
      { seed: seedOf("conventions: permissions"), numRuns: 100 },
    );
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/conventions, the other entries",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["conventions", "permissions", "templateCalls"], input: { text: "secret-text: 1", owner: "o" }, secret: "secret-text" },
      { path: ["conventions", "permissions", "fileKey"], input: { file: { path: "secret-path" } }, error: "VALIDATION_ERROR", secret: "secret-path" },
    ],
  },
);
