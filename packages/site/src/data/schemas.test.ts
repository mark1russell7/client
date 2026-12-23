/**
 * The split of the procedure data: each page loads the procedures without their schemas, and
 * the page of a procedure loads the schemas of its package.
 */

import { describe, it, expect } from "vitest";
import { allProcedures } from "./all-procedures";
import { procedures } from "./index";
import { loadProcedure } from "./schemas";

/** The packages of the procedures. Each one has its own test, because the first load of a module takes most of the time. */
const packages = [...new Set(procedures.map((procedure) => procedure.package))];

describe("the procedure schemas", () => {
  it("are not in the data of each page", () => {
    expect(procedures.length).toBeGreaterThan(0);
    for (const procedure of procedures) {
      expect(Object.keys(procedure), procedure.key).not.toContain("input");
      expect(Object.keys(procedure), procedure.key).not.toContain("output");
    }
  });

  it("have a description only when the Composer or the page of the MCP tools shows it", () => {
    for (const procedure of procedures) {
      expect(procedure.description !== undefined, procedure.key).toBe(procedure.browser || procedure.mcp);
    }
  });

  it.each(packages)("load for each procedure of %s from the module of its package", async (name) => {
    const own = procedures.filter((procedure) => procedure.package === name);
    const all = await Promise.all(own.map(async (procedure) => ({ procedure, loaded: await loadProcedure(procedure.key) })));
    for (const { procedure, loaded } of all) {
      expect(loaded?.key, procedure.key).toBe(procedure.key);
      expect(loaded?.package, procedure.key).toBe(procedure.package);
      expect(typeof loaded?.input, procedure.key).toBe("object");
      expect(typeof loaded?.output, procedure.key).toBe("object");
    }
  });

  it("hold the start of each description, and the page of a procedure loads all of it", async () => {
    let shortened = 0;
    for (const procedure of allProcedures) {
      expect(procedure.description.length, procedure.key).toBeLessThanOrEqual(120);
      const loaded = await loadProcedure(procedure.key);
      const full = (loaded?.description ?? "").replace(/\s+/g, " ").trim();
      expect(full.startsWith(procedure.description.replace(/…$/, "")), procedure.key).toBe(true);
      if (full !== procedure.description) shortened++;
    }
    // The generated wraps have long descriptions, so the catalog shortens some of them
    expect(shortened, "the procedures with a shortened description").toBeGreaterThan(0);
  });

  it("give undefined for a key that no procedure has", async () => {
    expect(await loadProcedure("no.such.procedure")).toBeUndefined();
  });
});
