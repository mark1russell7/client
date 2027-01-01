/**
 * The tests of `files.findEntriesReport`, the hand-written procedure. It gives the entries of the home and each path
 * that the walk left out. A property test compares the two lists with the callback of the home. The telemetry suite
 * reads the span and the metric of a call.
 */

import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as home from "@mark1russell7/files";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { filesModule } from "./module.js";

interface Report {
  readonly entries: readonly { readonly path: string; readonly kind: string }[];
  readonly leftOut: readonly { readonly path: string; readonly reason: string; readonly kind: string | null; readonly code?: string }[];
}

const PATH = ["files", "findEntriesReport"];
const registry = createRegistry(filesModule);
const report = async (input: unknown): Promise<Report> => (await outputValue(await invokePath(PATH, input, { registry }), PATH)) as Report;

const folder = mkdtempSync(join(tmpdir(), "files-report-"));
const at = (...parts: string[]): string => join(folder, ...parts);

beforeAll(() => {
  for (const one of ["src/gen", "node_modules/a", "shut"]) mkdirSync(at(one), { recursive: true });
  for (const one of ["src/a.ts", "src/.b.ts", "src/gen/c.ts", "node_modules/a/i.js", "shut/d.ts"]) writeFileSync(at(one), "");
  symlinkSync(at("src"), at("link"));
});

afterAll(() => {
  chmodSync(at("shut"), 0o700);
  rmSync(folder, { recursive: true, force: true });
});

describe("files.findEntriesReport", () => {
  it("gives the entries and each path that the walk left out, with its reason", async () => {
    const { entries, leftOut } = await report({ root: folder, include: ["**/*.ts", "none.txt"], ignore: ["src/gen/**"] });
    expect(entries).toEqual(["shut/d.ts", "src/.b.ts", "src/a.ts"].map((path) => ({ path: at(path), kind: "file" })));
    expect(leftOut).toEqual([
      { path: at("link"), reason: "link", kind: "symlink" },
      { path: at("node_modules"), reason: "skipped", kind: "directory" },
      { path: at("none.txt"), reason: "missing", kind: null },
      { path: at("src", "gen"), reason: "ignored", kind: "directory" },
    ]);
  });

  // The root user reads each folder, and Windows has no such mode
  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("gives the entries that it can read, and the code of a folder that it cannot", async () => {
    chmodSync(at("shut"), 0);
    try {
      const { entries, leftOut } = await report({ root: folder, include: ["{src,shut}/*.ts"] });
      expect(entries.map(({ path }) => path)).toEqual([at("src", ".b.ts"), at("src", "a.ts")]);
      expect(leftOut).toContainEqual({ path: at("shut"), reason: "unreadable", kind: "directory", code: "EACCES" });
      await expect(home.findEntriesAsync({ root: folder, include: ["shut/*.ts"] })).rejects.toMatchObject({ code: "EACCES" });
    } finally {
      chmodSync(at("shut"), 0o700);
    }
  });

  it("gives the two lists of the home for generated options", async () => {
    const patterns = fc.uniqueArray(fc.constantFrom("**/*", "*", "src/**", "**/*.ts", "link/*", "node_modules/**", "src/a.ts", "none"), { maxLength: 3 });
    const names = fc.option(fc.subarray(["node_modules", "gen", "src"]), { nil: undefined });
    await fc.assert(
      fc.asyncProperty(patterns, patterns, names, fc.boolean(), async (include, ignore, skip, dot) => {
        const options = { root: folder, include, ignore, dot, ...(skip && { skip }) };
        const leftOut: home.LeftOut[] = [];
        const entries = home.findEntries({ ...options, onLeftOut: (one) => leftOut.push(one) });
        expect(await report(options)).toEqual({ entries, leftOut });
      }),
      { seed: seedOf("files: entries report"), numRuns: 100 },
    );
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "files.findEntriesReport",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: PATH, input: { root: folder, include: ["secret-name"] }, secret: "secret-name" },
      { path: PATH, input: { root: folder, include: "secret-name" }, error: "VALIDATION_ERROR", secret: "secret-name" },
    ],
  },
);
