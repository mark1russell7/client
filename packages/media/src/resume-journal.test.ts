/** The records of the journal that no page can read, and the reads of the journal during a start of the old uploads. */

import { fakeWallClock } from "@mark1russell7/algebra/clock";
import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { sha256Hex } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { IDBFactory } from "fake-indexeddb";
import { expect, it } from "vitest";
import { bytesOf, documentWith } from "../test/fixtures/media.js";
import { createOwnerToken } from "./media-store.js";
import { createMediaModule } from "./module.js";
import { DEFAULT_UPLOAD_AGE_MS, DEFAULT_UPLOAD_DATABASE, indexedDbUploadJournal, memoryUploadJournal, resumeUploads, type MediaUploadJournal, type OpenMediaUpload } from "./resume.js";
import { mediaStore } from "./store.js";
import type { MediaCall } from "./upload.js";

const START = 1_700_000_000_000;

const openUpload = (name: string, seed: number): OpenMediaUpload => {
  const bytes = bytesOf(100, seed);
  return { name, token: createOwnerToken(), document: documentWith(bytes), files: [{ id: sha256Hex(bytes), source: new Blob([bytes]) }], stored: false, at: START + seed };
};

/** The names of all records of the database, with no check of the journal. */
const storedNames = (indexedDB: InstanceType<typeof IDBFactory>): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const opened = indexedDB.open(DEFAULT_UPLOAD_DATABASE);
    opened.onerror = () => reject(opened.error);
    opened.onsuccess = () => {
      const names = opened.result.transaction("uploads").objectStore("uploads").getAllKeys();
      names.onsuccess = () => {
        opened.result.close();
        resolve(names.result);
      };
    };
  });

it("removes each record that it cannot read after the age limit, and a record with no time", async () => {
  const indexedDB = new IDBFactory();
  const wall = fakeWallClock(START);
  const journal = indexedDbUploadJournal({ indexedDB, wall });
  const good = openUpload("good", 1);
  const old = START - DEFAULT_UPLOAD_AGE_MS;
  const wrong = { new: { ...good, token: "x" }, edge: { ...good, token: "x", at: old }, old: { ...good, token: "x", at: old - 1 }, "no-time": { ...good, at: "now" } };
  for (const [name, record] of Object.entries(wrong)) await journal.put({ ...record, name } as unknown as OpenMediaUpload);
  await journal.put(good);
  // A readable record stays at each age: the start of the uploads applies the limit of its caller.
  await journal.put({ ...good, name: "good-and-old", at: 1 });
  expect((await journal.list()).map(({ name }) => name)).toEqual(["good-and-old", "good"]);
  expect(await storedNames(indexedDB)).toEqual(["edge", "good", "good-and-old", "new"]);
  wall.set(START + 1);
  await journal.list();
  expect(await storedNames(indexedDB)).toEqual(["good", "good-and-old", "new"]);
});

it("reads the full journal one time, and then only the record of each upload", async () => {
  for (const make of [() => memoryUploadJournal(), () => indexedDbUploadJournal({ indexedDB: new IDBFactory() })]) {
    const registry = createRegistry(createMediaModule({ store: mediaStore(blobStore(memoryBytes())) }));
    const call: MediaCall = async (path, input) => outputValue(await invokePath([...path], input, { registry }), [...path]);
    const inner: MediaUploadJournal = make();
    const reads: string[] = [];
    const journal: MediaUploadJournal = { ...inner, list: () => (reads.push("list"), inner.list()), get: (name) => (reads.push(name), inner.get!(name)) };
    for (const [at, name] of ["a", "b", "c"].entries()) await journal.put(openUpload(name, at + 1));
    expect((await resumeUploads(call, { journal, wall: fakeWallClock(START) })).map(({ state }) => state)).toEqual(["done", "done", "done"]);
    expect(reads).toEqual(["list", "a", "b", "c"]);
  }
});

it("operates with a journal of a host that has no read of one record", async () => {
  const registry = createRegistry(createMediaModule({ store: mediaStore(blobStore(memoryBytes())) }));
  const call: MediaCall = async (path, input) => outputValue(await invokePath([...path], input, { registry }), [...path]);
  const { get: _get, ...journal } = memoryUploadJournal();
  await journal.put(openUpload("a", 1));
  expect(await resumeUploads(call, { journal, wall: fakeWallClock(START) })).toMatchObject([{ name: "a", state: "done" }]);
  expect(await journal.list()).toEqual([]);
});
