/**
 * The tests of `@procedures/boundaries`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/boundaries";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { boundariesManifest, boundariesModule } from "./module.js";

const registry = createRegistry(boundariesModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["boundaries", name], input, { registry }), ["boundaries", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

/** A temporary folder for the procedures that read files. */
const folder = mkdtempSync(join(tmpdir(), "procedures-boundaries-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("@procedures/boundaries", () => {
  it("gives the same value as the function of the home", async () => {
    expect(await call("workspaceGlobs", { yaml: "packages:\n  - packages/*\n" })).toEqual(["packages/*"]);
    const packages = [
      { name: "@s/a", dir: "packages/a", private: false, entries: ["^packages/a/dist/index$"], dependencies: ["@s/b"], devOnly: [] },
      { name: "@s/b", dir: "packages/b", private: true, entries: ["^packages/b/dist/index$"], dependencies: [], devOnly: [] },
    ] satisfies home.WorkspacePackage[];
    const rules = home.boundaryRules(packages, { apps: "private" });
    expect(rules.length).toBeGreaterThan(0);
    expect(await call("boundaryRules", { packages, opts: { apps: "private" } })).toEqual(asJson(rules));
    expect(await call("workspaceScopes", { packages })).toEqual(asJson(home.workspaceScopes(packages)));
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.dictionary(fc.constantFrom("a", "b", "c"), fc.constant("^1.0.0")), fc.dictionary(fc.constantFrom("b", "c", "d"), fc.constant("^1.0.0")), async (dependencies, devDependencies) => {
        const manifest = { name: "sample", dependencies, devDependencies };
        expect(await call("declaredDependencies", { manifest })).toEqual(asJson(home.declaredDependencies(manifest)));
        expect(await call("devOnlyDependencies", { manifest })).toEqual(asJson(home.devOnlyDependencies(manifest)));
      }),
      { seed: seedOf("boundaries: generated inputs"), numRuns: 100 },
    );
  });

  it("reads the versions of a lockfile, and names the packages that a policy does not permit without a vet", async () => {
    const yaml = "lockfileVersion: '9.0'\n\npackages:\n\n  '@s/a@1.2.3':\n    resolution: {integrity: sha512-a}\n\n  left@2.0.0:\n    resolution: {integrity: sha512-b}\n";
    const locked = home.lockedVersions(yaml);
    expect(locked.map(({ name, version }) => `${name}@${version}`)).toEqual(["@s/a@1.2.3", "left@2.0.0"]);
    expect(await call("lockedVersions", { yaml })).toEqual(asJson(locked));
    const policy = { space: "strict", guards: { strict: ["review", "pin"], open: ["pin"] }, packages: { "@s/a": "strict", left: "open" } };
    const loose = home.lessStrictPackages(policy, locked);
    expect(loose).toHaveLength(1);
    expect(await call("lessStrictPackages", { policy, locked })).toEqual(asJson(loose));
    const vets = [{ package: "left", version: "2.0.0", integrity: "sha512-b", guards: ["review"] }];
    expect(await call("lessStrictPackages", { policy: { ...policy, vets }, locked })).toEqual(asJson(home.lessStrictPackages({ ...policy, vets }, locked)));
    expect(home.lessStrictPackages({ ...policy, vets }, locked)).not.toEqual(loose);
  });

  it("reads the packages and the rules of a workspace folder", async () => {
    writeFileSync(join(folder, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n");
    writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "root", private: true }));
    for (const [name, dependencies] of [["a", { "@s/b": "workspace:*" }], ["b", {}]] as const) {
      mkdirSync(join(folder, "packages", name, "src"), { recursive: true });
      writeFileSync(join(folder, "packages", name, "package.json"), JSON.stringify({ name: `@s/${name}`, main: "./dist/index.js", dependencies }));
    }
    const packages = await call<home.WorkspacePackage[]>("workspacePackages", { root: folder });
    expect(packages.map(({ name }) => name)).toEqual(["@s/a", "@s/b"]);
    expect(packages).toEqual(asJson(home.workspacePackages(folder)));
    expect(await call("boundaries", { root: folder })).toEqual(asJson(home.boundaries(folder)));
  });

  it("refuses, under a file root, each procedure whose input can name a file outside the root", () => {
    const refused = boundariesModule.procedures.filter((procedure) => (procedure.metadata as { fsRoot?: { refuse?: string } }).fsRoot?.refuse !== undefined);
    expect(refused.map(({ path }) => path.at(-1)).sort()).toEqual(["boundaries", "workspacePackages"]);
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["entryPattern", { dir: "packages/a" }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(boundariesManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...boundariesManifest.procedures, ...boundariesManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure: 16 procedures, 0 exemptions", () => {
    expect(boundariesModule.procedures).toHaveLength(16);
    expect(boundariesManifest.exempt.map(({ name }) => name).sort()).toEqual([]);
    for (const procedure of boundariesManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["boundaries"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { dir: SECRET, target: "./dist/index.js" };
  const PATH = ["boundaries", "entryPattern"];
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives a client span and a server span, with no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    await client.call<unknown, unknown>(pathToMethod(PATH), INPUT);
    await outputValue(await invokePath(PATH, INPUT, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), PATH);

    const all = await capture.spans();
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "boundaries.entryPattern");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("boundaries.entryPattern");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
