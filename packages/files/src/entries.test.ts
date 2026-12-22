/**
 * The gate of the other entries of `@mark1russell7/files`. The file `wrap.json` wraps the root entry only.
 *
 * - The root exports each function of `/glob`, `/ignore`, `/mode` and `/url-path`, so the root wrap covers them.
 * - The generator gives a procedure for each function of `/archive` that takes and gives bytes, with the codec
 *   `typed-array`. `streamZipEntry` streams its result, so it has no procedure. The list `archive.unwrapped.json` has
 *   one decision for each function with no procedure, with the rules of `wraps.unwrapped.json`.
 *
 * The gate fails when the home adds an entry or a function, when a function of `/archive` loses its procedure, or
 * when a decision of `archive.unwrapped.json` is stale.
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import * as root from "@mark1russell7/files";
import * as archive from "@mark1russell7/files/archive";
import * as glob from "@mark1russell7/files/glob";
import * as ignore from "@mark1russell7/files/ignore";
import * as mode from "@mark1russell7/files/mode";
import * as urlPath from "@mark1russell7/files/url-path";
import { coverageKey, parseUnwrapped, unwrappedProblems, wrapManifest, type UnwrappedList } from "@procedures/compiler/wraps";
import { filesManifest } from "./module.js";

/** The entries of the home whose functions the root also exports. */
const IN_ROOT: Readonly<Record<string, object>> = { "./glob": glob, "./ignore": ignore, "./mode": mode, "./url-path": urlPath };

const fileOf = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const readJson = (file: string): Record<string, unknown> => JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;

const functionsOf = (entry: object): [string, unknown][] => Object.entries(entry).filter(([, value]) => typeof value === "function");

/** The functions of `/archive` that have a procedure: each takes or gives bytes, with the codec `typed-array`. */
const ARCHIVE_PROCEDURES = ["crc32", "listZipEntries", "readZipEntries", "writeZipEntries"];

const wrap = { home: "@mark1russell7/files", entry: "./archive", namespace: ["files", "archive"], manifest: "src/manifest.ts" };
const archiveManifest = wrapManifest({ dir: fileOf("../"), wrap, packageJson: readJson(fileOf("../package.json")) });

/** The decisions of `/archive`. The kinds come from the list of the repository. */
const decisions: UnwrappedList = {
  kinds: (readJson(fileOf("../../../wraps.kinds.json")) as unknown as { unwrapped: UnwrappedList["kinds"] }).unwrapped,
  homes: parseUnwrapped(readFileSync(fileOf("../archive.unwrapped.json"), "utf8")).homes,
};

const problemsOf = (list: UnwrappedList): string[] =>
  unwrappedProblems(list, [{ dir: "packages/files", key: coverageKey(wrap), exempt: archiveManifest.exempt }], false, {
    file: "archive.unwrapped.json",
  });

describe("the other entries of @mark1russell7/files", () => {
  it("knows each entry of the home", () => {
    const home = createRequire(import.meta.url).resolve("@mark1russell7/files/package.json");
    const entries = Object.keys(readJson(home)["exports"] as object).filter((entry) => entry !== "./package.json");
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

  it("gives a procedure for each function of /archive with bytes, and names each other function", () => {
    expect(archiveManifest.procedures.map(({ name }) => name)).toEqual(ARCHIVE_PROCEDURES);
    expect(archiveManifest.exempt.map(({ name }) => name)).toEqual(["streamZipEntry"]);
    const classes = new Set<string>(archiveManifest.others.classes);
    const functions = functionsOf(archive)
      .map(([name]) => name)
      .filter((name) => !classes.has(name));
    const named = [...archiveManifest.procedures, ...archiveManifest.exempt].map(({ name }) => name);
    expect(named.sort()).toEqual(functions.sort());
  });

  it("has a decision for each function of /archive", () => {
    expect(problemsOf(decisions)).toEqual([]);
  });

  it("fails for a function with no decision, and for a stale decision", () => {
    const key = coverageKey(wrap);
    const { streamZipEntry, ...rest } = decisions.homes[key]!;
    expect(streamZipEntry).toBeDefined();
    // crc32 has a procedure, so a decision for it is stale.
    const list: UnwrappedList = { kinds: decisions.kinds, homes: { [key]: { ...rest, crc32: streamZipEntry! } } };
    expect(problemsOf(list)).toEqual([
      expect.stringContaining("exports streamZipEntry with no procedure"),
      expect.stringContaining("crc32 is stale"),
    ]);
  });
});
