/** The reads of a collection from the pages of a system: one row, some rows, and a read that stops. */

import { describe, expect, it } from "vitest";
import type { DatastoreRow, StoreCondition } from "./adapter.js";
import { pagedCollection, selectRows, takesCondition, type PageSource } from "./page-source.js";

const ROWS: readonly DatastoreRow[] = Array.from({ length: 50 }, (_, n) => ({ id: `r${n}`, values: { n } }));

/** This function makes a source with pages of ten rows, and the calls that it got. */
function source(more: Partial<PageSource> = {}) {
  const calls: string[] = [];
  const own: PageSource = {
    async *pages(_collection, where) {
      for (let start = 0; start < ROWS.length; start += 10) {
        calls.push(`page ${start}${where.map(({ column }) => ` ${column}`).join("")}`);
        yield ROWS.slice(start, start + 10);
      }
    },
    ...more,
  };
  return { source: own, calls, rows: pagedCollection(own, "all") };
}

const get = (calls: string[]): NonNullable<PageSource["get"]> => async (_collection, id) => {
  calls.push(`get ${id}`);
  return ROWS.find((row) => row.id === id);
};
const equals = (column: string, value: unknown): StoreCondition => ({ column, type: "text", operator: "$eq", value });
const ids = (rows: Iterable<DatastoreRow>): string[] => Array.from(rows, ({ id }) => id);

describe("the reads from pages", () => {
  it("stops at the page with the row, and reads each page for the other reads", async () => {
    const { rows, calls } = source();
    expect(await rows.get("r12")).toBe(ROWS[12]);
    expect(calls).toEqual(["page 0", "page 10"]);
    expect([await rows.get("no"), await rows.has("r49"), await rows.has("no"), await rows.size()]).toEqual([undefined, true, false, 50]);
    expect(ids(await rows.getAll())).toEqual(ids(ROWS));
    expect(ids(await rows.find(({ values }) => (values["n"] as number) > 47))).toEqual(["r48", "r49"]);
    expect(ids((await rows.getBatch(["r3", "r40", "no"])).values())).toEqual(["r3", "r40"]);
  });

  it("gets some rows one by one, and many rows from the pages", async () => {
    const calls: string[] = [];
    const { rows, calls: pages } = source({ get: get(calls) });
    expect(ids((await rows.getBatch(["r3", "r3", "no"])).values())).toEqual(["r3"]);
    expect(calls).toEqual(["get r3", "get no"]);
    expect(pages).toEqual([]);
    expect((await rows.getBatch(ids(ROWS.slice(0, 21)))).size).toBe(21);
    expect([calls.length, pages.length]).toEqual([2, 5]);
  });

  it("reads the pages when the source has no read of one row for the table", async () => {
    const calls: string[] = [];
    const { source: own, rows, calls: pages } = source({ get: get(calls), hasGet: () => false });
    expect(takesCondition(own, "all", equals("_id", "r3"))).toBe("The store gives each row.");
    expect(ids((await rows.getBatch(["r3"])).values())).toEqual(["r3"]);
    expect((await selectRows(own, { collection: "all", where: [equals("_id", "r3")], maxRows: 100 })).length).toBe(50);
    expect([calls, pages.length]).toEqual([[], 10]);
  });

  it("gives the source the conditions that it takes, and stops one row after the limit", async () => {
    const { source: own, calls } = source({ takes: (_collection, { column }) => (column === "n" ? true : "The source has no such filter.") });
    expect(takesCondition(own, "all", equals("m", "1"))).toBe("The source has no such filter.");
    expect(await selectRows(own, { collection: "all", where: [equals("n", "1"), equals("m", "1")], maxRows: 14 })).toHaveLength(15);
    expect(calls).toEqual(["page 0 n", "page 10 n"]);
  });

  it("reads one row for a condition on the id", async () => {
    const calls: string[] = [];
    const { source: own } = source({ get: get(calls) });
    const read = (value: unknown) => selectRows(own, { collection: "all", where: [equals("n", "1"), equals("_id", value)], maxRows: 100 });
    expect(takesCondition(own, "all", equals("_id", "r3"))).toBe(true);
    expect([ids(await read("r3")), ids(await read("no")), (await read(3)).length]).toEqual([["r3"], [], 50]);
    expect(calls).toEqual(["get r3", "get no"]);
  });
});
