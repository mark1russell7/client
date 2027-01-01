/**
 * The tests of the list of the procedure families. A family names the procedures of other packages, so the drift test
 * compares the list with the modules of those packages.
 */

import { createRegistry, describeRegistry, type ProcedureModule } from "@procedures/client";
import { datastoreModule } from "@procedures/datastore";
import { pagesModule } from "@procedures/pages";
import { workflowModule } from "@procedures/workflow";
import { describe, expect, it } from "vitest";
import { APP_FAMILIES, APP_RIGHTS, readRights, rightOfProcedure, servedFamilies, WAITING_FAMILIES } from "./families.js";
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
    ["datastore.catalog.fromRows", "tables.read"],
    ["datastore.catalog.fromSchemas", "tables.read"],
    ["datastore.catalog.fromText", "tables.read"],
    ["datastore.catalog.needs", "tables.read"],
    ["datastore.catalog.part", "tables.read"],
    ["datastore.catalog.tables", "tables.read"],
    ["datastore.fault.list", "tables.read"],
    ["datastore.access.check", "tables.read"],
    ["datastore.access.name", "tables.read"],
    ["datastore.access.reach", "tables.read"],
    ["datastore.document.toNames", "tables.read"],
    ["datastore.document.toStored", "tables.read"],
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
    ["datastore.data.stream", "tables.read"],
    ["datastore.data.write", "tables.write"],
    ["datastore.data.writeMany", "tables.write"],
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
    ["datastore.key.scan", "tables.read"],
    ["datastore.key.set", "tables.write"],
    ["datastore.key.add", "tables.write"],
    ["datastore.bucket.read", "tables.read"],
    ["datastore.bucket.versions", "tables.read"],
    ["datastore.bucket.put", "tables.write"],
    ["datastore.bucket.delete", "tables.write"],
    ["datastore.bucket.restore", "tables.write"],
    ["datastore.bucket.sweep", "tables.write"],
    ["datastore.entries.save", "tables.write"],
    ["datastore.entries.delete", "tables.write"],
    ["datastore.graphql.schema", "tables.read"],
    ["datastore.graphql.query", "tables.read"],
    ["datastore.graphql.mutate", "tables.write"],
    ["datastore.store.change", "tables.manage"],
    ["datastore.feature.list", "tables.read"],
    ["datastore.native.read", "tables.manage"],
    ["datastore.native.write", "tables.manage"],
    ["datastore.store.import", "tables.manage"],
    ["datastore.store.drift", "tables.manage"],
    ["datastore.migration.plan", "tables.manage"],
    ["datastore.migration.run", "tables.manage"],
    ["datastore.search", "tables.read"],
  ])("gives %s the right %s", (procedure, right) => {
    expect(rightOfProcedure(procedure)).toBe(right);
  });

  it.each([
    ["pages", pagesModule],
    ["apps", appsModule],
  ])("names each procedure of the package of the family %s, and no other one", (family, module) => {
    expect([...namesOf(family)].sort()).toEqual(keysOf(module).sort());
  });

  it("names each procedure of @procedures/workflow, and those that the host makes for its saved workflows", () => {
    const host = ["workflows.list", "workflows.read", "workflows.readRun", "workflows.save", "workflows.remove", "workflows.run"];
    expect([...namesOf("workflows")].sort()).toEqual([...keysOf(workflowModule), ...host].sort());
  });

  it("gives a right that only reads to no procedure whose package declares a write", () => {
    const procedures = [datastoreModule, pagesModule, workflowModule, appsModule].flatMap((module) => module.procedures);
    const writers = procedures.filter((procedure) => (procedure.metadata.effects?.writes ?? []).length > 0).map((procedure) => procedure.path.join("."));
    expect(writers).toContain("pages.change");
    for (const name of writers) expect(readRights([rightOfProcedure(name)!])).toEqual([]);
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
    for (const procedure of workflows.procedures.filter((one) => one.name.startsWith("workflow."))) {
      expect(procedure.served).toBe(true);
      expect(procedure.description).not.toBe("");
      expect(procedure.input).toMatchObject({ type: "object" });
      expect(procedure.output).toBeTypeOf("object");
    }
    expect(families[0]!.procedures[1]).toEqual({ name: "datastore.rows", right: "tables.read", served: false });
  });
});
