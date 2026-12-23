/**
 * A patch and a write of another process at the same time. The storage reads the item, merges the
 * fields and writes the item back. These rows put a write of a second connection between the read and
 * the write, on a database in memory. The rows of a real MongoDB are in `first-write-race.test.ts`.
 */

import { describe, expect, it } from "vitest";
import { MongoDocumentStorage } from "./document-storage.js";
import { memoryDb } from "../../test/memory-db.js";

interface Card {
  title?: string;
  x?: number;
  tags?: string[];
}

function twoProcesses() {
  const memory = memoryDb();
  const of = (db: ReturnType<typeof memory.connect>) => new MongoDocumentStorage<Card>({ collection: "cards", db: () => db, transactions: "never" });
  return { ...memory, a: of(memory.db), b: of(memory.connect()) };
}

describe("a patch beside a write of another process", () => {
  it("keeps the fields of two patches", async () => {
    const { a, b, between } = twoProcesses();
    await a.set("card", { title: "one", x: 1 });
    between.run = async () => void (await b.patch("card", { title: "two" }));
    expect(await a.patch("card", { x: 2 })).toEqual({ title: "two", x: 2 });
    expect(await b.get("card")).toEqual({ title: "two", x: 2 });
  });

  it("merges into the item of a replace that came first", async () => {
    const { a, b, between } = twoProcesses();
    await a.set("card", { title: "one", x: 1 });
    between.run = () => b.set("card", { title: "new", tags: ["b"] });
    expect(await a.patch("card", { x: 2 })).toEqual({ title: "new", tags: ["b"], x: 2 });
  });

  it("tries again until no other write comes first", async () => {
    const { a, b, between } = twoProcesses();
    await a.set("card", { x: 0 });
    let left = 5;
    const again = async (): Promise<void> => {
      await b.patch("card", { tags: [String(left)] });
      if (--left > 0) between.run = again;
    };
    between.run = again;
    expect(await a.patch("card", { x: 1 })).toEqual({ x: 1, tags: ["1"] });
    expect(left).toBe(0);
  });

  it("does not bring back an item that another process deleted", async () => {
    const { a, b, between } = twoProcesses();
    await a.set("card", { title: "one" });
    between.run = async () => void (await b.delete("card"));
    expect(await a.patch("card", { title: "two" })).toBeUndefined();
    expect(await a.get("card")).toBeUndefined();
  });

  it("merges into a document that the storage did not write, after its first write through the storage", async () => {
    const { a, b, docs, between } = twoProcesses();
    docs.set("card", { _id: "card", title: "raw" });
    between.run = async () => void (await b.patch("card", { x: 1 }));
    expect(await a.patch("card", { tags: ["a"] })).toMatchObject({ title: "raw", x: 1, tags: ["a"] });
  });
});
