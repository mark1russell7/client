/** The tests of a SQLite file of a host: its test, its open for one work, its folder of files, and the end times of its entries. */

import { openDatabase } from "@mark1russell7/sqlite";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withoutAuthorizer } from "../../../test/authorizer.js";
import type { Catalog } from "../../catalog/index.js";
import { DATASTORE_ATTRIBUTES, DATASTORE_SCOPE } from "../../telemetry.js";
import { CONTRACT_CATALOG, PEOPLE } from "../../testing/fixtures.js";
import { SHAPES_CATALOG } from "../../testing/shape-proofs.js";
import { lateFiles } from "./files.js";
import { entryEnds, filesFolderOf, foreignNameIn, makeSqliteFile, sqliteFaultReason, sqliteFileAdapter, testSqliteFile, withSqliteFile, type OpenSqliteFile, type SqliteFileOptions } from "./index.js";

let folder: string;
let path: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "datastore-file-"));
  path = join(folder, "store.db");
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(folder, { recursive: true, force: true });
});

const DOCUMENTS: Catalog = { ...SHAPES_CATALOG, containers: [...SHAPES_CATALOG.containers!, { id: "ctr-pages00000", shape: "document", name: "pages", title: "pages", stored: "s-pages" }] };
const bytes = Uint8Array.from([1, 2, 3]);
const type = "application/octet-stream";
const on = <T>(work: (file: OpenSqliteFile) => Promise<T>, options: Partial<SqliteFileOptions> = {}): Promise<T> => withSqliteFile({ path, catalog: DOCUMENTS, write: true, ...options }, work);

/** This function does SQL text with a second connection, as a different program does. */
function asOther(sql: string): void {
  const db = openDatabase(path, { wal: false });
  db.exec(sql);
  db.close();
}

describe("the file of a store", () => {
  it("makes an empty database one time, in a folder that only its owner reads", () => {
    const own = join(folder, "new", "store.db");
    expect([makeSqliteFile(own), makeSqliteFile(own)]).toEqual([true, false]);
    expect(testSqliteFile(own, { write: true })).toBe("ok");
    if (process.platform !== "win32") expect(statSync(join(folder, "new")).mode & 0o777).toBe(0o700);
  });

  it("tells a file that is not there, a folder, a link and a file of a different format", () => {
    expect(testSqliteFile(path)).toBe("file-missing");
    expect(testSqliteFile(folder)).toBe("not-a-file");
    writeFileSync(path, "This text is not a database. ".repeat(40));
    expect(testSqliteFile(path)).toBe("not-a-database");
    const link = join(folder, "link.db");
    symlinkSync(path, link);
    expect(testSqliteFile(link)).toBe("not-a-file");
  });

  // The user root reads and writes each file, so the modes of a file tell nothing.
  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("tells a file with no access, and a file that the host can only read", () => {
    makeSqliteFile(path);
    chmodSync(path, 0o400);
    expect([testSqliteFile(path), testSqliteFile(path, { write: true })]).toEqual(["ok", "read-only"]);
    chmodSync(path, 0);
    expect(testSqliteFile(path)).toBe("no-access");
  });

  it("tells a lock of a different program, and writes nothing", () => {
    makeSqliteFile(path);
    const other = openDatabase(path, { wal: false });
    other.exec("PRAGMA journal_mode = DELETE; CREATE TABLE a (b); BEGIN EXCLUSIVE");
    try {
      expect(testSqliteFile(path, { busyTimeoutMs: 1 })).toBe("busy");
    } finally {
      other.exec("ROLLBACK");
      other.close();
    }
    const before = readFileSync(path);
    expect(testSqliteFile(path)).toBe("ok");
    expect(readFileSync(path).equals(before)).toBe(true);
    expect(sqliteFaultReason(new Error("a different error"))).toBe("other");
  });
});

describe("the work on a file", () => {
  it("gives the full datastore, a datastore of a part, and the version of a row", async () => {
    const rows = await on(async ({ full, cut, versionOf, revisionOf }) => {
      const people = full.collection("people");
      await people.set(PEOPLE[0]!.id, PEOPLE[0]!);
      const first = (await people.get("p1"))!;
      await people.set("p1", { id: "p1", values: { ...first.values, s_age: 37 } }, { expectedVersion: versionOf(first) });
      const second = (await people.get("p1"))!;
      await expect(people.set("p1", first, { expectedVersion: versionOf(first) })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
      expect(() => cut({ ...CONTRACT_CATALOG, tables: [], columns: [], links: [] }).collection("people")).toThrow(expect.objectContaining({ code: "NO_TABLE" }));
      return [first, second].map((row) => [revisionOf(row), Number.parseInt(versionOf(row).slice(0, 12), 16) + 1]);
    });
    expect(rows.every(([revision, expected]) => revision === expected && Number.isSafeInteger(revision) && revision! > 0)).toBe(true);
    expect(rows[0]![0]).not.toBe(rows[1]![0]);
  });

  it("closes the file after a work that fails, and keeps the journal mode of the file", async () => {
    makeSqliteFile(path);
    asOther("PRAGMA journal_mode = DELETE");
    let kept: OpenSqliteFile | undefined;
    await expect(on(async (file) => Promise.reject(new Error(`stop ${String((kept = file) !== undefined)}`)))).rejects.toThrow("stop true");
    await expect(kept!.full.collection("people").getAll()).rejects.toThrow();
    const db = openDatabase(path, { readOnly: true, wal: false });
    expect(db.prepare("PRAGMA journal_mode").get()).toEqual({ journal_mode: "delete" });
    db.close();
  });

  it("refuses a table of a different program by itself, and follows the catalog with the rule use", async () => {
    asOther('CREATE TABLE "s-people" (_id TEXT PRIMARY KEY, a)');
    await expect(on(async () => "open")).rejects.toMatchObject({ code: "FOREIGN_TABLE", message: expect.stringContaining('"s-people"') });
    await expect(on(async () => "open", { foreign: "use" })).resolves.toBe("open");
  });

  it("tells the first name that a different program uses, for each case of the letters", () => {
    expect(foreignNameIn(CONTRACT_CATALOG, ["garden", "S-Tasks", "S-PEOPLE"])).toBe("s-people");
    expect(foreignNameIn(CONTRACT_CATALOG, ["_DATASTORE_KEYS", "s-people"])?.toLowerCase()).toBe("_datastore_keys");
    // SQLite has two cases only for the letters from A to Z.
    const accented = { ...CONTRACT_CATALOG, tables: CONTRACT_CATALOG.tables.map((table) => (table.stored === "s-people" ? { ...table, stored: "é" } : table)) };
    expect([foreignNameIn(accented, ["É"]), foreignNameIn(accented, ["é"])]).toEqual([undefined, "é"]);
    expect([foreignNameIn(CONTRACT_CATALOG, ["garden"]), foreignNameIn(CONTRACT_CATALOG, [])]).toEqual([undefined, undefined]);
  });

  it("takes the lines of the host in the capability list", () => {
    const line = { level: "core", how: "The core joins the rows.", evidence: "contract" } as const;
    const adapter = sqliteFileAdapter({ path, catalog: CONTRACT_CATALOG, write: true, capabilities: { link: line } });
    expect([adapter.capabilities.link, adapter.capabilities["file-value"].level, adapter.capabilities["document-value"].level]).toEqual([line, "store", "store"]);
    return adapter.close();
  });

  it("opens on a Node.js with no authorizer, with the level none for the texts of a person", async () => {
    await withoutAuthorizer(async () => {
      const adapter = sqliteFileAdapter({ path, catalog: CONTRACT_CATALOG, write: true });
      expect([adapter.native, adapter.capabilities["native-read"].level, adapter.capabilities["native-write"].level]).toEqual([undefined, "none", "none"]);
      await adapter.close();
      await expect(on(async ({ full }) => (await full.documents("pages").set("n1", { a: 1 }), full.documents("pages").get("n1")))).resolves.toMatchObject({ value: { a: 1 } });
    });
  });

  it("gives one operation for the open, with its refusal and with no path", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await on(async () => undefined);
      await expect(on(async () => undefined, { path: join(folder, "none.db"), write: false })).rejects.toThrow();
      await entryEnds({ path, container: { id: "ctr-cache00000", shape: "key" }, names: ["a"] });
      const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === DATASTORE_SCOPE);
      expect(spans.map(({ name, attributes }) => [name, attributes[DATASTORE_ATTRIBUTES.outcome]])).toEqual([["datastore.open", "ok"], ["datastore.open", "error"], ["ends", undefined]]);
      expect(JSON.stringify(spans.map(({ attributes, events, status }) => [attributes, events, status]))).not.toContain(folder);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});

describe("the files of a store", () => {
  it("makes the folder at the first file, and not at a read", async () => {
    const empty = await on(async ({ full }) => {
      const papers = full.bucket("papers");
      return [await papers.get("a"), await papers.list(), await papers.versions("a"), await papers.delete("a"), await papers.restore("a"), await papers.sweep()];
    });
    expect(empty).toEqual([undefined, [], [], false, false, 0]);
    expect(existsSync(filesFolderOf(path))).toBe(false);
    await on(async ({ full }) => full.bucket("papers").put("a", bytes, { type }));
    expect(await on(async ({ full }) => (await full.bucket("papers").get("a"))?.bytes, { write: false })).toEqual(bytes);
  });

  it("does each call of a file on the folder, and tells the change to a listener", async () => {
    await on(async ({ full }) => {
      const history = full.bucket("history");
      const names: string[] = [];
      const stop = await history.observe((change) => void names.push(JSON.stringify(change)));
      await history.put("a", bytes, { type });
      await history.put("a", bytes.slice(1), { type });
      expect((await history.versions("a")).length).toBeGreaterThan(0);
      expect([(await history.list()).length, await history.delete("a"), await history.restore("a"), await history.sweep()]).toEqual([1, true, expect.any(Boolean), expect.any(Number)]);
      await vi.waitFor(() => expect(names.join()).toContain('"a"'));
      stop();
    });
  });

  it("refuses each change of a file in an open for reads only, and hears no change with no folder", async () => {
    await on(async () => undefined);
    await on(async ({ full }) => {
      const papers = full.bucket("papers");
      const refusal = { code: "READ_ONLY" };
      await expect(papers.put("a", bytes, { type })).rejects.toMatchObject(refusal);
      await expect(papers.delete("a")).rejects.toMatchObject(refusal);
      await expect(papers.restore("a")).rejects.toMatchObject(refusal);
      await expect(papers.sweep()).rejects.toMatchObject(refusal);
      const stop = await papers.observe(() => undefined);
      stop();
    }, { write: false });
    expect(existsSync(filesFolderOf(path))).toBe(false);
  });

  it("waits for a lock on the index of the folder only for the time of the options", async () => {
    await on(async ({ full }) => full.bucket("papers").put("a", bytes, { type }));
    const other = openDatabase(join(filesFolderOf(path), "index.db"), { wal: false });
    other.exec("BEGIN IMMEDIATE");
    const start = performance.now();
    try {
      await expect(on(async ({ full }) => full.bucket("papers").put("b", bytes, { type }), { busyTimeoutMs: 20 })).rejects.toThrow("A different program holds a lock");
      // With no option, the wait is 5,000 milliseconds.
      expect(performance.now() - start).toBeLessThan(4_000);
    } finally {
      other.exec("ROLLBACK");
      other.close();
    }
  });

  it("gives the error of a folder that does not open, and tries it again at the next call", async () => {
    await on(async ({ full }) => {
      const papers = full.bucket("papers");
      writeFileSync(filesFolderOf(path), "a file at the place of the folder");
      await expect(papers.list()).rejects.toThrow();
      rmSync(filesFolderOf(path));
      mkdirSync(filesFolderOf(path));
      expect(await papers.list()).toEqual([]);
    });
    writeFileSync(join(folder, "bad.db.files"), "a file");
    await expect(on(async ({ full }) => void (await full.bucket("papers").list().catch(() => undefined)), { path: join(folder, "bad.db") })).resolves.toBeUndefined();
  });

  it("closes with no error while a folder that does not open still opens", async () => {
    writeFileSync(filesFolderOf(path), "a file at the place of the folder");
    const files = lateFiles({ path, write: false, now: Date.now, busyTimeoutMs: 20 });
    const read = expect(files.bucket({ id: "ctr-papers0000", stored: "s-papers" }).get("a", {})).rejects.toThrow();
    await expect(files.close()).resolves.toBeUndefined();
    await read;
  });
});

describe("the end times of entries", () => {
  it("gives the end of a key, a document and a file, and nothing for the others", async () => {
    const start = Date.now();
    const now = (): number => start;
    await on(async ({ full }) => {
      await full.keySpace("cache").set("long", 1, { seconds: 60 });
      await full.keySpace("cache").set("free", 1);
      await full.keySpace("other").set("long", 1, { seconds: 5 });
      await full.documents("pages").set("n1", { a: 1 }, { seconds: 30 });
      await full.bucket("drafts").put("d.txt", bytes, { type });
      await full.bucket("papers").put("p.txt", bytes, { type });
    }, { now });
    const ends = async (id: string, shape: "key" | "document" | "file", names: readonly string[], clock = now) => [...(await entryEnds({ path, container: { id, shape }, names, now: clock }))];
    expect(await ends("ctr-cache00000", "key", ["long", "free", "none"])).toEqual([["long", start + 60_000]]);
    expect(await ends("ctr-pages00000", "document", ["n1"])).toEqual([["n1", start + 30_000]]);
    expect(await ends("ctr-drafts0000", "file", ["d.txt"])).toEqual([["d.txt", start + 1_000]]);
    expect(await ends("ctr-papers0000", "file", ["p.txt"])).toEqual([]);
    // An entry whose time ended can still have its row in the file.
    expect(await ends("ctr-cache00000", "key", ["long"], () => start + 60_000)).toEqual([]);
    expect(await entryEnds({ path, container: { id: "ctr-cache00000", shape: "key" }, names: [] })).toEqual(new Map());
    expect(await entryEnds({ path: join(folder, "none.db"), container: { id: "ctr-cache00000", shape: "key" }, names: ["a"] })).toEqual(new Map());
  });

  it("gives a log record with no path when the read of the end times fails", async () => {
    writeFileSync(path, "a file that is not a database, with text for its first page".repeat(20));
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await expect(entryEnds({ path, container: { id: "ctr-cache00000", shape: "key" }, names: ["secret"] })).rejects.toThrow();
      const logs = (await capture.logRecords()).map(({ body, severityText, attributes }) => ({ body, severityText, attributes }));
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({ severityText: "ERROR", body: expect.stringContaining("The call ends of the store") });
      expect(JSON.stringify(logs)).not.toMatch(new RegExp(`secret|${folder}`));
    } finally {
      unregister();
      await capture.shutdown();
    }
  });
});
