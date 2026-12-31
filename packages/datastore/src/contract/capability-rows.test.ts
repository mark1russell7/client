/** The tests of the capability list as the rows of a page. */

import { describe, expect, it } from "vitest";
import { MEMORY_CAPABILITIES } from "../memory/index.js";
import { CAPABILITIES, CAPABILITY_IDS, capabilityLine, capabilityRows, linesWithout, readOnlyList, type CapabilityId } from "./index.js";

const list = MEMORY_CAPABILITIES;

describe("capabilityRows", () => {
  it("gives the lines of the shapes of the store in the order of the list, with their group and title", () => {
    const rows = capabilityRows(list, { shapes: ["table"] });
    expect(rows.map(({ id }) => id)).toEqual(CAPABILITY_IDS.filter((id) => rows.some((row) => row.id === id)));
    expect(rows.find(({ id }) => id === "read-rows" as CapabilityId) ?? rows[0]).toMatchObject({ level: expect.any(String), how: expect.any(String), title: expect.any(String) });
    for (const row of rows) expect(row).toEqual({ id: row.id, group: CAPABILITIES[row.id].group, title: CAPABILITIES[row.id].title, ...list[row.id] });
    const groups = new Set(rows.map(({ group }) => group));
    expect(["key", "file", "document", "graph"].filter((group) => groups.has(group as never))).toEqual([]);
    expect(rows.some(({ id }) => ["event-rows", "time-rows", "type-rows"].includes(id))).toBe(false);
  });

  it("gives a group for its shape only, and no group that the host has no call for", () => {
    const groups = (shapes: Parameters<typeof capabilityRows>[1]["shapes"], without: Parameters<typeof capabilityRows>[1]["without"] = []): ReadonlySet<string> => new Set(capabilityRows(list, { shapes, without }).map(({ group }) => group));
    for (const shape of ["key", "file", "document", "graph"] as const) expect([shape, groups([shape]).has(shape), groups([shape], [shape]).has(shape)]).toEqual([shape, true, false]);
    const shapeRows = (shape: "event" | "time" | "graphql"): readonly string[] => capabilityRows(list, { shapes: [shape] }).map(({ id }) => id).filter((id) => ["event-rows", "time-rows", "type-rows"].includes(id));
    expect([shapeRows("event"), shapeRows("time"), shapeRows("graphql")]).toEqual([["event-rows"], ["time-rows"], ["type-rows"]]);
  });
});

describe("the lines of a host", () => {
  it("gives the level none to each line of a group and to no other line", () => {
    const lines = linesWithout({ native: "The host has no call for it.", feature: "The host has no page for it." });
    expect(Object.keys(lines)).toEqual(CAPABILITY_IDS.filter((id) => ["native", "feature"].includes(CAPABILITIES[id].group)));
    expect(lines["native-read"]).toEqual({ level: "none", how: "The host has no call for it.", evidence: "product" });
    expect(linesWithout({ native: "No." }, "contract")["native-write"].evidence).toBe("contract");
    expect(capabilityLine("core", "The host joins the rows.")).toEqual({ level: "core", how: "The host joins the rows.", evidence: "product" });
  });

  it("gives a list with no write for a store that a host only reads", () => {
    const closed = readOnlyList(list, "The host only reads.");
    const changed = CAPABILITY_IDS.filter((id) => closed[id] !== list[id]);
    const writes = CAPABILITY_IDS.filter((id) => ["write", "transaction", "define"].includes(CAPABILITIES[id].group) || /-(swap|count|grace|guard|ends)$|^native-write$/.test(id));
    expect(changed).toEqual(writes.filter((id) => list[id].level !== "none"));
    expect(changed.length).toBeGreaterThan(5);
    for (const id of changed) expect(closed[id]).toEqual({ level: "none", how: "The host only reads.", evidence: "product" });
    // Each shape has its write lines. The list of the test has no graph, so a list with each level checks them all.
    const all = Object.fromEntries(CAPABILITY_IDS.map((id) => [id, capabilityLine("store", "The store does it.")])) as typeof list;
    expect(CAPABILITY_IDS.filter((id) => readOnlyList(all, "")[id].level === "none")).toEqual(writes);
    // A line with no level stays as it is, so its words tell the cause in the store.
    expect(readOnlyList(closed, "A second host.")).toEqual(closed);
  });
});
