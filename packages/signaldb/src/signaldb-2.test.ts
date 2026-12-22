/**
 * The changes of SignalDB 2 that the storage depends on. Each test reads one return type or one rule of
 * the collection. When a later version changes it, the test names the rule.
 *
 * The file imports SignalDB 2 by its second name, so the typecheck also reads its types.
 */

import { describe, expect, it } from "vitest";
import { Collection } from "signaldb-core-2";
import { SignalDbStorage, type SignalDbCollection } from "./index.js";

type Doc = { id: string; title: string };

describe("SignalDB 2: what the storage depends on", () => {
  it("a collection of SignalDB 2 is a SignalDbCollection", async () => {
    const collection: SignalDbCollection = new Collection<Doc>();
    const storage = new SignalDbStorage<Doc>(new Collection<Doc>());
    expect(collection.name).toBeTypeOf("string");
    expect(await storage.size()).toBe(0);
    await storage.close();
  });

  it("isReady() gives a boolean, and ready() gives the promise of the load", async () => {
    const collection = new Collection<Doc>();
    const loaded: Promise<void> = collection.ready();
    await loaded;
    const ready: boolean = collection.isReady();
    expect(ready).toBe(true);
  });

  it("insert() gives the promise of the id, and the item is in memory at once", async () => {
    const collection = new Collection<Doc>();
    const added: Promise<string> = collection.insert({ id: "a", title: "A" });
    expect(collection.find({ id: "a" }, { reactive: false }).count()).toBe(1);
    expect(await added).toBe("a");
  });

  it("replaceOne() gives the promise of the number of the changed items, and the new item is in memory at once", async () => {
    const collection = new Collection<Doc>();
    await collection.insert({ id: "a", title: "A" });
    const replaced: Promise<number> = collection.replaceOne({ id: "a" }, { id: "a", title: "B" });
    expect(collection.findOne({ id: "a" }, { reactive: false })?.title).toBe("B");
    expect(await replaced).toBe(1);
    expect(await collection.replaceOne({ id: "x" }, { id: "x", title: "X" })).toBe(0);
  });

  it("removeOne() gives the promise of the number of the removed items", async () => {
    const collection = new Collection<Doc>();
    await collection.insert({ id: "a", title: "A" });
    const removed: Promise<number> = collection.removeOne({ id: "a" });
    expect(await removed).toBe(1);
    expect(await collection.removeOne({ id: "a" })).toBe(0);
  });

  it("removeMany() gives the promise of the number of the removed items", async () => {
    const collection = new Collection<Doc>();
    await collection.insertMany([
      { id: "a", title: "A" },
      { id: "b", title: "B" },
    ]);
    const removed: Promise<number> = collection.removeMany({});
    expect(await removed).toBe(2);
  });
});
