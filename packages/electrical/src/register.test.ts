import { describe, expect, it } from "vitest";
import { PROCEDURE_REGISTRY, ProcedureRegistry } from "@procedures/client";
import { registeredRoomAddOns } from "@procedures/room-view";
import * as root from "./index.js";

const PATHS = [["electrical","circuits"]];

describe("registration", () => {
  it("registers nothing on an import of the root, and registers the procedures on an import of ./register", async () => {
    for (const path of PATHS) expect(PROCEDURE_REGISTRY.get(path)).toBeUndefined();
    const registry = new ProcedureRegistry();
    root.registerElectricalProcedures(registry);
    for (const path of PATHS) expect(registry.get(path)).toBeDefined();
    expect(registeredRoomAddOns()).toEqual([]);
    await import("./register.js");
    expect(registeredRoomAddOns().map((each) => each.addOn.schema)).toEqual(["electrical/1"]);
    for (const path of PATHS) expect(PROCEDURE_REGISTRY.get(path)).toBeDefined();
  });
});
