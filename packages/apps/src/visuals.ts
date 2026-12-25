/**
 * The visuals of an app, as component records of the catalog of splay (`@mark1russell7/splay/catalog`).
 *
 * - A builder lists the records, ranked by the fit of each one to the data of a table or a view (`rank` of splay).
 * - A record names the shape of its data. A binding of the page document of the app fills the shape.
 * - The host gives the address of the module that mounts the visuals. The module has the exports `mountBars`, `mountLines` and `mountTable`.
 * - The records are data with no function, so a host, a person and an agent read the same list.
 */

import type { ComponentRecord, Fixture } from "@mark1russell7/splay/catalog";

/** The place of the records in a catalog: the visuals of an app. */
export const APP_VISUAL_PLACE = "app";

/** The most rows of one visual. A chart with more rows is not legible. */
export const VISUAL_ROWS_MAX = 500;

const PROPS = { type: "object", properties: { title: { type: "string", maxLength: 120 } }, additionalProperties: false } as const;

type Part = Pick<ComponentRecord, "id" | "kind" | "title" | "hint" | "icon" | "accepts" | "fits"> & { readonly mount: string; readonly sample: Fixture };

const PARTS: readonly Part[] = [
  {
    id: "app.bars",
    kind: "chart",
    title: "Bar chart",
    hint: "One bar for each name, as high as its value",
    mount: "mountBars",
    icon: ["M5 20V10M12 20V4M19 20v-7"],
    accepts: [{ shape: "categories", min: 1, max: VISUAL_ROWS_MAX }],
    fits: [{ words: ["bar", "bars", "total", "totals", "sum", "count", "by", "per", "group"], weight: 2 }],
    sample: { props: {}, rows: { items: [{ name: "Bolt", value: 10 }, { name: "Nut", value: 3 }] } },
  },
  {
    id: "app.lines",
    kind: "chart",
    title: "Line chart",
    hint: "A line of values over time",
    mount: "mountLines",
    icon: ["M4 18l5-6 4 3 7-9"],
    accepts: [{ shape: "time-series", min: 2, max: VISUAL_ROWS_MAX }],
    fits: [{ words: ["line", "time", "day", "days", "month", "trend", "over"], weight: 2 }],
    sample: { props: {}, rows: { points: [{ time: "2026-12-01", value: 4 }, { time: "2026-12-02", value: 6 }] } },
  },
  {
    id: "app.table",
    kind: "table",
    title: "Table",
    hint: "The rows with each of their columns",
    mount: "mountTable",
    icon: ["M4 5h16v14H4zM4 10h16M4 15h16M10 5v14"],
    accepts: [{ shape: "table", max: VISUAL_ROWS_MAX }],
    fits: [{ words: ["table", "rows", "list", "all"], weight: 1 }],
    sample: { props: {}, rows: { rows: [{ part: "Bolt", count: 4 }] } },
  },
];

/** This function gives the visuals of an app. `href` is the address of the module that mounts them: a path under `/shared/`. Splay refuses each other path. The order is that of a list with the same fit. */
export const appVisuals = (href: string): readonly ComponentRecord[] =>
  PARTS.map(({ mount, sample, ...part }, index) => ({
    ...part,
    order: index + 1,
    version: "1.0.0",
    places: [APP_VISUAL_PLACE],
    layer: "app",
    props: PROPS,
    actions: [],
    module: { href, export: mount },
    preview: sample,
    tests: { fit: [sample], misfit: [{ props: { colour: "red" }, field: "/props/colour" }] },
  }));
