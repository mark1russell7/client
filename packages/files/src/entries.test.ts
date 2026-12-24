/**
 * The tests of the other entries of `@mark1russell7/files`.
 *
 * - The root exports each function of `/glob`, `/ignore`, `/mode` and `/url-path`, so the root wrap covers them.
 * - The generated procedures `files.archive.*` give the values of the functions of `/archive`, through JSON. The bytes
 *   are lists of integers. `streamZipEntry` streams its result, so it has a decision in `wraps.unwrapped.json`.
 */

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as root from "@mark1russell7/files";
import * as archive from "@mark1russell7/files/archive";
import * as glob from "@mark1russell7/files/glob";
import * as ignore from "@mark1russell7/files/ignore";
import * as mode from "@mark1russell7/files/mode";
import * as urlPath from "@mark1russell7/files/url-path";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import unwrapped from "../wraps.unwrapped.json" with { type: "json" };
import { filesArchiveManifest, filesManifest, filesModule } from "./module.js";

/** The entries of the home whose functions the root also exports. */
const IN_ROOT: Readonly<Record<string, object>> = { "./glob": glob, "./ignore": ignore, "./mode": mode, "./url-path": urlPath };

const functionsOf = (entry: object): [string, unknown][] => Object.entries(entry).filter(([, value]) => typeof value === "function");

const registry = createRegistry(filesModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["files", "archive", name];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with a list of integers for bytes. */
const asJson = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value ?? null, (_, one: unknown) => (one instanceof Uint8Array ? [...one] : one))) as unknown;

const TIME = "2026-01-02T03:04:06.000Z";
const TEXT = new TextEncoder().encode("one two one two one two");
const ZIP = archive.writeZipEntries([
  { name: "a/b.txt", bytes: TEXT, modified: new Date(TIME) },
  { name: "c.bin", bytes: Uint8Array.of(0, 255), method: 0 },
]);
const bytes = [...ZIP];

/** One call of each procedure: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  crc32: [{ bytes: [...new TextEncoder().encode("123456789")] }, 0xcbf43926],
  listZipEntries: [{ bytes }, archive.listZipEntries(ZIP)],
  readZipEntries: [{ bytes }, archive.readZipEntries(ZIP)],
  writeZipEntries: [
    {
      entries: [
        { name: "a/b.txt", bytes: [...TEXT], modified: TIME },
        { name: "c.bin", bytes: [0, 255], method: 0 },
      ],
    },
    ZIP,
  ],
};

describe("the entries of @mark1russell7/files that the root covers", () => {
  it("knows each entry of the home", () => {
    const home = createRequire(import.meta.url).resolve("@mark1russell7/files/package.json");
    const { exports } = JSON.parse(readFileSync(home, "utf8")) as { exports: object };
    const entries = Object.keys(exports).filter((entry) => entry !== "./package.json");
    expect(entries.sort()).toEqual([".", "./archive", ...Object.keys(IN_ROOT)].sort());
  });

  it("covers each function of the entries in the root with the root wrap", () => {
    const rootFunctions = new Map(functionsOf(root));
    const named = new Set([...filesManifest.procedures, ...filesManifest.exempt].map(({ name }) => name));
    for (const [entry, exports] of Object.entries(IN_ROOT)) {
      for (const [name, value] of functionsOf(exports)) {
        expect(rootFunctions.get(name), `${entry} ${name}`).toBe(value);
        expect(named.has(name), `${entry} ${name}`).toBe(true);
      }
    }
    const procedures = filesManifest.procedures.map(({ name }) => name);
    for (const [name] of functionsOf(urlPath)) expect(procedures).toContain(name);
  });
});

describe("the generated procedures files.archive.*", () => {
  it.each(Object.entries(CASES))("files.archive.%s gives the value of its function", async (name, [input, value]) => {
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("have a case for each procedure, and each procedure has no effect", () => {
    expect(filesArchiveManifest.procedures.map(({ name }) => name).sort()).toEqual(Object.keys(CASES).sort());
    for (const { effects } of filesArchiveManifest.procedures) expect(effects).toEqual({ reads: [], writes: [] });
  });

  it("have a procedure or a decision for each function of the entry", () => {
    const decided = Object.keys(unwrapped.homes["@mark1russell7/files/archive"]);
    expect(filesArchiveManifest.exempt.map(({ name }) => name)).toEqual(decided);
    const functions = functionsOf(archive).map(([name]) => name).filter((name) => !filesArchiveManifest.others.classes.includes(name));
    expect([...filesArchiveManifest.procedures.map(({ name }) => name), ...decided].sort()).toEqual(functions.sort());
  });

  it("read back the files that they write, with only calls", async () => {
    const file = fc.record({ name: fc.stringMatching(/^[a-z]{1,8}$/), bytes: fc.array(fc.nat(255), { maxLength: 40 }), method: fc.constantFrom(0, 8) });
    await fc.assert(
      fc.asyncProperty(fc.uniqueArray(file, { selector: ({ name }) => name, maxLength: 4 }), async (entries) => {
        const zip = await call<number[]>("writeZipEntries", { entries });
        const read = await call<{ ok: boolean; entries: { name: string; bytes: number[] }[] }>("readZipEntries", { bytes: zip });
        expect(read.ok).toBe(true);
        expect(read.entries.map(({ name, bytes: data }) => ({ name, bytes: data }))).toEqual(entries.map(({ name, bytes: data }) => ({ name, bytes: data })));
      }),
      { seed: seedOf("files: archive round trip"), numRuns: 100 },
    );
  });

  it("give the typed error of bytes that are no archive, and of an entry over its limit", async () => {
    expect(await call("readZipEntries", { bytes: [1, 2, 3] })).toMatchObject({ ok: false, error: { kind: "not-zip" } });
    expect(await call("readZipEntries", { bytes, limits: { entryBytes: 4 } })).toMatchObject({ ok: false, error: { kind: "limit", entry: "a/b.txt" } });
    await expect(call("crc32", { bytes: [256] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/files, the entry /archive",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["files", "archive", "writeZipEntries"], input: { entries: [{ name: "secret-name", bytes: [1] }] }, secret: "secret-name" },
      { path: ["files", "archive", "crc32"], input: { bytes: [7654321] }, error: "VALIDATION_ERROR", secret: "7654321" },
    ],
  },
);
