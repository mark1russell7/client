// The durability switch of the log on one file: the level that SQLite has while it writes a group of events.
import { openDatabase } from "@mark1russell7/sqlite";
import { transaction, type SqlConnection } from "@mark1russell7/sqlite/portable";
import { describe, expect, it } from "vitest";
import { SQLITE_SUPPORT, backendProblems, openLog, type EventTypeEntry } from "./index.js";
import { SITE, START, doc } from "../test/logs.js";
import { ENTRY } from "../test/samples.js";

const NORMAL = 1;
const FULL = 2;

const entry = (durability: string): EventTypeEntry => ({ ...ENTRY, options: { ...(durability === "memory" ? { delivery: { option: "at-most-once" }, retry: { option: "none" }, failure: { option: "skip" } } : {}), durability: { option: durability } } as never });

/** This function opens a log and records the level of the connection when an append writes an event. */
function setup(durability: string, level: number, options: { readonly nested?: "savepoint" } = {}) {
  const db = openDatabase(":memory:");
  db.exec(`PRAGMA synchronous = ${String(level)}`);
  const levels: number[] = [];
  const read = (): number => (db.prepare("PRAGMA synchronous").get() as { synchronous: number }).synchronous;
  db.function("level_probe", () => {
    levels.push(read());
    return 1;
  });
  const log = openLog({ db, catalog: [entry(durability)], now: () => START, ...options });
  db.exec("CREATE TEMP TRIGGER probe AFTER INSERT ON main.events BEGIN SELECT level_probe(); END");
  return { db, log, levels, read };
}

describe("the durability of an append", () => {
  it.each([
    ["file", FULL, NORMAL],
    ["file", NORMAL, NORMAL],
    ["memory", FULL, NORMAL],
    ["sync", NORMAL, FULL],
    ["sync", FULL, FULL],
  ])("writes %s on a connection with the level %i at the level %i, and then puts the level back", (durability, before, during) => {
    const { log, levels, read } = setup(durability, before);
    expect(log.append([doc(1)], SITE)[0]!.kind).toBe("added");
    expect(levels).toEqual([during]);
    expect(read()).toBe(before);
  });

  it("puts the level back after an append that fails", () => {
    const { db, log, read } = setup("sync", NORMAL);
    db.exec("CREATE TEMP TRIGGER stop BEFORE INSERT ON main.events BEGIN SELECT RAISE(ABORT, 'no space'); END");
    expect(() => log.append([doc(1)], SITE)).toThrow(/no space/u);
    expect(read()).toBe(NORMAL);
  });

  it("leaves the level to the transaction of the caller", () => {
    const { db, log, levels } = setup("sync", NORMAL, { nested: "savepoint" });
    transaction(db as SqlConnection, () => log.append([doc(1)], SITE));
    expect(levels).toEqual([NORMAL]);
  });

  it("refuses a type that needs a replica", () => {
    expect(() => setup("replica", FULL)).toThrow(/has no replica/u);
    expect(backendProblems([entry("replica")], SQLITE_SUPPORT)).toEqual([`The type ${ENTRY.type} has the durability replica, and the backend sqlite does not hold it.`]);
    expect(backendProblems([entry("sync")], { ...SQLITE_SUPPORT, retention: [] })).toEqual([`The type ${ENTRY.type} has the retention keep, and the backend sqlite does not hold it.`]);
  });
});
