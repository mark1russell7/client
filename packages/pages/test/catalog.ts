/**
 * The catalog of the tests: four component records. A chart of a time series, a table, a set of figures, and a note
 * with no data. The records pass `checkCatalog` of splay.
 */

import type { ComponentRecord } from "@mark1russell7/splay/catalog";

/** The icon of each record of the tests: one SVG path on a box of 18 by 14. */
const ICON = ["M1 13 L17 1"];

/** A chart of a time series, with 2 points or more. */
export const TIME_SERIES_CHART: ComponentRecord = {
  id: "chart.time-series",
  version: "2.1.0",
  kind: "chart",
  places: ["reply", "page"],
  title: "Time series",
  hint: "A value over time",
  icon: ICON,
  layer: "chart",
  order: 10,
  accepts: [{ shape: "time-series", min: 2 }],
  props: { type: "object", properties: { title: { type: "string" }, unit: { type: "string" } }, additionalProperties: false },
  actions: [],
  module: { href: "/shared/components/time-series.js", export: "mount" },
  fits: [{ words: ["trend", "time", "history"], weight: 3 }],
  preview: { props: { title: "Cost" }, rows: { points: [{ time: "2026-12-01", value: 1 }, { time: "2026-12-02", value: 2 }] } },
  tests: { fit: [], misfit: [{ props: { title: 7 }, rows: { points: [] }, field: "/props/title" }] },
  majors: [{ major: 1, module: { href: "/shared/components/time-series-1.js", export: "mount" }, props: { type: "object" } }],
};

/** A table of any rows. */
export const TABLE: ComponentRecord = {
  id: "table",
  version: "1.0.0",
  kind: "table",
  places: ["reply", "page"],
  title: "Table",
  hint: "Rows and columns",
  icon: ICON,
  layer: "table",
  order: 20,
  accepts: [{ shape: "table" }],
  props: { type: "object", properties: { columns: { type: "array", items: { type: "string" } } }, additionalProperties: false },
  actions: [],
  module: { href: "/shared/components/table.js", export: "mount" },
  fits: [{ words: ["table", "list", "rows"], weight: 2 }],
  preview: { props: {}, rows: { rows: [{ name: "a" }] } },
  tests: { fit: [], misfit: [] },
};

/** A set of 1 to 6 figures. */
export const FIGURES: ComponentRecord = {
  id: "figures",
  version: "1.0.0",
  kind: "figures",
  places: ["reply"],
  title: "Figures",
  hint: "Some numbers at a glance",
  icon: ICON,
  layer: "figures",
  order: 5,
  accepts: [{ shape: "figures", min: 1, max: 6 }],
  props: { type: "object", properties: { slots: { type: "integer", minimum: 1, maximum: 6 } }, additionalProperties: false },
  actions: [],
  module: { href: "/shared/components/figures.js", export: "mount" },
  fits: [
    { words: ["glance", "figures", "numbers"], weight: 4 },
    { words: ["total"], weight: 1 },
  ],
  preview: { props: { slots: 2 }, rows: { figures: [{ label: "Cost", value: 3 }] } },
  tests: { fit: [], misfit: [{ props: { slots: 9 }, rows: { figures: [{ label: "a", value: 1 }] }, field: "/props/slots" }] },
};

/** A note: a text, with no data. */
export const NOTE: ComponentRecord = {
  id: "note",
  version: "1.0.0",
  kind: "text",
  places: ["page"],
  title: "Note",
  hint: "A short text",
  icon: ICON,
  layer: "text",
  order: 30,
  accepts: [],
  props: { type: "object", properties: { text: { type: "string" } }, required: ["text"], additionalProperties: false },
  actions: [],
  module: { href: "/shared/components/note.js", export: "mount" },
  fits: [{ words: ["note", "text"], weight: 2 }],
  preview: { props: { text: "Hello" } },
  tests: { fit: [], misfit: [] },
};

/** The catalog of the tests. */
export const CATALOG: readonly ComponentRecord[] = [TIME_SERIES_CHART, TABLE, FIGURES, NOTE];
