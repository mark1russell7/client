/**
 * The tests of the list of the procedure families. A family names the procedures of other packages, so the drift test
 * compares the list with the modules of those packages.
 */

import { createRegistry, describeRegistry, type ProcedureModule } from "@procedures/client";
import { datastoreModule } from "@procedures/datastore";
import { pagesModule } from "@procedures/pages";
import { workflowModule } from "@procedures/workflow";
import { describe, expect, it } from "vitest";
import { APP_FAMILIES, APP_RIGHTS, rightOfProcedure, servedFamilies, WAITING_FAMILIES } from "./families.js";
import { appsModule } from "./module.js";
import { OPERATION_PATTERN } from "./schema.js";

const namesOf = (family: string): string[] => APP_FAMILIES.find((one) => one.name === family)!.procedures.map((procedure) => procedure.name);
const keysOf = (module: ProcedureModule): string[] => module.procedures.map((procedure) => procedure.path.join("."));

describe("APP_FAMILIES", () => {
  it("gives each procedure one time, with a right of its own family", () => {
    const names = APP_FAMILIES.flatMap((family) => family.procedures.map((procedure) => procedure.name));
    expect(new Set(names).size).toBe(names.length);
    for (const family of APP_FAMILIES) {
      for (const { name, right } of family.procedures) {
        expect(right.startsWith(`${family.name}.`)).toBe(true);
        expect(right).toMatch(new RegExp(OPERATION_PATTERN));
        expect(rightOfProcedure(name)).toBe(right);
      }
    }
  });

  it("gives the known rights, and no right of a family that waits", () => {
    expect(APP_RIGHTS).toEqual(["tables.read", "tables.write", "tables.manage", "workflows.read", "workflows.write", "pages.read", "pages.write", "apps.read"]);
    for (const name of WAITING_FAMILIES) expect(APP_FAMILIES.some((family) => family.name === name)).toBe(false);
  });

  it.each([
    ["pages.read", "pages.read"],
    ["pages.draw", "pages.read"],
    ["pages.change", "pages.write"],
    ["charts.check", "pages.read"],
    ["charts.propose", "pages.read"],
    ["datastore.capabilities", "tables.read"],
    ["datastore.catalog.change", "tables.read"],
    ["datastore.catalog.fromGraphql", "tables.read"],
    ["datastore.catalog.fromSchemas", "tables.read"],
    ["datastore.catalog.fromText", "tables.read"],
    ["datastore.catalog.needs", "tables.read"],
    ["datastore.catalog.toSchemas", "tables.read"],
    ["datastore.catalog.toText", "tables.read"],
    ["datastore.file.list", "tables.read"],
    ["datastore.file.read", "tables.read"],
    ["datastore.query.bind", "tables.read"],
    ["datastore.query.name", "tables.read"],
    ["datastore.query.expand", "tables.read"],
    ["datastore.explain", "tables.read"],
    ["datastore.data.get", "tables.read"],
    ["datastore.data.list", "tables.read"],
    ["datastore.data.write", "tables.write"],
    ["datastore.data.patch", "tables.write"],
    ["datastore.data.delete", "tables.write"],
    ["datastore.data.transact", "tables.write"],
    ["datastore.document.indexes", "tables.read"],
    ["datastore.document.map", "tables.read"],
    ["datastore.document.query", "tables.read"],
    ["datastore.document.search", "tables.read"],
    ["datastore.document.span", "tables.read"],
    ["datastore.document.unmap", "tables.read"],
    ["datastore.graph.get", "tables.read"],
    ["datastore.graph.list", "tables.read"],
    ["datastore.graph.find", "tables.read"],
    ["datastore.graph.indexes", "tables.read"],
    ["datastore.graph.set", "tables.write"],
    ["datastore.graph.delete", "tables.write"],
    ["datastore.graphql.schema", "tables.read"],
    ["datastore.graphql.query", "tables.read"],
    ["datastore.graphql.mutate", "tables.write"],
    ["datastore.store.change", "tables.manage"],
    ["datastore.store.import", "tables.manage"],
    ["datastore.store.drift", "tables.manage"],
    ["datastore.migration.plan", "tables.manage"],
    ["datastore.migration.run", "tables.manage"],
    ["datastore.search", "tables.read"],
  ])("gives %s the right %s", (procedure, right) => {
    expect(rightOfProcedure(procedure)).toBe(right);
  });

  it.each([
    ["workflows", workflowModule],
    ["pages", pagesModule],
    ["apps", appsModule],
  ])("names each procedure of the package of the family %s, and no other one", (family, module) => {
    expect([...namesOf(family)].sort()).toEqual(keysOf(module).sort());
  });

  it("names each procedure of @procedures/datastore. The host makes the other procedures of the tables", () => {
    expect(namesOf("tables")).toEqual(expect.arrayContaining(keysOf(datastoreModule)));
  });
});

describe("servedFamilies", () => {
  it("gives the description and the schemas of a procedure that the host has, and only served: false for the others", () => {
    const families = servedFamilies(describeRegistry(createRegistry(workflowModule)).procedures);
    expect(families.map((family) => family.name)).toEqual(APP_FAMILIES.map((family) => family.name));
    const workflows = families.find((family) => family.name === "workflows")!;
    for (const procedure of workflows.procedures) {
      expect(procedure.served).toBe(true);
      expect(procedure.description).not.toBe("");
      expect(procedure.input).toMatchObject({ type: "object" });
      expect(procedure.output).toBeTypeOf("object");
    }
    expect(families[0]!.procedures[1]).toEqual({ name: "datastore.rows", right: "tables.read", served: false });
  });
});
