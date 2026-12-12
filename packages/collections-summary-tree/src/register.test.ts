import { describe, expect, it } from "vitest";
import { PROCEDURE_REGISTRY, ProcedureRegistry } from "@procedures/client";
import * as root from "./index.js";

const PATHS = [
  ["collections", "summaryTree", "of"],
  ["collections", "summaryTree", "summary"],
  ["collections", "summaryTree", "toArray"],
];

describe("registration", () => {
  it("registers nothing on an import of the root, and registers the procedures on an import of ./register", async () => {
    for (const path of PATHS) expect(PROCEDURE_REGISTRY.get(path)).toBeUndefined();
    const registry = new ProcedureRegistry();
    root.registerCollectionsSummaryTreeProcedures(registry);
    for (const path of PATHS) expect(registry.get(path)).toBeDefined();
    // The module brings the procedures of the handles
    expect(registry.get(["handle", "list"])).toBeDefined();
    await import("./register.js");
    for (const path of PATHS) expect(PROCEDURE_REGISTRY.get(path)).toBeDefined();
  });
});
