/**
 * The commands of a person on MongoDB, with no server: the form of a text, the values, the answer and the end of the transaction. The
 * contract tests prove on a real server that MongoDB refuses a write in a text that reads.
 */

import { rejects } from "@mark1russell7/rigor-testkit";
import { describe, expect, it } from "vitest";
import { FakeServer, fakeClient } from "../../test/fake-mongo.js";
import type { StoreAdapter, StoreNative } from "../contract/index.js";
import { CONTRACT_CATALOG, row } from "../testing/fixtures.js";
import { mongoAdapter } from "./index.js";

/** This function opens an adapter on a new server with two badges. Each person has one badge at most. */
async function garden(): Promise<{ readonly server: FakeServer; readonly adapter: StoreAdapter; readonly native: StoreNative }> {
  const server = new FakeServer();
  const adapter = await mongoAdapter({ client: fakeClient(server), database: "fake", catalog: CONTRACT_CATALOG });
  for (const id of ["1", "2"]) await adapter.write([{ type: "set", collection: "s-badges", id: `b${id}`, row: row(`b${id}`, { person: `p${id}` }) }]);
  return { server, adapter, native: adapter.native! };
}

const badges = (pipeline: unknown, more: object = {}): string => JSON.stringify({ aggregate: "s-badges", pipeline, ...more });

describe("a command of a person", () => {
  it("reads in a transaction that ends with no commit, also when the store refuses the text", async () => {
    const { server, native } = await garden();
    const before = server.aborts;
    expect(await native.read(badges([{ $sort: { _id: 1 } }, { $project: { _id: 1 } }]), [], 1)).toEqual({ rows: [{ _id: "b1" }], changes: 0 });
    expect(server.aborts).toBe(before + 1);
    expect(await rejects(() => native.read(badges([{ $out: "x" }]), [], 1), "a stage that writes")).toMatchObject({ code: "READ_ONLY", capability: "native-read" });
    expect(server.aborts).toBe(before + 2);
  });

  it("gets a value as a literal, so no value is an operator or a path", async () => {
    const { native } = await garden();
    const text = badges([{ $match: { _id: "b1" } }, { $project: { _id: 0, a: "$$v1", b: "$$v2", c: "$$own" } }], { let: { own: { $literal: 3 } } });
    expect((await native.read(text, ["$_id", null], 5)).rows).toEqual([{ a: "$_id", b: null, c: 3 }]);
  });

  it("is one command as Extended JSON, and the session of reads takes only an aggregation", async () => {
    const { native } = await garden();
    const wrong = ["{", "[]", "1", JSON.stringify({ delete: "s-badges", deletes: [] }), JSON.stringify({ aggregate: 1, pipeline: [] }), badges({}), badges([], { explain: true })];
    for (const text of wrong) expect(await rejects(() => native.read(text, [], 5), text), text).toMatchObject({ code: "BAD_TEXT" });
    expect(await rejects(() => native.write("{", [], 5), "a text with no end")).toMatchObject({ code: "BAD_TEXT" });
    expect(await rejects(() => native.write('{"nothing": 1}', [], 5), "an unknown command")).toMatchObject({ code: 59 });
    // An error of the store that is not about a write goes to the caller as it is.
    expect(await rejects(() => native.read(badges([{ $nothing: 1 }]), [], 5), "an unknown stage")).not.toHaveProperty("capability");
  });

  it("gives the document of a command that writes, in the relaxed form of Extended JSON", async () => {
    const { native } = await garden();
    expect(await native.write('{"findAndModify": "s-badges"}', [], 5)).toEqual({ rows: [{ _id: "a", at: { $date: "1970-01-01T00:00:00Z" } }], changes: 1 });
    expect(await native.write('{"findAndModify": "s-badges"}', [], 0)).toEqual({ rows: [], changes: 1 });
  });

  it("changes nothing when one part of the write fails", async () => {
    const { adapter, native } = await garden();
    const u = [{ $set: { "values.s_person": "p9" } }];
    const text = JSON.stringify({ update: "s-badges", updates: [{ q: { _id: "b1" }, u }, { q: { _id: "b2" }, u }] });
    expect(await rejects(() => native.write(text, [], 5), "two badges of one person")).toMatchObject({ code: "BAD_ROWS" });
    expect(await adapter.collection("s-badges").get("b1")).toMatchObject({ values: { s_person: "p1" } });
  });
});
