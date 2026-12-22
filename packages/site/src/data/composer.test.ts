/**
 * The procedures of the Composer: the procedures of the browser at the start, and each other
 * procedure of the catalog on demand.
 */

import { describe, expect, it } from "vitest";
import { allProcedures as procedures } from "./all-procedures";
import { packages } from "./packages";
import { browserProcedures, categoryOfKey, composerProcedures } from "./composer";

const nameOf = (dir: string): string | undefined => packages.find((pkg) => pkg.dir === dir)?.name;

describe("the procedures of the Composer", () => {
  it("are the procedures of the catalog that run in the browser", () => {
    expect(browserProcedures.length).toBeGreaterThan(0);
    expect(browserProcedures).toEqual(procedures.filter((procedure) => procedure.browser));
    for (const procedure of browserProcedures) expect(composerProcedures.packageName(procedure.key), procedure.key).toBe(nameOf(procedure.package));
  });

  it("have each other procedure of the catalog after a load, with the name of its package", async () => {
    const others = procedures.filter((procedure) => !procedure.browser);
    expect(others.length).toBeGreaterThan(0);
    expect(composerProcedures.state("git.status")).toBe("pending");
    expect(categoryOfKey("git.status")).toBe("other");
    await composerProcedures.load([...others.map((procedure) => procedure.key), "no.such", "%E0%A4"]);
    for (const procedure of others) {
      expect(composerProcedures.get(procedure.key), procedure.key).toEqual(procedure);
      expect(composerProcedures.packageName(procedure.key), procedure.key).toBe(nameOf(procedure.package));
    }
    expect(composerProcedures.state("no.such")).toBe("absent");
    expect(composerProcedures.state("%E0%A4")).toBe("absent");
  });
});
