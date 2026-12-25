// The visuals of an app are good records of the catalog of splay, and the rank finds the visual that fits the data.
import { checkCatalog, checkRecordTests, rank, validate } from "@mark1russell7/splay/catalog";
import { describe, expect, it } from "vitest";
import { APP_VISUAL_PLACE, appVisuals, VISUAL_ROWS_MAX } from "./visuals.js";

const VISUALS = appVisuals("/shared/visuals.js");

describe("the visuals of an app", () => {
  it("are a good catalog, and each record passes its own tests", () => {
    expect(checkCatalog(VISUALS)).toMatchObject({ tag: "ok" });
    for (const record of VISUALS) expect(checkRecordTests(record), record.id).toEqual([]);
    expect(VISUALS.map(({ module }) => module)).toEqual(["mountBars", "mountLines", "mountTable"].map((name) => ({ href: "/shared/visuals.js", export: name })));
  });

  it("rank first the visual that fits the shape of the data", () => {
    const best = (shape: string): string | undefined => rank(VISUALS, { shapes: [shape], place: APP_VISUAL_PLACE })[0]?.id;
    expect([best("categories"), best("time-series"), best("table")]).toEqual(["app.bars", "app.lines", "app.table"]);
  });

  it("refuse more rows than the limit", () => {
    const rows = (count: number): unknown => ({ items: Array.from({ length: count }, (_, index) => ({ name: `n${index}`, value: index })) });
    expect(validate(VISUALS, "app.bars", {}, rows(VISUAL_ROWS_MAX))).toEqual([]);
    expect(validate(VISUALS, "app.bars", {}, rows(VISUAL_ROWS_MAX + 1))).not.toEqual([]);
  });
});
