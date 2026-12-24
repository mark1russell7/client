/** The features of a SQLite file: a file that other programs made goes into a catalog, and the catalog makes the same file again. */

import { openDatabase } from "@mark1russell7/sqlite";
import { rejects } from "@mark1russell7/rigor-testkit";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/records.js";
import { openDatastore, type Datastore } from "../contract/index.js";
import { CONTRACT_CATALOG, PEOPLE, TO_CATALOG } from "../testing/fixtures.js";
import { sqliteAdapter } from "./index.js";

const EMPTY: Catalog = { workspace: "features", tables: [], columns: [], links: [] };

/** A file with each kind of a feature that SQLite has, and names that need quotes. */
const DEFINITIONS = `
  CREATE TABLE "plant bed" (id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE, width REAL, height REAL DEFAULT (1 + 1),
    area REAL GENERATED ALWAYS AS (width * height) STORED, label TEXT AS (name || ' (bed)') VIRTUAL,
    CONSTRAINT "wide enough" CHECK (width > 0 AND name <> ')'), CHECK (height > 0)); -- a check with no name stays in the text of its table
  CREATE TABLE plants (id INTEGER PRIMARY KEY, bed INTEGER REFERENCES "plant bed"(id) ON DELETE CASCADE, name TEXT, dead INTEGER DEFAULT 0) STRICT;
  CREATE TABLE log (at INTEGER PRIMARY KEY AUTOINCREMENT, words TEXT);
  CREATE VIRTUAL TABLE words USING fts5(name);
  CREATE UNIQUE INDEX "live name" ON plants (lower(name), bed DESC) WHERE dead = 0;
  CREATE INDEX by_bed ON plants (bed);
  CREATE VIEW live (name, bed) AS SELECT p.name, b.name FROM plants p JOIN "plant bed" b ON b.id = p.bed WHERE p.dead = 0;
  CREATE VIEW counts AS SELECT bed, count(*) AS n FROM live GROUP BY bed;
  CREATE TRIGGER planted AFTER INSERT ON plants WHEN NEW.name IS NOT NULL BEGIN INSERT INTO log (words) VALUES ('new; ' || NEW.name); INSERT INTO words (name) VALUES (NEW.name); END;
  CREATE TRIGGER "through the view" INSTEAD OF INSERT ON live BEGIN INSERT INTO plants (name, bed) SELECT NEW.name, id FROM "plant bed" WHERE name = NEW.bed; END;
`;

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "features-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const open = (path: string, catalog: Catalog): Datastore<Catalog> => openDatastore({ catalog, adapter: sqliteAdapter({ catalog, path }), changes: TO_CATALOG, features: true });

/** This function does some work on the file with no adapter. */
function onFile<T>(path: string, work: (db: ReturnType<typeof openDatabase>) => T): T {
  const db = openDatabase(path);
  try {
    return work(db);
  } finally {
    db.close();
  }
}

/** This function uses each feature of the file, and gives what the store did. */
function behaviour(path: string): unknown {
  return onFile(path, (db) => {
    const fails = (sql: string): string => {
      try {
        db.exec(sql);
        return "done";
      } catch (error) {
        return (error as Error).message;
      }
    };
    db.exec(`INSERT INTO "plant bed" (name, width) VALUES ('north', 3)`);
    db.exec("INSERT INTO live (name, bed) VALUES ('Fern', 'NORTH')");
    return {
      refused: [`INSERT INTO "plant bed" (name, width) VALUES ('x', 0)`, `INSERT INTO "plant bed" (name, width, height) VALUES ('x', 1, 0)`, "INSERT INTO plants (name, bed) VALUES ('FERN', 1)"].map(fails),
      beds: db.prepare(`SELECT area, label FROM "plant bed"`).all(),
      rows: ["SELECT * FROM counts", "SELECT * FROM log", "SELECT name FROM words WHERE words MATCH 'fern'"].map((sql) => db.prepare(sql).all()),
    };
  });
}

describe("a Node.js with no authorizer", () => {
  it("has no text of a person, because no session holds it to reads", async () => {
    const db = openDatabase(":memory:");
    const prototype = Object.getPrototypeOf(db) as { setAuthorizer?: unknown };
    db.close();
    const { setAuthorizer } = prototype;
    prototype.setAuthorizer = undefined;
    try {
      const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG });
      expect([adapter.native, adapter.capabilities["native-read"].level, adapter.capabilities["native-write"].level]).toEqual([undefined, "none", "none"]);
      const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter, native: { writes: true, record: () => undefined } });
      expect(await rejects(() => store.native.read("SELECT 1"), "a read")).toMatchObject({ code: "NO_CAPABILITY", capability: "native-read" });
      expect(await rejects(() => store.native.write("SELECT 1"), "a write")).toMatchObject({ code: "NO_CAPABILITY", capability: "native-write" });
      await store.close();
    } finally {
      prototype.setAuthorizer = setAuthorizer;
    }
  });
});

describe("the features of a SQLite file", () => {
  it("come back from an import and an export of a file with each of them", async () => {
    const [first, second] = [join(folder, "first.db"), join(folder, "second.db")];
    onFile(first, (db) => db.exec(DEFINITIONS));
    const source = open(first, EMPTY);
    const features = await source.features();
    await source.close();
    expect(features.map(({ kind, stored }) => `${kind} ${stored}`)).toEqual([
      "table log",
      "table plant bed",
      "table plants",
      "table words",
      "view counts",
      "view live",
      "check wide enough",
      "generated area",
      "generated label",
      "index by_bed",
      "index live name",
      "trigger planted",
      "trigger through the view",
    ]);
    expect(features.find(({ stored }) => stored === "live name")).toMatchObject({ kind: "index", unique: true, text: "(lower(name), bed DESC)", where: "dead = 0", dialect: "sqlite" });
    expect(features.find(({ stored }) => stored === "wide enough")).toMatchObject({ kind: "check", text: "width > 0 AND name <> ')'" });
    expect(features.find(({ stored }) => stored === "area")).toMatchObject({ kind: "generated", type: "REAL", text: "width * height", kept: true });

    const catalog: Catalog = { ...EMPTY, features };
    const target = open(second, EMPTY);
    expect(await target.change([catalog])).toMatchObject({ ok: true });
    expect(await target.features()).toEqual(features);
    await target.close();
    expect(behaviour(second)).toEqual(behaviour(first));
    // A second open with the same catalog changes nothing, and the first file takes the catalog that came from it.
    for (const path of [first, second]) {
      const again = open(path, catalog);
      expect(await again.features()).toEqual(features);
      await again.close();
    }
  });

  it("are of a table of the catalog too, and stay after a change that makes the table again", async () => {
    const path = join(folder, "own.db");
    const people = CONTRACT_CATALOG.tables.find(({ name }) => name === "people")!;
    const feature = (id: string, kind: string, name: string, fields: object) => ({ id: `fea-${id}`, kind, name, stored: name, dialect: "sqlite", container: people.id, ...fields });
    const catalog = {
      ...CONTRACT_CATALOG,
      features: [
        feature("check00000", "check", "adult", { text: "s_age >= 18" }),
        feature("generated0", "generated", "initial", { type: "TEXT", text: "substr(s_name, 1, 1)", kept: false }),
        feature("index00000", "index", "by initial", { text: "(initial)", where: "s_active = 1" }),
        feature("trigger000", "trigger", "shout", { event: "AFTER INSERT", text: `BEGIN UPDATE "s-people" SET s_page = upper(NEW.s_name) WHERE _id = NEW._id; END` }),
        { ...feature("view000000", "view", "names", { text: 'AS SELECT _id AS id, initial, s_page FROM "s-people"' }), container: undefined },
      ].map(({ container, ...record }) => (container === undefined ? record : { ...record, container })),
    } as unknown as Catalog;
    const store = open(path, CONTRACT_CATALOG);
    await store.collection("people").set("p1", PEOPLE[0]!);
    expect(await store.change([catalog])).toMatchObject({ ok: true });
    expect((await store.features()).map(({ id }) => id).sort()).toEqual(catalog.features!.map(({ id }) => id).sort());
    expect(await rejects(() => store.collection("people").set("p2", { id: "p2", values: { s_name: "Kid", s_age: 3 } }), "a row that breaks a check")).toMatchObject({ message: expect.stringContaining("adult") });
    await store.collection("people").set("p3", { id: "p3", values: { s_name: "Eve", s_age: 30 } });
    const names = () => onFile(path, (db) => db.prepare("SELECT * FROM names ORDER BY id").all());
    expect(names()).toEqual([{ id: "p1", initial: "A", s_page: "https://example.com/ada" }, { id: "p3", initial: "E", s_page: "EVE" }]);

    // A new text of a check copies the table. The other parts of the table and the view stay.
    const looser = { ...catalog, features: catalog.features!.map((record) => (record.kind === "check" ? { ...record, text: "s_age >= 10" } : record)) };
    expect(await store.change([looser])).toMatchObject({ ok: true });
    expect((await store.features()).map(({ id }) => id).sort()).toEqual(catalog.features!.map(({ id }) => id).sort());
    await store.collection("people").set("p4", { id: "p4", values: { s_name: "Teen", s_age: 12 } });
    expect(names()).toHaveLength(3);
    // A dropped feature leaves the store, and the rows stay.
    const dropped = { ...looser, features: looser.features!.map((record) => ({ ...record, dropped: true as const })) };
    expect(await store.change([dropped])).toMatchObject({ ok: true });
    expect(await store.features()).toEqual([]);
    expect(await store.collection("people").size()).toBe(3);
    await store.close();
  });

  it("refuse a kind that SQLite does not have, a text of a different store and a change with no right", async () => {
    const path = join(folder, "refused.db");
    const store = open(path, EMPTY);
    const make = (fields: object) => store.change([{ ...EMPTY, features: [{ id: "fea-one0000000", name: "one", stored: "one", dialect: "sqlite", ...fields }] } as unknown as Catalog]);
    for (const [kind, fields] of [["sequence", { dialect: undefined, sequence: { start: "1" } }], ["kept-view", { text: "AS SELECT 1" }], ["routine", { routine: "function", text: "() RETURNS int" }]] as const) {
      const { dialect, ...rest } = { dialect: "sqlite", ...fields } as { dialect?: string };
      expect(await rejects(() => make({ kind, ...rest, ...(dialect === undefined ? {} : { dialect }) }), kind)).toMatchObject({ code: "NO_CAPABILITY", capability: `feature-${kind}`, message: expect.stringContaining("SQLite") });
    }
    expect(await rejects(() => make({ kind: "view", text: "AS SELECT 1", dialect: "postgresql" }), "a different dialect")).toMatchObject({ code: "BAD_CATALOG", message: expect.stringContaining("postgresql") });
    expect(await rejects(() => make({ kind: "view", text: "AS SELECT 1; DROP TABLE x" }), "two statements")).toMatchObject({ code: "BAD_CATALOG", message: expect.stringContaining("semicolon") });
    await store.close();
    const closed = openDatastore({ catalog: EMPTY, adapter: sqliteAdapter({ catalog: EMPTY }), changes: TO_CATALOG });
    const view = { ...EMPTY, features: [{ id: "fea-one0000000", kind: "view", name: "one", stored: "one", dialect: "sqlite", text: "AS SELECT 1" }] } as unknown as Catalog;
    expect(await rejects(() => closed.change([view]), "no right")).toMatchObject({ code: "NO_RIGHT", capability: "feature-view" });
    await closed.close();
  });
});
