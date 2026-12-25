import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { applyLiveMessage, emptyLiveState, liveRows, liveSince } from "./apply.js";
import type { LiveMessage } from "./format.js";
import { readLiveSource, type ReadRow } from "./read-source.js";
import { liveOpening, liveSession } from "./source.js";

const readArb: fc.Arbitrary<ReadRow[]> = fc.uniqueArray(fc.record({ id: fc.constantFrom("a", "b", "c", "d"), values: fc.record({ n: fc.nat(2) }) }), { selector: ({ id }) => id });

const byId = (rows: readonly ReadRow[]): ReadRow[] => rows.map(({ id, values }) => ({ id, values })).sort((a, b) => (a.id < b.id ? -1 : 1));

describe("a live source of whole reads", () => {
  it("brings each reader to the last read, from each position and with each size of its log", () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(readArb, fc.boolean()), { maxLength: 20 }), fc.integer({ min: 1, max: 6 }), (steps, keep) => {
        const source = readLiveSource({ keep });
        const state = emptyLiveState();
        let last: readonly ReadRow[] = [];
        for (const [read, session] of steps) {
          source.take(read);
          last = read;
          if (session) for (const message of liveOpening(source, liveSince(state))) applyLiveMessage(state, message);
        }
        for (const message of liveOpening(source, liveSince(state))) applyLiveMessage(state, message);
        expect(byId(liveRows(state))).toEqual(byId(last));
      }),
      { seed: seedOf("datastore: a live source of whole reads"), numRuns: 1_000 },
    );
  });

  it("gives only the rows that changed and the ids that left", () => {
    const source = readLiveSource();
    source.take([{ id: "a", values: { n: 1 } }, { id: "b", values: { n: 1 } }, { id: "c", values: { n: 1 } }]);
    const before = source.head();
    expect(source.take([{ id: "a", values: { n: 1 } }, { id: "b", values: { n: 2 } }])).toEqual({ changed: [{ id: "b", values: { n: 2 } }], left: ["c"] });
    const found = source.changesSince(before);
    expect(found.ok && found.changes.rows.map(({ id }) => id)).toEqual(["b"]);
    expect(found.ok && found.changes.out.map(({ id }) => id)).toEqual(["c"]);
  });

  it("moves no position for the same rows in a new order, with their keys in a new order", () => {
    const source = readLiveSource();
    source.take([{ id: "a", values: { n: 1, m: 2 } }, { id: "b", values: {} }]);
    const before = source.head();
    expect(source.take([{ id: "b", values: {} }, { id: "a", values: { m: 2, n: 1 } }])).toEqual({ changed: [], left: [] });
    expect(source.head()).toBe(before);
  });

  it("counts the last row of an id that is in a read two times", () => {
    const source = readLiveSource();
    source.take([{ id: "a", values: { n: 1 } }, { id: "a", values: { n: 2 } }]);
    expect(byId(source.rows())).toEqual([{ id: "a", values: { n: 2 } }]);
  });

  it("changes nothing for a read with a row that has no JSON text", () => {
    const source = readLiveSource();
    source.take([{ id: "a", values: { n: 1 } }]);
    const before = source.head();
    expect(() => source.take([{ id: "b", values: { n: 1 } }, { id: "c", values: { n: 1n } }])).toThrow();
    expect(source.head()).toBe(before);
    expect(source.take([]).left).toEqual(["a"]);
  });

  it("sends one message to an open session for one read with many changes", async () => {
    const source = readLiveSource({ log: "start-1" });
    source.take([{ id: "a", values: { n: 1 } }, { id: "b", values: { n: 1 } }]);
    const stop = new AbortController();
    const seen: LiveMessage[] = [];
    for await (const message of liveSession(source, { signal: stop.signal })) {
      seen.push(message);
      // The read comes while the session waits.
      if (message.type === "caught-up") setImmediate(() => source.take([{ id: "a", values: { n: 2 } }, { id: "c", values: { n: 1 } }]));
      if (message.type === "changes") stop.abort();
    }
    expect(seen.map(({ type }) => type)).toEqual(["snapshot", "caught-up", "changes"]);
    expect(seen[0]).toMatchObject({ log: "start-1" });
    expect(seen[2]).toMatchObject({ rows: [{ id: "a" }, { id: "c" }], out: [{ id: "b" }] });
  });
});
