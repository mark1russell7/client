/** The tests of documents over the keys of an adapter: the document cases of the contract, and the time limit of a document. */

import { describe, expect, it } from "vitest";
import { KEY_DOCUMENT_LINES, keyDocuments, type StoreAdapter, type StoreKeySpace } from "../contract/index.js";
import type { Catalog } from "../catalog/index.js";
import { sqliteAdapter } from "../sqlite/index.js";
import { adapterContract, CONTRACT_CATALOG } from "../testing/index.js";

// The clock stands still between two cases of a time, so a read comes in the same millisecond as the write before it
let time = 1_000_000;
const now = (): number => time;
/** This function gives an adapter of a SQLite file with documents over its keys. */
function create(catalog: Catalog): StoreAdapter {
  const keys = sqliteAdapter({ catalog, now });
  return { ...keys, capabilities: { ...keys.capabilities, ...KEY_DOCUMENT_LINES }, documents: (container) => keyDocuments(keys.keySpace!(container), now) };
}

const cases = adapterContract({ create, pass: async (ms) => void (time += ms) }).filter(({ capability }) => capability !== undefined && capability in KEY_DOCUMENT_LINES);

describe("the documents over the keys of a SQLite file", () => {
  it("have a case for each line", () => expect(cases.map(({ capability }) => capability).sort()).toEqual(Object.keys(KEY_DOCUMENT_LINES).sort()));
  it.each(cases)("$name", ({ run }) => run());
});

/** This function gives keys that record each write. */
function keysOf(entries?: StoreKeySpace["entries"]): { readonly keys: StoreKeySpace; readonly writes: unknown[] } {
  const writes: unknown[] = [];
  const keys = {
    get: async () => undefined,
    set: async (key: string, value: unknown, options: unknown) => (writes.push([key, value, options]), "1"),
    delete: async (key: string, options: unknown) => (writes.push([key, options]), true),
    ...(entries === undefined ? {} : { entries }),
  } as unknown as StoreKeySpace;
  return { keys, writes };
}

describe("the parts that the contract does not see", () => {
  it("count the time limit from the time in a field of the document", async () => {
    const { keys, writes } = keysOf();
    const documents = keyDocuments(keys, () => 10_000);
    await documents.set("a", {}, { seconds: 60 });
    await documents.set("b", {}, { seconds: 60, from: 5_000 });
    await documents.set("c", {}, { seconds: 1, from: 5_000, expectedVersion: "7" });
    await documents.set("d", {}, {});
    await documents.delete("a");
    expect(writes).toEqual([["a", {}, { seconds: 60 }], ["b", {}, { seconds: 55 }], ["c", { expectedVersion: "7" }], ["d", {}, {}], ["a", {}]]);
  });

  it("use the clock of the host when they get none", async () => {
    const { keys, writes } = keysOf();
    await keyDocuments(keys).set("a", {}, { seconds: 1, from: 0 });
    expect(writes).toEqual([["a", {}]]);
  });

  it("remove the document of a write whose end is in the past, in the same millisecond", async () => {
    const at = 5_000;
    const notes = { id: "ctr-notes00000", name: "notes", title: "notes", stored: "s-notes", shape: "key" } as const;
    const keys = sqliteAdapter({ catalog: { ...CONTRACT_CATALOG, containers: [notes] }, now: () => at }).keySpace!(notes);
    const documents = keyDocuments(keys, () => at);
    await documents.set("a", { n: 1 }, {});
    const { version } = (await documents.get("a"))!;
    const past = { seconds: 1, from: 0 };
    for (const expectedVersion of [null, "old"]) await expect(documents.set("a", { n: 2 }, { ...past, expectedVersion })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(await documents.get("a")).toEqual({ id: "a", value: { n: 1 }, version });
    await documents.set("a", { n: 2 }, { ...past, expectedVersion: version });
    expect(await documents.get("a")).toBeUndefined();
    await documents.set("b", { n: 1 }, { ...past, expectedVersion: null });
    expect(await documents.get("b")).toBeUndefined();
    // An end in this millisecond is over, and an end in the next one is not
    await documents.set("c", {}, { seconds: 1, from: at - 1000 });
    await documents.set("d", {}, { seconds: 1, from: at - 999 });
    expect([await documents.get("c"), (await documents.get("d"))?.id]).toEqual([undefined, "d"]);
  });

  it("have a list only when the keys have one", async () => {
    expect(keyDocuments(keysOf().keys)).not.toHaveProperty("list");
    const list = keyDocuments(keysOf(async () => [{ key: "a", value: { n: 1 }, version: "2" }] as never).keys).list!;
    expect(await list({ limit: 1 } as never)).toEqual([{ id: "a", value: { n: 1 }, version: "2" }]);
  });
});
