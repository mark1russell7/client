/** The records of the features of a store, next to a catalog that knows some of them. */

import { describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/records.js";
import { FEATURE_KINDS } from "../catalog/shapes.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { featureRecords, isAdapterName, type StoreFeature } from "./features.js";

const VIEW: StoreFeature = { kind: "view", stored: "names", text: "AS SELECT 1" };
const withFeatures = (...features: object[]): Catalog => ({ ...CONTRACT_CATALOG, features }) as unknown as Catalog;

describe("the records of the features of a store", () => {
  it("keep the id and the name of a feature that the catalog has", () => {
    const [found] = featureRecords(CONTRACT_CATALOG, "other", [VIEW]);
    expect(found).toEqual({ id: expect.stringMatching(/^fea-/), name: "names", ...VIEW, dialect: "other" });
    const catalog = withFeatures({ ...found, id: "fea-mine000000", name: "All names" });
    expect(featureRecords(catalog, "other", [{ ...VIEW, text: "AS SELECT 2" }])).toEqual([{ ...found, id: "fea-mine000000", name: "All names", text: "AS SELECT 2" }]);
  });

  it("have no table of the catalog, no part of a table that the catalog does not know, and no feature that the catalog dropped", () => {
    const [found] = featureRecords(CONTRACT_CATALOG, "other", [VIEW]);
    const table: StoreFeature = { kind: "table", stored: "s-people", text: "(a int)" };
    const lost: StoreFeature = { kind: "index", stored: "by a", owner: "nothing", text: "(a)" };
    expect(featureRecords(withFeatures({ ...found, dropped: true }), "other", [VIEW, table, lost])).toEqual([]);
  });

  it("have the id of the table or the view that they are a part of, also when the part comes first", () => {
    const index: StoreFeature = { kind: "index", stored: "by a", owner: "kept", text: "(a)" };
    const own: StoreFeature = { ...index, stored: "by age", owner: "s-people" };
    const [kept, first, second] = featureRecords(CONTRACT_CATALOG, "other", [own, index, { kind: "kept-view", stored: "kept", text: "AS SELECT 1 AS a" }]);
    expect([kept!.kind, first!.container, second!.container]).toEqual(["kept-view", kept!.id, "tbl-people0000"]);
  });

  it("have each partition of a partition, at each depth and in each order of the store", () => {
    const partOf = (stored: string, owner: string, text = "FOR VALUES IN (1)"): StoreFeature => ({ kind: "partition", stored, owner, text });
    const table: StoreFeature = { kind: "table", stored: "visits", text: "(day date)" };
    // The way of a table to divide its rows has the name of the table, and it does not take the place of the table.
    const divided = partOf("visits", "visits", "PARTITION BY RANGE (day)");
    const trigger: StoreFeature = { kind: "trigger", stored: "told", owner: "week", event: "AFTER INSERT", text: "EXECUTE FUNCTION tell()" };
    const found = [table, divided, partOf("year", "visits"), partOf("month", "year"), partOf("week", "month"), trigger];
    const records = featureRecords(CONTRACT_CATALOG, "other", found);
    const idOf = (stored: string, kind = "partition"): string => records.find((one) => one.stored === stored && one.kind === kind)!.id;
    expect(records.map(({ stored, container }) => [stored, container])).toEqual([
      ["visits", undefined], ["month", idOf("year")], ["visits", idOf("visits", "table")], ["week", idOf("month")], ["year", idOf("visits", "table")], ["told", idOf("week")],
    ]);
    expect(featureRecords(CONTRACT_CATALOG, "other", [...found].reverse())).toEqual(records);
    expect(featureRecords(CONTRACT_CATALOG, "other", [partOf("a", "b"), partOf("b", "a")])).toEqual([]);
  });

  it("come in the order of the list of kinds", () => {
    const found = FEATURE_KINDS.map((kind): StoreFeature => ({ kind, stored: `a ${kind}`, text: "" }));
    expect(featureRecords(CONTRACT_CATALOG, "other", [...found].reverse()).map(({ kind }) => kind)).toEqual(FEATURE_KINDS);
  });

  it("do not include a name of the adapter", () => {
    expect(["_datastore_meta", "ix:s-people", "feed:1"].map(isAdapterName)).toEqual([true, true, true]);
    expect(["names", "fix:1"].map(isAdapterName)).toEqual([false, false]);
  });
});
