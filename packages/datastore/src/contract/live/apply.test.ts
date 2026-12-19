import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { applyLiveMessage, emptyLiveState, liveRows, liveSince, NO_POSITION } from "./apply.js";
import { readLiveMessage, type LiveMessage } from "./format.js";
import { liveOpening, memoryLiveSource, type LiveSourceWrite } from "./source.js";

const IDS = ["a", "b", "c", "d", "e"];

/** One write of a run: a row with a status, or a delete. Only the open rows are in the query. */
const writeArb: fc.Arbitrary<LiveSourceWrite> = fc.oneof(
  fc.record({ type: fc.constant("set" as const), id: fc.constantFrom(...IDS), values: fc.record({ status: fc.constantFrom("open", "done"), n: fc.nat(9) }) }),
  fc.record({ type: fc.constant("delete" as const), id: fc.constantFrom(...IDS) }),
);

/** One step of a run: a write, or a new session of the reader from the current position of the reader. */
const stepArb = fc.oneof({ weight: 3, arbitrary: writeArb.map((write) => ({ kind: "write" as const, write })) }, { weight: 1, arbitrary: fc.constant({ kind: "session" as const }) });

/** The faults of a delivery: each message can come two times, and the messages come in a new order, and some get lost. */
const deliveryArb = fc.record({ order: fc.array(fc.nat(), { maxLength: 200 }), repeat: fc.array(fc.boolean(), { maxLength: 200 }), lose: fc.array(fc.nat(7), { maxLength: 200 }) });

/** This function gives the messages of a delivery with faults. */
function deliver(messages: readonly LiveMessage[], { order, repeat, lose }: { readonly order: readonly number[]; readonly repeat: readonly boolean[]; readonly lose: readonly number[] }): LiveMessage[] {
  const out = messages.flatMap((message, index) => (lose[index] === 0 ? [] : repeat[index] === true ? [message, message] : [message]));
  // A seeded swap of pairs: each number of `order` moves one message to a new place.
  for (const [index, to] of order.entries()) {
    if (out.length < 2) break;
    const from = index % out.length;
    const into = to % out.length;
    [out[from], out[into]] = [out[into]!, out[from]!];
  }
  return out;
}

describe("the apply rule of a live query", () => {
  it("ends with the rows of the query after messages that come two times, in a new order and lost, and one session", () => {
    fc.assert(
      fc.property(fc.array(stepArb, { maxLength: 40 }), deliveryArb, fc.integer({ min: 1, max: 8 }), (steps, delivery, keep) => {
        const source = memoryLiveSource({ admits: (values) => values["status"] === "open", keep });
        const state = emptyLiveState();
        const sent: LiveMessage[] = [];
        let since: number | undefined;
        for (const step of steps) {
          if (step.kind === "write") source.write(step.write);
          else {
            const opening = liveOpening(source, since);
            sent.push(...opening);
            since = source.head();
          }
        }
        for (const message of deliver(sent, delivery)) applyLiveMessage(state, message);
        // One session from the position of the reader, in order and with no fault.
        for (const message of liveOpening(source, liveSince(state))) applyLiveMessage(state, message);
        expect(liveRows(state)).toEqual(source.rows());
      }),
      { seed: seedOf("datastore: the live apply rule"), numRuns: 2_000 },
    );
  });

  it("keeps a later version when an older one comes after it", () => {
    const state = emptyLiveState();
    applyLiveMessage(state, { type: "snapshot", position: 1, rows: [{ id: "a", version: 1, values: { n: 1 } }] });
    applyLiveMessage(state, { type: "changes", from: 2, position: 3, rows: [{ id: "a", version: 3, values: { n: 3 } }], out: [] });
    const late = applyLiveMessage(state, { type: "changes", from: 1, position: 2, rows: [{ id: "a", version: 2, values: { n: 2 } }], out: [] });
    expect(late).toEqual({ changed: false, stale: 1, behind: false });
    expect(liveRows(state)).toEqual([{ id: "a", version: 3, values: { n: 3 } }]);
    expect(state.position).toBe(3);
  });

  it("does not bring back a row that left, when its older row comes later", () => {
    const state = emptyLiveState();
    applyLiveMessage(state, { type: "snapshot", position: 0, rows: [] });
    applyLiveMessage(state, { type: "changes", from: 0, position: 2, rows: [], out: [{ id: "a", version: 2 }] });
    applyLiveMessage(state, { type: "changes", from: 0, position: 1, rows: [{ id: "a", version: 1, values: {} }], out: [] });
    expect(liveRows(state)).toEqual([]);
  });

  it("keeps the later rows when an older snapshot comes after changes", () => {
    const state = emptyLiveState();
    applyLiveMessage(state, { type: "changes", from: 5, position: 6, rows: [{ id: "b", version: 6, values: { n: 6 } }], out: [] });
    applyLiveMessage(state, { type: "snapshot", position: 5, rows: [{ id: "a", version: 4, values: {} }, { id: "b", version: 5, values: { n: 5 } }] });
    expect(liveRows(state)).toEqual([
      { id: "a", version: 4, values: {} },
      { id: "b", version: 6, values: { n: 6 } },
    ]);
    // The changes from 5 came before the snapshot at 5. The reader keeps their range and joins it after the snapshot.
    expect(state.position).toBe(6);
    expect(state.early).toEqual([]);
  });

  it("drops the rows at a reset, and tells a gap at caught-up", () => {
    const state = emptyLiveState();
    applyLiveMessage(state, { type: "snapshot", position: 4, rows: [{ id: "a", version: 4, values: {} }] });
    expect(applyLiveMessage(state, { type: "caught-up", position: 4 }).behind).toBe(false);
    expect(applyLiveMessage(state, { type: "beat", position: 6 }).behind).toBe(true);
    expect(applyLiveMessage(state, { type: "reset", reason: "too-old" })).toEqual({ changed: true, stale: 0, behind: false });
    expect(liveRows(state)).toEqual([]);
    expect(state.position).toBe(NO_POSITION);
    expect(liveSince(state)).toBeUndefined();
  });

  it("gives a reset and a snapshot to a reader before the kept changes or after the head", () => {
    const source = memoryLiveSource({ keep: 1 });
    source.write({ type: "set", id: "a", values: {} });
    source.write({ type: "set", id: "b", values: {} });
    expect(liveOpening(source, 0).map((message) => message.type)).toEqual(["reset", "snapshot", "caught-up"]);
    expect(liveOpening(source, 0)[0]).toEqual({ type: "reset", reason: "too-old" });
    expect(liveOpening(source, 9)[0]).toEqual({ type: "reset", reason: "ahead" });
    expect(liveOpening(source, 1).map((message) => message.type)).toEqual(["changes", "caught-up"]);
    expect(liveOpening(source, 2)).toEqual([{ type: "caught-up", position: 2 }]);
  });

  it("reads each message of the format, and refuses other data", () => {
    const source = memoryLiveSource();
    source.write({ type: "set", id: "a", values: { n: 1 } });
    for (const message of [...liveOpening(source, undefined), ...liveOpening(source, 0), { type: "beat", position: 1 }, { type: "reset", reason: "query-changed" }]) {
      expect(readLiveMessage(JSON.parse(JSON.stringify(message)))).toEqual(message);
    }
    expect(readLiveMessage({ type: "changes", from: 0, position: 1, rows: [{ id: "a", version: -1, values: {} }], out: [] })).toBeUndefined();
    expect(readLiveMessage({ type: "ping" })).toBeUndefined();
  });
});
