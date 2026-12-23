/**
 * The procedures of each package. The page of the catalog loads them on demand, and they are the
 * same procedures as the catalog of the other pages.
 */

import { describe, it, expect } from "vitest";
import { allProcedures as procedures } from "./all-procedures";
import { countCatalog, namespaceOf } from "../lib/catalog";
import { catalogCounts, findProcedure, loadPackage, loadPackages, packageDirs, packagesOfKey } from "./summaries";

describe("the procedures of each package", () => {
  it("have the counts of the catalog", () => {
    expect(procedures.length).toBeGreaterThan(0);
    expect(catalogCounts).toEqual(countCatalog(procedures));
  });

  it("have the namespace of a key as the first part of its path", () => {
    for (const procedure of procedures) expect(namespaceOf(procedure.key), procedure.key).toBe(procedure.path[0]);
  });

  it("are the procedures of the catalog, in one module for each package", async () => {
    expect(packageDirs).toEqual([...new Set(procedures.map((procedure) => procedure.package))].sort((a, b) => a.localeCompare(b)));
    expect(await loadPackages(packageDirs)).toEqual(procedures);
  });

  it("give each procedure from the packages of its namespace only", async () => {
    for (const procedure of procedures) {
      expect(packagesOfKey(procedure.key), procedure.key).toContain(procedure.package);
      expect(await findProcedure(procedure.key), procedure.key).toEqual(procedure);
    }
  });

  it("give no procedure for a key that no procedure has", async () => {
    expect(await findProcedure("no.such.procedure")).toBeUndefined();
    expect(packagesOfKey("%E0%A4")).toEqual([]);
  });

  it("load each package one time, and a failed load can start again", async () => {
    const dir = packageDirs[0] ?? "";
    expect(loadPackage(dir)).toBe(loadPackage(dir));
    const first = loadPackage("no-such-package");
    await expect(first).rejects.toThrow("no procedures for the package no-such-package");
    const second = loadPackage("no-such-package");
    expect(second).not.toBe(first);
    await expect(second).rejects.toThrow("no-such-package");
  });
});
