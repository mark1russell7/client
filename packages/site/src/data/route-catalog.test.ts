import { describe, expect, it } from "vitest";
import { metaOf } from "../lib/seo";
import { allProcedures as procedures } from "./all-procedures";
import { packages } from "./packages";
import { loadRouteCatalog } from "./route-catalog";

const full = { packages, procedures };

describe("the catalog of a route", () => {
  it("gives each procedure the same meta data as the full catalog", async () => {
    expect(procedures.length).toBeGreaterThan(100);
    for (const { key } of procedures) {
      const route = { page: "catalog", rest: key };
      expect(metaOf(route, await loadRouteCatalog(route)), key).toEqual(metaOf(route, full));
    }
  });

  it("gives each package the same meta data as the full catalog", async () => {
    for (const { dir } of packages) {
      const route = { page: "architecture", rest: dir };
      expect(metaOf(route, await loadRouteCatalog(route)), dir).toEqual(metaOf(route, full));
    }
  });

  it("holds only the packages of the namespace of the procedure", async () => {
    const part = await loadRouteCatalog({ page: "catalog", rest: "git.status" });
    expect(part.procedures.map(({ key }) => key)).toContain("git.status");
    expect(part.procedures.length).toBeLessThan(procedures.length / 4);
  });

  it("has no page for an address with no procedure or package", async () => {
    for (const route of [{ page: "catalog", rest: "no.such.procedure" }, { page: "catalog", rest: "git.noSuchProcedure" }, { page: "architecture", rest: "no-such-package" }]) {
      expect(metaOf(route, await loadRouteCatalog(route))).toBeNull();
    }
  });
});
