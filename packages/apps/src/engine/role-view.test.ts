/** The part of a manifest that one role sees (`role-view.ts`). */

import { describe, expect, it } from "vitest";
import { READING_LIST, STOCK } from "../../test/apps.js";
import { manifestOfRole, roleViewOf } from "./role-view.js";

describe("the view of a role", () => {
  it("has the operations of the grants, and what these operations read and write", () => {
    expect(roleViewOf(READING_LIST, "reader")).toEqual({ role: "reader", operations: new Set(["books.long", "books.by-status"]), reads: new Set(["books"]), writes: new Set() });
    expect(roleViewOf(STOCK, "buyer")).toEqual({ role: "buyer", operations: new Set(["parts.low", "orders.weekly"]), reads: new Set(["parts"]), writes: new Set(["orders"]) });
    expect(roleViewOf(STOCK, "nobody")).toBeUndefined();
  });

  it("gives a manifest with only the shapes, the operations and the grants of the role", () => {
    const seen = manifestOfRole(STOCK, roleViewOf(STOCK, "reader")!);
    expect(seen.operations.map((operation) => operation.name)).toEqual(["parts.low"]);
    expect(seen.shapes.map((shape) => shape.name)).toEqual(["parts", "low-parts"]);
    expect(seen.access).toEqual({ roles: [{ name: "reader" }], grants: [STOCK.access.grants[1]] });
  });

  it("gives a role with no grant no operation and no shape", () => {
    const manifest = { ...STOCK, access: { roles: [...STOCK.access.roles, { name: "guest" }], grants: STOCK.access.grants } };
    const seen = manifestOfRole(manifest, roleViewOf(manifest, "guest")!);
    expect([seen.shapes, seen.operations, seen.access.grants]).toEqual([[], [], []]);
  });
});
