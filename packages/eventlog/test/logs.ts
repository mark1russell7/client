/** The log, the events and the producer that the tests of the second slice share. */

import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "@mark1russell7/sqlite";
import { buildEvent, openLog, type Appender, type EventEnvelope, type EventTypeEntry, type Log, type LogOptions } from "../src/index.js";
import { ENTRY, FACT, valueOf } from "./samples.js";

export const DAY_MS: number = 86_400_000;

export const START: number = Date.parse(FACT.time) + 60_000;

export const SITE: Appender = { producer: "site", authtype: "service", authid: "site" };

/** The sample entry with a retention of one day. */
export const SHORT_ENTRY: EventTypeEntry = { ...ENTRY, retention: { maxAgeDays: 1 } };

/** This function gives the sample event of a number. */
export function doc(n: number, options: { readonly workspace?: string; readonly time?: number; readonly title?: string } = {}): EventEnvelope {
  const { workspace = "example", time, title = "Notes" } = options;
  return valueOf(
    buildEvent(ENTRY, { ...FACT, workspace, time: time === undefined ? FACT.time : new Date(time).toISOString(), subject: `document/${String(n)}`, data: { id: String(n), version: 1, title } }),
  );
}

/** This function opens a log on a database in memory, with a clock that a test moves. */
export function testLog(options: Partial<LogOptions> = {}): { readonly log: Log; readonly db: DatabaseSync; readonly clock: { now: number } } {
  const db = openDatabase(":memory:");
  const clock = { now: START };
  return { log: openLog({ db, catalog: [ENTRY], now: () => clock.now, ...options }), db, clock };
}

/** This function gives the ids of each event that a read of each type gives. */
export function idsOf(log: Log): string[] {
  const page = log.read({ topic: { types: ["*"] }, readable: "all", limit: 1000 });
  if (page.tag === "err") throw new Error("the log does not know the cursor");
  return page.value.events.map((event) => event.id);
}
