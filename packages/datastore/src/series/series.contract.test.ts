/** The contract tests of a store adapter, on the adapter of series. The source is a fake that keeps its values in memory. */

import { describe, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { placeOf, type StoreAdapter } from "../contract/index.js";
import { describeAdapterContract } from "../testing/index.js";
import { seriesAdapter, type SeriesPoint } from "./index.js";

const stores = new WeakMap<StoreAdapter, Map<string, SeriesPoint[]>>();

describeAdapterContract(
  "seriesAdapter",
  {
    create: () => {
      const series = new Map<string, SeriesPoint[]>();
      const adapter = seriesAdapter({
        source: {
          async *pages(name, { since = Number.NEGATIVE_INFINITY, until = Number.POSITIVE_INFINITY }) {
            for (const point of series.get(name) ?? []) if (point.time >= since && point.time <= until) yield [point];
          },
        },
      });
      stores.set(adapter, series);
      return adapter;
    },
    fill: async (adapter, stored, rows) => {
      const points = rows.map(({ id, values: { $time = "2026-01-01T00:00:00.000Z", $value = null, ...labels } }): SeriesPoint => ({ id, time: Date.parse(String($time)), value: $value as number | null, labels }));
      stores.get(adapter)!.set(placeOf(stored)?.type ?? stored, points);
    },
    table: tableOf("Series"),
  },
  { describe, it },
);
