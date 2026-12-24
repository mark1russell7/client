/**
 * The tests of the generated procedures of the entry `@mark1russell7/package-id/lockfile`: the closure of the packages
 * of a pnpm lockfile, and its change between two lockfiles. A map goes through JSON as a list of its entries.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as lockfile from "@mark1russell7/package-id/lockfile";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { packageIdLockfileManifest, packageIdModule } from "./module.js";

const registry = createRegistry(packageIdModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["packageId", "lockfile", name];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The JSON form of a value of the home: a map is the list of its entries, and a set is the list of its items. */
const asJson = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value ?? null, (_key, item: unknown) => (item instanceof Map || item instanceof Set ? [...(item as Iterable<unknown>)] : item))) as unknown;

/** This function gives the text of a small lockfile: the importer `app` links `lib`, and `lib` needs `ws` in a version. */
const lockText = (ws: string): string => `lockfileVersion: '9.0'

settings:
  autoInstallPeers: true

importers:

  app:
    dependencies:
      lib:
        specifier: workspace:*
        version: link:../lib

  lib:
    dependencies:
      ws:
        specifier: ^8.0.0
        version: ${ws}

  other:
    dependencies:
      ms:
        specifier: ^2.1.0
        version: 2.1.3

packages:

  ms@2.1.3:
    resolution: {integrity: sha512-ms}

  ws@${ws}:
    resolution: {integrity: sha512-ws-${ws}}

snapshots:

  ms@2.1.3: {}

  ws@${ws}: {}
`;
const BEFORE = lockfile.parsePnpmLock(lockText("8.18.0"));
const AFTER = lockfile.parsePnpmLock(lockText("8.19.0"));
const CHANGE = lockfile.closureChange(BEFORE, AFTER, ["app"]);

/** One call of each procedure: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  closureChange: [{ before: asJson(BEFORE), after: asJson(AFTER), roots: ["app"] }, CHANGE],
  closureChanged: [{ change: CHANGE }, lockfile.closureChanged(CHANGE)],
  dependencyKey: [{ name: "ws", ref: "8.18.0" }, lockfile.dependencyKey("ws", "8.18.0")],
  lockClosure: [{ lock: asJson(BEFORE), roots: ["app"] }, lockfile.lockClosure(BEFORE, ["app"])],
  lockPurl: [{ key: "@scope/a@1.2.3(ws@8.18.0)" }, lockfile.lockPurl("@scope/a@1.2.3(ws@8.18.0)")],
  packageKey: [{ key: "ws@8.18.0(bufferutil@4.0.8)" }, lockfile.packageKey("ws@8.18.0(bufferutil@4.0.8)")],
  parsePnpmLock: [{ text: lockText("8.18.0") }, BEFORE],
};

describe("the generated procedures packageId.lockfile.*", () => {
  it.each(Object.entries(CASES))("packageId.lockfile.%s gives the value of its function", async (name, [input, value]) => {
    expect(value).toBeDefined();
    expect(asJson(await call(name, input))).toEqual(asJson(value));
  });

  it("have a case for each procedure, no exemption and no effect", () => {
    const functions = Object.entries(lockfile).filter(([, value]) => typeof value === "function").map(([name]) => name);
    expect(Object.keys(CASES).sort()).toEqual(functions.sort());
    expect(packageIdLockfileManifest.procedures.map(({ name }) => name).sort()).toEqual(functions.sort());
    expect(packageIdLockfileManifest.exempt).toEqual([]);
    for (const procedure of packageIdLockfileManifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
  });

  it("find the change of a package from two texts, with only calls, and no change for an importer that does not reach it", async () => {
    const before = await call("parsePnpmLock", { text: lockText("8.18.0") });
    const after = await call("parsePnpmLock", { text: lockText("8.19.0") });
    const change = await call<lockfile.ClosureChange>("closureChange", { before, after, roots: ["app"] });
    expect(change.packages.map(({ purl, kind }) => `${kind} ${purl}`).sort()).toEqual(["added pkg:npm/ws@8.19.0", "removed pkg:npm/ws@8.18.0"]);
    expect(await call("closureChanged", { change })).toBe(true);
    const other = await call<lockfile.ClosureChange>("closureChange", { before, after, roots: ["other"] });
    expect(await call("closureChanged", { change: other })).toBe(false);
  });

  it("give the value of the home for generated keys", async () => {
    const word = fc.stringMatching(/^[a-z][a-z0-9-]{0,8}$/);
    const version = fc.tuple(fc.nat(20), fc.nat(20), fc.nat(20)).map((parts) => parts.join("."));
    await fc.assert(
      fc.asyncProperty(word, version, word, version, async (name, ref, peer, peerRef) => {
        const key = `${name}@${ref}(${peer}@${peerRef})`;
        expect(await call("packageKey", { key })).toBe(`${name}@${ref}`);
        expect(await call("lockPurl", { key })).toBe(lockfile.lockPurl(key));
        expect(await call("dependencyKey", { name, ref })).toEqual(asJson(lockfile.dependencyKey(name, ref)));
      }),
      { seed: seedOf("package-id: lockfile keys"), numRuns: 100 },
    );
  });

  it("refuse an input that does not match the schema, and a text of another lockfile version", async () => {
    await expect(call("lockClosure", { lock: asJson(BEFORE), roots: "app" })).rejects.toThrow(/roots/);
    await expect(call("parsePnpmLock", { text: "lockfileVersion: '1.0'\n" })).rejects.toThrow();
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/package-id, the entry lockfile",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["packageId", "lockfile", "packageKey"], input: { key: "secret-package@1.0.0" }, secret: "secret-package" },
      { path: ["packageId", "lockfile", "lockClosure"], input: { lock: asJson(BEFORE), roots: "secret-root" }, error: "VALIDATION_ERROR", secret: "secret-root" },
    ],
  },
);
