/** The tests of the folder adapter: the guard of the folder, the folders on the disk, and two processes at one time. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { holdRoot } from "@procedures/fs/root";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HAS_AUTHORIZER, withoutAuthorizer } from "../../test/authorizer.js";
import { inProcesses } from "../../test/processes.js";
import { isDatastoreRefusal, openDatastore, type EntryChange } from "../contract/index.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { folderAdapter } from "./index.js";

let parent = "";
beforeAll(() => void (parent = mkdtempSync(join(tmpdir(), "datastore-guard-"))));
afterAll(() => rmSync(parent, { recursive: true, force: true }));

const text = { type: "text/plain" };
const one = (...list: readonly number[]): Uint8Array => Uint8Array.from(list);

/** This function gives the paths of a new folder of a store and of a folder next to it, which no call can change. */
function places() {
  const root = mkdtempSync(join(parent, "store-"));
  const outside = mkdtempSync(join(parent, "outside-"));
  return { root, outside };
}

/** This function opens the files of the container `papers` in a folder. */
async function open(root: string) {
  const store = openDatastore({ catalog: SHAPES_CATALOG, adapter: await folderAdapter({ root }) });
  return { store, files: store.bucket("papers"), place: join(root, "files", store.catalog.containers!.find(({ name }) => name === "papers")!.id) };
}

const REFUSED = { code: "BAD_ROWS", message: "A link in the folder of the store leads out of the folder" };

describe("the guard of the folder", () => {
  it("refuses a name that leaves the folder with two dots or with a full path", async () => {
    const { root, outside } = places();
    writeFileSync(join(outside, "secret.txt"), "secret");
    const { store, files } = await open(root);
    for (const name of ["../outside.txt", "a/../../b", "..", join(outside, "secret.txt")]) {
      expect(await rejects(() => files.put(name, one(1), text), name)).toMatchObject({ code: "BAD_ROWS", problems: [{ row: name, problem: "the name of the file leaves the folder" }] });
      for (const call of [() => files.get(name), () => files.delete(name), () => files.restore(name)]) expect(await rejects(call, name)).toMatchObject({ code: "BAD_ROWS" });
    }
    expect([await files.list(), readdirSync(outside)]).toEqual([[], ["secret.txt"]]);
    await files.put("a/../b", one(1), text);
    expect((await files.list()).map(({ name }) => name)).toEqual(["a/../b"]);
    await store.close();
  });

  it("refuses each call after a link takes the place of the folder of a container", async () => {
    const { root, outside } = places();
    const { store, files, place } = await open(root);
    const { version } = await files.put("a", one(1), text);
    // The folder outside has the same bytes, so a read with no guard gives them, and a drop removes them.
    renameSync(place, join(outside, "bytes"));
    symlinkSync(join(outside, "bytes"), place);
    for (const [what, call] of Object.entries({ get: () => files.get("a"), put: () => files.put("b", one(2), text), delete: () => files.delete("a"), sweep: () => files.sweep() })) {
      const error = await rejects(call, what);
      expect(error, what).toMatchObject(REFUSED);
      expect(isDatastoreRefusal(error)).toBe(true);
    }
    expect(readdirSync(join(outside, "bytes"))).toEqual([version]);
    await store.close();
  });

  it("waits for a file procedure of the same folder, and not for one of another folder", async () => {
    const { root, outside } = places();
    const { store, files } = await open(root);
    await files.put("a", one(1), text);
    let end!: () => void;
    const opened = new Promise<void>((resolve) => (end = resolve));
    const other = holdRoot(outside, "exclusive", () => opened);
    expect(await files.get("a")).toBeDefined();
    const order: string[] = [];
    let started!: () => void;
    const start = new Promise<void>((resolve) => (started = resolve));
    const same = holdRoot(root, "exclusive", async () => {
      started();
      await opened;
      order.push("the file procedure");
    });
    await start;
    const read = files.get("a").then(() => order.push("the store"));
    end();
    await Promise.all([other, same, read]);
    expect(order).toEqual(["the file procedure", "the store"]);
    await store.close();
  });

  it("refuses a write when the folder of the temporary files is a link", async () => {
    const { root, outside } = places();
    symlinkSync(outside, join(root, ".tmp"));
    const { store, files } = await open(root);
    expect(await rejects(() => files.put("a", one(1), text), "the write")).toMatchObject(REFUSED);
    expect([readdirSync(outside), await files.get("a")]).toEqual([[], undefined]);
    await store.close();
  });

  it("refuses to open a folder whose index is a link that leads out, also to a file that is not there", async () => {
    for (const file of ["index.db", "index.db-wal", "index.db-shm"]) {
      const { root, outside } = places();
      symlinkSync(join(outside, "other"), join(root, file));
      expect(await rejects(() => folderAdapter({ root }), file)).toMatchObject(REFUSED);
      expect(readdirSync(outside)).toEqual([]);
    }
  });

  it("permits a link to the folder of the store, and a link that stays in the folder", async () => {
    const { root, outside } = places();
    mkdirSync(join(root, "disk"));
    symlinkSync(join(root, "disk"), join(root, "files"));
    symlinkSync(root, join(outside, "link"));
    const { store, files } = await open(join(outside, "link"));
    await files.put("a", one(1), text);
    expect([(await files.get("a"))?.bytes, readdirSync(join(root, "disk")).length]).toEqual([one(1), 1]);
    await store.close();
  });

  it("refuses a folder that is not there", async () => {
    expect(await rejects(() => folderAdapter({ root: join(parent, "missing") }), "the start")).toMatchObject({ code: "ENOENT" });
  });
});

describe("the files on the disk", () => {
  it("are in one folder for each version, and a delete leaves no empty folder", async () => {
    const { root } = places();
    const { store, files, place } = await open(root);
    const { version } = await files.put("a", one(1, 2), text);
    expect(readdirSync(place)).toEqual([version]);
    const second = await files.put("a", one(3), text);
    expect(readdirSync(place)).toEqual([second.version]);
    await files.delete("a");
    expect(readdirSync(place)).toEqual([]);
    await store.close();
  });

  it("have an adapter that a second close leaves closed", async () => {
    const adapter = await folderAdapter({ root: places().root });
    await adapter.close();
    expect(await adapter.close()).toBeUndefined();
  });

  it("are there after a restart, and a file with bytes that changed on the disk is not given", async () => {
    const { root } = places();
    const first = await open(root);
    const info = await first.files.put("a", one(1, 2), text);
    await first.store.close();
    const { store, files, place } = await open(root);
    expect(await files.get("a")).toEqual({ info, bytes: one(1, 2) });
    const blob = readdirSync(place, { recursive: true, withFileTypes: true }).find((entry) => entry.isFile())!;
    const path = join(blob.parentPath, blob.name);
    expect([...readFileSync(path)]).toEqual([1, 2]);
    writeFileSync(path, one(1, 3));
    expect(await rejects(() => files.get("a"), "the read")).toMatchObject({ code: "bad-hash" });
    expect(existsSync(join(root, "index.db"))).toBe(true);
    await store.close();
  });
});

/** The program of a second process: it claims files, and it writes one file many times. */
const PROGRAM = `
import { openDatastore } from "./contract/index.js";
import { folderAdapter } from "./folder/index.js";
import { SHAPES_CATALOG } from "./testing/shape-proofs.js";
const [root, name] = process.argv.slice(2);
const store = openDatastore({ catalog: SHAPES_CATALOG, adapter: await folderAdapter({ root }) });
const files = store.bucket("papers");
const bytes = new TextEncoder().encode(name);
let won = 0;
for (let n = 0; n < 30; n += 1) {
  await files.put("shared", bytes, { type: "text/plain" });
  await files.put("claim:" + n, bytes, { type: "text/plain", expectedVersion: null }).then(() => (won += 1), (error) => { if (error.code !== "VERSION_CONFLICT") throw error; });
}
await store.close();
console.log(won);
`;

describe("two processes with one folder", () => {
  it("give each claim to one of them, and leave the bytes of the last versions only. The feed of a third one tells their writes", { timeout: 60_000 }, async () => {
    const { root } = places();
    const { store, files, place } = await open(root);
    const seen: EntryChange[] = [];
    await files.observe((change) => void seen.push(change));
    const wins = (await inProcesses(PROGRAM, join(parent, "program.mjs"), [[root, "one"], [root, "two"]])).map(Number);
    expect(wins[0]! + wins[1]!).toBe(30);
    expect(["one", "two"]).toContain(new TextDecoder().decode((await files.get("shared"))?.bytes));
    expect(readdirSync(place)).toHaveLength(31);
    await expect.poll(() => new Set(seen.map(({ name }) => name)).size, { timeout: 5_000 }).toBe(31);
    await store.close();
  });
});

describe("a text on the index of the folder", () => {
  it.runIf(HAS_AUTHORIZER)("gives the files of a container with SQL, and writes nothing", async () => {
    const { root } = places();
    const store = openDatastore({ catalog: SHAPES_CATALOG, adapter: await folderAdapter({ root }), native: { writes: true, record: () => undefined } });
    const files = store.bucket("papers");
    await files.put("a.txt", one(1, 2), text);
    await files.put("b/c.txt", one(1, 2, 3), text);
    const names = "SELECT key AS name FROM _datastore_keys WHERE container = ? AND key LIKE ? ORDER BY key";
    const { id } = store.catalog.containers!.find(({ name }) => name === "papers")!;
    expect(await store.native.read(names, { values: [id, "b/%"] })).toEqual({ rows: [{ name: "b/c.txt" }], more: false });
    expect(await rejects(() => store.native.read("DELETE FROM _datastore_keys"), "a write in a text that reads")).toMatchObject({ code: "READ_ONLY" });
    expect(await rejects(() => store.native.write("DELETE FROM _datastore_keys"), "a write")).toMatchObject({ code: "NO_CAPABILITY", capability: "native-write" });
    expect((await files.list()).map(({ name }) => name)).toEqual(["a.txt", "b/c.txt"]);
    await store.close();
  });

  it("is not there on a Node.js with no authorizer", async () => {
    await withoutAuthorizer(async () => {
      const adapter = await folderAdapter({ root: places().root });
      expect([adapter.native, adapter.capabilities["native-read"].level]).toEqual([undefined, "none"]);
      await adapter.close();
    });
  });
});
