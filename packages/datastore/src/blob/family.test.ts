/** The tests of the family of the file stores: the bytes that each step keeps and drops, and the sweep. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { describe, expect, it } from "vitest";
import type { EntryChange } from "../contract/key-space.js";
import { memoryRecords } from "../key/memory.js";
import { bucketFamily, type FileBytes } from "./family.js";
import { memoryFileBytes } from "./memory.js";

const text = { type: "text/plain", keep: 1 };
const one = (...list: readonly number[]): Uint8Array => Uint8Array.from(list);
const DAY = 24 * 60 * 60 * 1000;

/** This function makes a bucket with a clock, and with the count of its bytes. */
function bucketOf(edit: (bytes: FileBytes) => Partial<FileBytes> = () => ({})) {
  const time = { now: 1_000 };
  const own = memoryFileBytes();
  const bytes = { ...own, ...edit(own) };
  const records = memoryRecords(() => time.now);
  return { time, bytes: own, records, files: bucketFamily(records, bytes, () => time.now) };
}

describe("the bytes of the files", () => {
  it("go with their version: a write, a delete and a new file after a grace time drop the old ones", async () => {
    const { files, bytes } = bucketOf();
    const count = async (): Promise<number> => (await bytes.ids()).length;
    await files.put("a", one(1), { ...text, keep: 2 });
    await files.put("a", one(2), { ...text, keep: 2 });
    expect(await count()).toBe(2);
    await files.put("a", one(3), text);
    expect(await count()).toBe(1);
    await files.delete("a", { graceSeconds: 10 });
    expect(await count()).toBe(1);
    await files.put("a", one(4), { ...text, keep: 2 });
    expect([await count(), (await files.versions!("a")).length, await files.restore!("a")]).toEqual([1, 1, false]);
    await files.delete("a", {});
    expect(await count()).toBe(0);
  });

  it("have the metadata and the time of their own version", async () => {
    const { files, time } = bucketOf();
    await files.put("a", one(1), { ...text, keep: 2, metadata: { plant: "p1" } });
    time.now = 60_000;
    await files.put("a", one(2), { ...text, keep: 2 });
    const [last, first] = await files.versions!("a");
    expect([first, last]).toMatchObject([{ metadata: { plant: "p1" }, time: "1970-01-01T00:00:01.000Z" }, { time: "1970-01-01T00:01:00.000Z" }]);
    expect(last).not.toHaveProperty("metadata");
    expect((await files.get("a", { version: first!.version }))?.info).toEqual(first);
  });

  it("stay as they were after a write that fails, and the new bytes go", async () => {
    const { files, bytes } = bucketOf();
    const first = await files.put("a", one(1), text);
    const broken = async function* () {
      yield one(2);
      throw new Error("the source is cut");
    };
    expect(await rejects(() => files.put("a", broken(), text), "a cut source")).toMatchObject({ message: "the source is cut" });
    expect(await rejects(() => files.put("a", one(3), { ...text, expectedVersion: "old" }), "an old version")).toMatchObject({ code: "VERSION_CONFLICT", conflicts: [{ id: "a", value: first }] });
    expect([await bytes.ids(), await files.get("a", {})]).toEqual([[first.version], { info: first, bytes: one(1) }]);
  });

  it("are of one version, also when a write drops them during the read", async () => {
    let onRead = async (): Promise<void> => undefined;
    const { files } = bucketOf((own) => ({ read: async (...args) => (await onRead(), own.read(...args)) }));
    await files.put("a", one(1), text);
    onRead = async () => {
      onRead = async () => undefined;
      await files.put("a", one(2, 2), text);
    };
    expect(await files.get("a", {})).toMatchObject({ info: { size: 2 }, bytes: one(2, 2) });
  });

  it("stay when the answer to the write of the record is lost, because the record can be in the store", async () => {
    const { time, bytes, records } = bucketOf();
    for (const isInStore of [true, false]) {
      let isCut = false;
      const write: typeof records.write = async (...args) => {
        if (!isCut) return records.write(...args);
        if (isInStore) await records.write(...args);
        throw Object.assign(new Error("cut"), { code: "ECONNRESET" });
      };
      const files = bucketFamily({ ...records, write }, bytes, () => time.now);
      const first = await files.put("a", one(1), text);
      isCut = true;
      expect(await rejects(() => files.put("a", one(2), text), "a lost answer")).toMatchObject({ code: "ECONNRESET" });
      expect((await files.get("a", {}))?.bytes).toEqual(one(isInStore ? 2 : 1));
      isCut = false;
      // The bytes that no record has go with a sweep after a day.
      const { version } = (await files.versions!("a"))[0]!;
      expect(version === first.version).toBe(!isInStore);
      time.now += DAY + 1;
      await files.sweep!();
      expect(await bytes.ids()).toEqual([version]);
    }
  });

  it("wait for the sweep when their drop fails, and the write and the delete have a success answer", async () => {
    let isDown = false;
    const { files, bytes, time } = bucketOf((own) => ({ drop: async (id) => (isDown ? Promise.reject(Object.assign(new Error("down"), { code: "ECONNREFUSED" })) : own.drop(id)) }));
    await files.put("a", one(1), text);
    isDown = true;
    const second = await files.put("a", one(2), text);
    expect(await files.get("a", {})).toEqual({ info: second, bytes: one(2) });
    // The first error of a write goes to the caller, and not the error of the drop after it.
    expect(await rejects(() => files.put("a", one(3), { ...text, expectedVersion: "old" }), "an old version")).toMatchObject({ code: "VERSION_CONFLICT" });
    expect([await files.delete("a", {}), await files.get("a", {}), (await bytes.ids()).length]).toEqual([true, undefined, 3]);
    time.now += DAY + 1;
    expect(await rejects(() => files.sweep!(), "a sweep with no store")).toMatchObject({ code: "ECONNREFUSED" });
    isDown = false;
    await files.sweep!();
    expect(await bytes.ids()).toEqual([]);
  });

  it("give a conflict when the bytes of a file are lost", async () => {
    const { files, bytes } = bucketOf();
    const { version } = await files.put("a", one(1), text);
    await bytes.drop(version);
    expect(await rejects(() => files.get("a", {}), "the read")).toMatchObject({ code: "VERSION_CONFLICT" });
  });
});

describe("the sweep", () => {
  it("removes each file after its time and after its grace time, and the bytes that no record has after a day", async () => {
    const { files, bytes, time } = bucketOf();
    await files.put("ends", one(1), { ...text, seconds: 1 });
    await files.put("grace", one(1), text);
    await files.delete("grace", { graceSeconds: 1 });
    await files.put("later", one(1), text);
    await files.delete("later", { graceSeconds: DAY });
    const kept = await files.put("stays", one(1), text);
    await bytes.write(`${(1_000).toString(36).padStart(9, "0")}-lost`, (async function* () { yield one(1); })());
    expect(await files.sweep!()).toBe(0);
    time.now += 1_000;
    expect([await files.sweep!(), (await bytes.ids()).length]).toEqual([2, 3]);
    time.now += DAY;
    expect([await files.sweep!(), (await bytes.ids()).length]).toEqual([0, 2]);
    expect([await files.restore!("later"), await files.get("stays", {}), await files.list!({ limit: 9 })]).toEqual([true, { info: kept, bytes: one(1) }, [expect.objectContaining({ name: "later" }), kept]]);
  });

  it("keeps a file that a write gives a new time during the sweep", async () => {
    const { files, records, time } = bucketOf();
    await files.put("a", one(1), { ...text, seconds: 1 });
    time.now += 2_000;
    const { page } = records;
    records.page = async (own) => {
      const found = await page!(own);
      await files.put("a", one(2), text);
      return found;
    };
    // The family reads the method at its start, so this test makes a second bucket over the same records.
    const second = bucketFamily(records, memoryFileBytes(), () => time.now);
    expect([await second.sweep!(), (await files.get("a", {}))?.bytes]).toEqual([0, one(2)]);
  });
});

describe("the parts of a store that has fewer methods", () => {
  it("are not there: the list, the sweep and the feed", () => {
    const { read, write } = memoryRecords(() => 0);
    const files = bucketFamily({ read, write }, memoryFileBytes(), () => 0);
    expect([files.list, files.sweep, files.observe]).toEqual([undefined, undefined, undefined]);
  });

  it("list files in many pages when the first pages have deleted files only", async () => {
    const { files } = bucketOf();
    for (const name of ["a", "b", "c", "d", "e"]) await files.put(name, one(1), text);
    for (const name of ["a", "b", "c"]) await files.delete(name, { graceSeconds: 9 });
    expect((await files.list!({ limit: 1 })).map(({ name }) => name)).toEqual(["d"]);
  });

  it("tell a grace delete as a delete, and a restore as a write", async () => {
    const { files } = bucketOf();
    const seen: EntryChange[] = [];
    await files.observe!((change) => seen.push(change));
    const settle = () => new Promise((resolve) => setImmediate(resolve));
    for (const step of [() => files.put("a", one(1), text), () => files.delete("a", { graceSeconds: 9 }), () => files.restore!("a")]) {
      await step();
      await settle();
    }
    expect(seen).toEqual([{ type: "set", name: "a" }, { type: "delete", name: "a" }, { type: "set", name: "a" }]);
  });

  it("have a feed that goes on after a change whose record the store cannot read", async () => {
    let isDown = false;
    const own = memoryRecords(() => 0);
    const read: typeof own.read = async (name) => (isDown ? Promise.reject(new Error("the store is down")) : own.read(name));
    const files = bucketFamily({ ...own, read }, memoryFileBytes(), () => 0);
    const seen: EntryChange[] = [];
    await files.observe!((change) => seen.push(change));
    isDown = true;
    await own.write("lost", "{}", {});
    await new Promise((resolve) => setImmediate(resolve));
    isDown = false;
    await files.put("a", one(1), text);
    await new Promise((resolve) => setImmediate(resolve));
    expect(seen).toEqual([{ type: "set", name: "a" }]);
  });
});
