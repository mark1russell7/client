/** The tests of the shelf of open uploads. IndexedDB is `fake-indexeddb`, and the locks wait as the Web Locks API does. */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { IDBFactory, IDBKeyRange, IDBObjectStore } from "fake-indexeddb";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { uploadShelf, type ShelfEnv, type ShelfUpload, type UploadShelf } from "./shelf.js";
import { MEDIA_ATTRIBUTES, MEDIA_JOURNAL_EVENT } from "./telemetry.js";

const DATABASE = "app-uploads:reader9c4e";
const SHA = "a".repeat(64);

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
beforeAll(() => {
  unregister = capture.register();
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await capture.reset();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
});

/** The false browser: its databases, its marks and its locks. A second shelf on it is a second tab. */
function browserOf() {
  const items = new Map<string, string>();
  const queues = new Map<string, Promise<void>>();
  const locks = {
    request(name: string, run: () => Promise<void>): Promise<void> {
      const held = (queues.get(name) ?? Promise.resolve()).then(run);
      queues.set(name, held.catch(() => undefined));
      return held;
    },
  };
  const localStorage = { setItem: (name: string, value: string) => void items.set(name, value), removeItem: (name: string) => void items.delete(name) };
  const indexedDB = new IDBFactory();
  return { items, indexedDB, env: { indexedDB, localStorage, navigator: { locks } } };
}

const shelfOn = (env: ShelfEnv, database = DATABASE): UploadShelf => uploadShelf({ database, env })!;
const uploadOf = (name: string, more: Partial<ShelfUpload> = {}): ShelfUpload => ({
  name,
  token: "t".repeat(32),
  to: { message: "m1" },
  at: 1000,
  files: [{ sha256: SHA, name: "a.txt", type: "text/plain", bytes: new Blob(["abc"]) }],
  ...more,
});
const partOf = (name: string, part: number) => ({ name, sha256: SHA, part, etag: `e${part}`, upload: "u1" });

/** This function gives the steps of the failures in the log. */
const failedSteps = async (): Promise<unknown[]> => (await capture.logRecords()).filter(({ eventName }) => eventName === MEDIA_JOURNAL_EVENT).map(({ attributes }) => attributes[MEDIA_ATTRIBUTES.journalStep]);

describe("uploadShelf", () => {
  it("gives an upload with its bytes and its parts to a new page, and has no mark after the last drop", async () => {
    const { env, items } = browserOf();
    const first = shelfOn(env);
    expect([await first.save(uploadOf("one")), await first.save(uploadOf("two"))]).toEqual([true, true]);
    await first.addPart(partOf("one", 0));
    await first.addPart(partOf("two", 3));

    const second = shelfOn(env);
    expect(await second.names()).toEqual(["one", "two"]);
    const { upload, parts } = (await second.get("one"))!;
    expect(upload).toMatchObject({ token: "t".repeat(32), to: { message: "m1" }, at: 1000, files: [{ name: "a.txt" }] });
    expect(new TextDecoder().decode(await upload.files[0]!.bytes.arrayBuffer())).toBe("abc");
    expect(parts).toEqual([partOf("one", 0)]);

    await second.drop("one");
    expect([...items.keys()]).toEqual([DATABASE]);
    expect([await second.get("one"), (await second.get("two"))!.parts]).toEqual([undefined, [partOf("two", 3)]]);
    await second.drop("two");
    expect([...items.keys()]).toEqual([]);
    // The parts of a dropped upload are gone too: a new upload with the name has none.
    await second.save(uploadOf("two"));
    expect((await second.get("two"))!.parts).toEqual([]);
    expect(await failedSteps()).toEqual([]);
  });

  it("keeps the uploads of two persons apart", async () => {
    const { env } = browserOf();
    await shelfOn(env, "a").save(uploadOf("one"));
    expect([await shelfOn(env, "a").names(), await shelfOn(env, "b").names()]).toEqual([["one"], []]);
  });

  it("leaves no open connection, so a sign-out can delete the database at once", async () => {
    const { env, indexedDB } = browserOf();
    const shelf = shelfOn(env);
    await shelf.save(uploadOf("one"));
    await shelf.names();
    const deleted = await new Promise((resolve) => {
      const request = indexedDB.deleteDatabase(DATABASE);
      request.onblocked = () => resolve("blocked");
      request.onsuccess = () => resolve("deleted");
    });
    expect(deleted).toBe("deleted");
  });

  it("gives false for a file with no bytes to read, and does not write it", async () => {
    const { env, items } = browserOf();
    expect(await shelfOn(env).save(uploadOf("one", { files: [{ sha256: SHA, name: "a", type: "", bytes: { size: 3 } as never }] }))).toBe(false);
    expect(items.size).toBe(0);
  });

  it("does not stop the upload when the device refuses a write, and logs each failure with no name and no token", async () => {
    const { env, items } = browserOf();
    const shelf = shelfOn(env);
    // IndexedDB cannot copy a function, so the transaction ends with an error, as with a full device.
    expect(await shelf.save(uploadOf("secret-one", { to: { run: () => undefined } }))).toBe(false);
    await shelf.addPart({ ...partOf("secret-one", 0), etag: (() => undefined) as never });
    expect(await failedSteps()).toEqual(["put", "part"]);
    const logs = JSON.stringify((await capture.logRecords()).map(({ body, attributes }) => [body, attributes]));
    expect([logs.includes("secret-one"), logs.includes("tttt")]).toEqual([false, false]);
    // The next page finds no upload, and removes the mark.
    expect(items.size).toBe(1);
    expect(await shelf.names()).toEqual([]);
    expect(items.size).toBe(0);
  });

  it("keeps the mark and logs the step when the database does not open", async () => {
    const { env, items } = browserOf();
    await shelfOn(env).save(uploadOf("one"));
    const open = () => {
      const request = { error: new Error("no database"), onerror: undefined as (() => void) | undefined };
      queueMicrotask(() => request.onerror?.());
      return request;
    };
    const broken = shelfOn({ ...env, indexedDB: { open } });
    expect(await broken.names()).toEqual([]);
    await broken.drop("one");
    expect([items.size, await failedSteps()]).toEqual([1, ["list", "remove"]]);
    await expect(broken.get("one")).rejects.toThrow("no database");
  });

  it("logs the step of a read that fails", async () => {
    const { env } = browserOf();
    const open = () => {
      const request = { error: new Error("no database"), onerror: undefined as (() => void) | undefined };
      queueMicrotask(() => request.onerror?.());
      return request;
    };
    await expect(shelfOn({ ...env, indexedDB: { open } }).get("one")).rejects.toThrow("no database");
    expect(await failedSteps()).toEqual(["get"]);
  });

  it("reads and removes only the parts of one upload, with the key ranges of the browser and without them", async () => {
    const { env } = browserOf();
    const getAll = vi.spyOn(IDBObjectStore.prototype, "getAll");
    const getAllKeys = vi.spyOn(IDBObjectStore.prototype, "getAllKeys");
    try {
      for (const full of [{ ...env, IDBKeyRange }, env]) {
        const shelf = shelfOn(full);
        // The names have the name of the first upload as their start, or sort directly before and after it.
        const names = ["a", "a\u0000", "a b", "aa", "b"];
        for (const name of names) {
          await shelf.save(uploadOf(name));
          for (const part of [0, 1]) await shelf.addPart(partOf(name, part));
        }
        getAll.mockClear();
        getAllKeys.mockClear();
        expect((await shelf.get("a"))!.parts).toEqual([partOf("a", 0), partOf("a", 1)]);
        await shelf.drop("a");
        // With the ranges, no call reads each part: a read has a range, and the only list of keys is the list of the uploads.
        if (full !== env) expect([getAll.mock.calls.map(([range]: readonly unknown[]) => range instanceof IDBKeyRange), getAllKeys.mock.calls.length]).toEqual([[true], 1]);
        for (const name of names.slice(1)) expect((await shelf.get(name))!.parts).toEqual([partOf(name, 0), partOf(name, 1)]);
        await shelf.save(uploadOf("a"));
        expect((await shelf.get("a"))!.parts).toEqual([]);
      }
    } finally {
      getAll.mockRestore();
      getAllKeys.mockRestore();
    }
  });

  it("keeps the mark when one tab takes off the last upload and another tab saves one at the same time", async () => {
    for (const end of ["drop", "names"] as const) {
      const { env, items } = browserOf();
      const [first, second] = [shelfOn(env), shelfOn(env)];
      if (end === "drop") await first.save(uploadOf("one"));
      const [, saved] = await Promise.all([end === "drop" ? first.drop("one") : first.names(), second.save(uploadOf("two"))]);
      expect([end, saved, await second.names(), [...items.keys()]]).toEqual([end, true, ["two"], [DATABASE]]);
    }
  });

  it("gives no upload for a record of another version of the app", async () => {
    const { env } = browserOf();
    const shelf = shelfOn(env);
    await shelf.save(uploadOf("one"));
    await shelf.save({ name: "old", files: [] } as never);
    expect([await shelf.get("old"), (await shelf.get("one"))?.upload.name]).toEqual([undefined, "one"]);
  });

  it("lets a second tab send an upload only after the first tab ends", async () => {
    const { env } = browserOf();
    const steps: string[] = [];
    let end = (): void => undefined;
    const first = shelfOn(env).hold("one", async () => {
      steps.push("first starts");
      await new Promise<void>((resolve) => (end = resolve));
      steps.push("first ends");
    });
    const second = shelfOn(env).hold("one", async () => void steps.push("second starts"));
    const other = shelfOn(env).hold("two", async () => void steps.push("other name"));
    await other;
    expect(steps).toEqual(["first starts", "other name"]);
    end();
    await Promise.all([first, second]);
    expect(steps).toEqual(["first starts", "other name", "first ends", "second starts"]);
  });

  it("is not there without one of the three parts of a browser", () => {
    const { env } = browserOf();
    for (const part of ["indexedDB", "localStorage", "navigator"]) expect(uploadShelf({ database: "a", env: { ...env, [part]: undefined } })).toBeUndefined();
    expect(uploadShelf({ database: "a", env: { ...env, navigator: {} } })).toBeUndefined();
    const blocked = {
      get indexedDB(): unknown {
        throw new Error("SecurityError");
      },
    };
    expect(uploadShelf({ database: "a", env: blocked })).toBeUndefined();
  });

  it("reads the global scope when the caller gives no browser", async () => {
    const { env } = browserOf();
    for (const [name, value] of Object.entries(env)) vi.stubGlobal(name, value);
    const shelf = uploadShelf({ database: "global" })!;
    expect([await shelf.save(uploadOf("one")), await shelf.names()]).toEqual([true, ["one"]]);
  });
});
