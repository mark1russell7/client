/**
 * The witness of one read of the lag gate: a process that commits to the same disk and runs no code of the log.
 *
 * It prints `ready` after its first commit. At the end of its input it prints its stalls as one JSON line, and it stops.
 */

import { join } from "node:path";
import { watchEventLoop } from "@mark1russell7/lag/node";
import { openDatabase } from "@mark1russell7/sqlite";
import { type Stall } from "./lag-verdict.ts";

/** A shorter gap is usual on a busy computer, so it is no stall. */
const STALL_MS = 50;

const db = openDatabase(join(process.argv[2]!, "witness.db"));
db.exec("CREATE TABLE plain (id INTEGER PRIMARY KEY, body TEXT NOT NULL)");
const insert = db.prepare("INSERT INTO plain (body) VALUES (?)");
insert.run("first");

const watch = watchEventLoop({ limitMs: STALL_MS });
const timer = setInterval(() => void insert.run("next"), 2);
process.stdin.on("end", () => {
  clearInterval(timer);
  const stalls = watch.span().blocks.map(({ startedAt, durationMs }): Stall => ({ startedAt: performance.timeOrigin + startedAt, durationMs }));
  watch.stop();
  db.close();
  process.stdout.write(`${JSON.stringify(stalls)}\n`);
});
process.stdin.resume();
process.stdout.write("ready\n");
