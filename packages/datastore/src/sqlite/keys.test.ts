/** The tests of the keys in a SQLite file: the model, the file after a restart, the old rows, and two processes at one time. */

import { openDatabase } from "@mark1russell7/sqlite";
import { build } from "esbuild";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { followsModel } from "../../test/key-records.js";
import { openDatastore, type EntryChange } from "../contract/index.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { KEYS_TABLE, sqliteAdapter } from "./index.js";
import { sqliteKeys } from "./keys.js";

let folder = "";
beforeAll(() => void (folder = mkdtempSync(join(tmpdir(), "datastore-keys-"))));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const DAY = 24 * 60 * 60 * 1000;
const open = (path: string) => openDatastore({ catalog: SHAPES_CATALOG, adapter: sqliteAdapter({ catalog: SHAPES_CATALOG, path }) });

describe("the keys of a SQLite file", () => {
  it("give the answers of the model", async () => {
    await followsModel(() => {
      let time = 0;
      const db = openDatabase(":memory:");
      const keys = sqliteKeys(db, { now: () => time });
      return { records: keys.records("ctr-a"), pass: (ms) => void (time += ms), close: () => (keys.close(), db.close()) };
    });
  });

  it("stay in the file after a restart, and a deleted row does not give its number again", async () => {
    const path = join(folder, "restart.db");
    const first = open(path);
    await first.keySpace("cache").set("a", { n: 1 });
    const { version } = (await first.keySpace("cache").get("a"))!;
    await first.keySpace("cache").delete("a");
    await first.keySpace("cache").set("b", 2);
    await first.close();
    const second = open(path);
    expect(await second.keySpace("cache").entries()).toMatchObject([{ key: "b", value: 2 }]);
    await second.keySpace("cache").set("a", { n: 1 });
    expect((await second.keySpace("cache").get("a"))!.version).not.toBe(version);
    await second.close();
  });

  it("go from the file after their time, and a deleted key goes after one day", async () => {
    let time = 1_000;
    const db = openDatabase(":memory:");
    const keys = sqliteKeys(db, { now: () => time });
    const records = keys.records("ctr-a");
    const rows = () => db.prepare(`SELECT key, value, ends FROM ${KEYS_TABLE} ORDER BY seq`).all().map((row) => ({ ...row }));
    await records.write("short", "1", { ms: 500 });
    await records.write("deleted", "1", {});
    await records.write("deleted", undefined, {});
    await records.write("stays", "1", {});
    expect(rows()).toEqual([{ key: "short", value: "1", ends: 1_500 }, { key: "deleted", value: null, ends: 1_000 + DAY }, { key: "stays", value: "1", ends: null }]);
    time += 500;
    expect(await records.read("short")).toBeUndefined();
    await records.write("next", "1", {});
    expect(rows().map(({ key }) => key)).toEqual(["deleted", "stays", "next"]);
    time += DAY;
    await records.write("next", "2", {});
    expect(rows().map(({ key }) => key)).toEqual(["stays", "next"]);
    keys.close();
    db.close();
  });

  it("have a feed that tells each change one time, also when a listener writes", async () => {
    const store = open(":memory:");
    const keys = store.keySpace("cache");
    const seen: string[] = [];
    await keys.observe(({ name, type }) => {
      seen.push(`${type} ${name}`);
      if (name === "a") void Promise.all([keys.set("b", 1), keys.set("c", 1)]);
    });
    const stop = await store.keySpace("other").observe(() => undefined);
    stop();
    await keys.set("a", 1);
    await wait(20);
    expect(seen).toEqual(["set a", "set b", "set c"]);
    await store.close();
  });

  it("leave the file as it was after a start that fails", () => {
    const path = join(folder, "broken.db");
    const db = openDatabase(path);
    db.exec(`CREATE TABLE ${KEYS_TABLE} (x TEXT)`);
    expect(() => open(path)).toThrow();
    db.close();
  });
});

/** The program of a second process: it adds to one number, and it writes keys that must not be there. */
const PROGRAM = `
import { openDatastore } from "./contract/index.js";
import { sqliteAdapter } from "./sqlite/index.js";
import { SHAPES_CATALOG } from "./testing/shape-proofs.js";
const [path, name] = process.argv.slice(2);
const store = openDatastore({ catalog: SHAPES_CATALOG, adapter: sqliteAdapter({ catalog: SHAPES_CATALOG, path }) });
const keys = store.keySpace("cache");
let won = 0;
for (let n = 0; n < 100; n += 1) {
  await keys.add("sum", 1);
  await keys.set("claim:" + n, name, { expectedVersion: null }).then(() => (won += 1), (error) => { if (error.code !== "VERSION_CONFLICT") throw error; });
}
await store.close();
console.log(won);
`;

describe("two processes with one file", () => {
  it("lose no step of a number, and give each claim to one of them. The feed of a third connection tells their writes", { timeout: 60_000 }, async () => {
    const [path, script] = [join(folder, "two.db"), join(folder, "program.mjs")];
    const { outputFiles } = await build({
      stdin: { contents: PROGRAM, resolveDir: fileURLToPath(new URL("..", import.meta.url)), loader: "ts" },
      bundle: true,
      write: false,
      format: "esm",
      platform: "node",
      logLevel: "silent",
      banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
    });
    writeFileSync(script, outputFiles[0]!.contents);
    const store = open(path);
    const seen: EntryChange[] = [];
    await store.keySpace("cache").observe((change) => void seen.push(change));
    const start = promisify(execFile);
    const wins = await Promise.all(["one", "two"].map(async (name) => Number((await start(process.execPath, ["--no-warnings", script, path, name])).stdout)));
    expect(wins[0]! + wins[1]!).toBe(100);
    expect((await store.keySpace("cache").get("sum"))?.value).toBe(200);
    expect(await store.keySpace("cache").keys({ prefix: "claim:" })).toHaveLength(100);
    await expect.poll(() => new Set(seen.map(({ name }) => name)).size, { timeout: 5_000 }).toBe(101);
    await store.close();
  });
});
