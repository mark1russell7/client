/** The records of the features of a store, next to a catalog that knows some of them. */

import { describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/records.js";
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

  it("do not include a name of the adapter", () => {
    expect(["_datastore_meta", "ix:s-people", "feed:1"].map(isAdapterName)).toEqual([true, true, true]);
    expect(["names", "fix:1"].map(isAdapterName)).toEqual([false, false]);
  });
});
