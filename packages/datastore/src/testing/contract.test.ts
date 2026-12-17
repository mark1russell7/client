/**
 * The tests of the contract tests. A false line of a capability list fails the case of its line, and no other case. An
 * adapter whose store does the queries passes, so the suite does not need the core.
 */

import { describe, expect, it } from "vitest";
import { evaluateQuery } from "@mark1russell7/coeval/query";
import * as filters from "@procedures/client/query";
import { CAPABILITY_IDS, type CapabilityId, type CapabilityLine, type CapabilityList, type StoreAdapter, type StorePlan } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { adapterContract, describeAdapterContract } from "./index.js";

const says = (level: CapabilityLine["level"]): CapabilityLine => ({ level, how: "The adapter says so.", evidence: "product" });

/** This function changes an adapter: some lines of its list, and some methods. */
const changed = (lines: Partial<CapabilityList>, methods: (adapter: StoreAdapter) => Partial<StoreAdapter> = () => ({})): StoreAdapter => {
  const adapter = memoryAdapter();
  return { ...adapter, capabilities: { ...adapter.capabilities, ...lines }, ...methods(adapter) };
};

/** The method `run` of a store that does the queries. The store reads its rows by the stored names of the plan. */
const runOf =
  (adapter: StoreAdapter, edit: (query: StorePlan["query"]) => unknown = (query) => query): NonNullable<StoreAdapter["run"]> =>
  async ({ query, tables }) => {
    const data = await Promise.all(
      Object.entries(tables).map(async ([name, { collection, columns }]) => {
        const names = Object.entries(columns);
        const rows = await adapter.collection(collection).getAll();
        const fields = names.map(([column, { type }]) => ({ name: column, type: type === "ref" ? "text" : type }));
        return [name, { fields, rows: rows.map(({ id, values }) => ({ id, values: Object.fromEntries(names.map(([column, { stored }]) => [column, values[stored]])) })) }] as const;
      }),
    );
    const result = evaluateQuery(edit(query), new Map(data), filters);
    if (!result.ok) throw new Error("the query has a problem");
    return result.rows;
  };

const STORE_READS = { filter: says("store"), totals: says("store"), link: says("store") };

/** This function runs the suite and gives the names of the cases that fail, with their messages. */
async function failures(create: () => StoreAdapter): Promise<Record<string, string>> {
  const failed: Record<string, string> = {};
  for (const { name, capability, run } of adapterContract({ create })) {
    try {
      await run({ skip: () => undefined });
    } catch (error) {
      failed[capability ?? name] = (error as Error).message;
    }
  }
  return failed;
}

describeAdapterContract("an adapter whose store does the queries", { create: () => changed(STORE_READS, (adapter) => ({ run: runOf(adapter) })) }, { describe, it });

describe("a false line of a capability list", () => {
  it.each<[CapabilityId, string, () => StoreAdapter]>([
    ["filter", "the store does not read the filter", () => changed(STORE_READS, (adapter) => ({ run: runOf(adapter, ({ where: _where, ...query }) => query) }))],
    ["filter", "the store has no method for a query", () => changed({ filter: says("store") })],
    ["totals", "the store does not read the filter of the groups", () => changed(STORE_READS, (adapter) => ({ run: runOf(adapter, (query) => (query.group === undefined ? query : { ...query, group: { ...query.group, having: undefined } })) }))],
    ["link", "the store drops each row with no match", () => changed(STORE_READS, (adapter) => ({ run: runOf(adapter, (query) => ({ ...query, ...(query.joins && { joins: query.joins.map((join) => ({ ...join, kind: "inner" })) }) })) }))],
    [
      "commit",
      "the store writes the rows one by one",
      () =>
        changed({}, (adapter) => ({
          write: async (batch, options) => {
            const done: boolean[] = [];
            for (const write of batch) done.push(...(await adapter.write([write], options)));
            return done;
          },
        })),
    ],
    ["version", "the store does not read the expected version", () => changed({}, (adapter) => ({ write: (batch, options) => adapter.write(batch.map((write) => ({ ...write, expectedVersion: undefined })), options) }))],
    ["version", "each row has the same version", () => changed({}, () => ({ versionOf: () => "1" }))],
    ["values", "the store does not check the values", () => changed({ values: says("store") })],
    ["unique", "the store does not check the unique values", () => changed({ unique: says("store") })],
    ["keys", "the store does not check the links", () => changed({ keys: says("store") })],
    ["feed", "the store has the method and tells no change", () => changed({}, () => ({ observe: () => () => undefined }))],
    ["feed", "the store has no method for the feed", () => changed({}, () => ({ observe: undefined }) as unknown as Partial<StoreAdapter>)],
    ["sets", "the datastore has no call for it", () => changed({ sets: says("store") })],
    ["search", "the core cannot do it", () => changed({ search: says("core") })],
    ["index", "the datastore has no call for it", () => changed({ index: says("store") })],
  ])("fails the case of %s: %s", async (capability, _why, create) => {
    const failed = await failures(create);
    // A wrong write or a wrong feed also breaks the collections, because each collection uses them.
    expect(Object.keys(failed).filter((name) => (CAPABILITY_IDS as readonly string[]).includes(name))).toEqual([capability]);
  });

  it("names the capability in the message", async () => {
    expect(await failures(() => changed({ sets: says("store") }, (adapter) => ({ run: runOf(adapter) })))).toEqual({ sets: expect.stringContaining("the list says sets: store") });
  });

  it("fails the form of the list: a line that is not there, and a line that is not a capability", async () => {
    const { feed: _feed, ...rest } = memoryAdapter().capabilities;
    const failed = await failures(() => ({ ...memoryAdapter(), capabilities: { ...rest, travel: says("store") } as unknown as CapabilityList }));
    expect(Object.keys(failed)).toContain("the capability list has one good line for each capability");
  });
});

describe("a store with fewer capabilities", () => {
  it.each<[CapabilityId]>([["filter"], ["totals"], ["link"], ["commit"], ["version"], ["values"], ["unique"], ["keys"], ["feed"]])("passes with the level none for %s", async (capability) => {
    expect(await failures(() => changed({ [capability]: says("none") }))).toEqual({});
  });
});
