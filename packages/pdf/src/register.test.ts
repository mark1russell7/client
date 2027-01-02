import { describe, expect, it } from "vitest";
import { PROCEDURE_REGISTRY, ProcedureRegistry } from "@procedures/client";
import * as root from "./index.js";

describe("registration", () => {
  it("registers nothing on an import of the root, and registers each procedure on an import of ./register", async () => {
    expect(PROCEDURE_REGISTRY.get(["pdf", "render"])).toBeUndefined();
    expect(PROCEDURE_REGISTRY.get(["pdf", "join"])).toBeUndefined();
    expect(PROCEDURE_REGISTRY.get(["pdf", "pages"])).toBeUndefined();
    const registry = new ProcedureRegistry();
    root.registerPdfProcedures(registry);
    expect(registry.get(["pdf", "render"])).toBeDefined();
    expect(registry.get(["pdf", "join"])).toBeDefined();
    expect(registry.get(["pdf", "pages"])).toBeDefined();
    await import("./register.js");
    expect(PROCEDURE_REGISTRY.get(["pdf", "render"])).toBeDefined();
    expect(PROCEDURE_REGISTRY.get(["pdf", "join"])).toBeDefined();
    expect(PROCEDURE_REGISTRY.get(["pdf", "pages"])).toBeDefined();
  });

  it("gives the module of the shell with the module of the package", () => {
    expect(root.pdfModule.procedures.map((procedure) => procedure.path.join("."))).toEqual(["pdf.render", "pdf.join", "pdf.pages"]);
    expect(root.pdfModule.requires?.map((module) => module.name)).toContain("@procedures/shell");
  });
});
