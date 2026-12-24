/**
 * One read of the lag gate, in its own process: `node bench/lag-child.ts --arm=<arm> --plant=<plant>`.
 *
 * The arms have the same events and the same commits:
 *
 * - **thread**: the log of `openLogThread`, which a server uses.
 * - **direct**: the log of `openLog` on the event loop.
 * - **base**: bare SQLite on the event loop, with no code of the log. Its blocks are waits for the disk.
 *
 * The child starts a witness (`lag-witness.ts`) and prints one JSON line for `freshArms` of `@mark1russell7/rigor-bench`.
 * The field `read` of the line is the `LagRead`.
 */

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { watchEventLoop } from "@mark1russell7/lag/node";
import { openDatabase } from "@mark1russell7/sqlite";
import { followStep, openLog } from "../dist/index.js";
import { openLogThread } from "../dist/thread.js";
import { appender, entry, events } from "./gate-events.ts";
import { BLOCK_LIMIT_MS, stallOf, type LagRead, type Stall } from "./lag-verdict.ts";

const ROUNDS = 200;

/** The work of one arm: one round, and the end. */
interface Arm {
  readonly round: () => unknown;
  readonly close: () => unknown;
}

const ARMS: Readonly<Record<string, (path: string) => Arm | Promise<Arm>>> = {
  async thread(path) {
    const log = await openLogThread({ path, catalog: [entry], now: Date.now });
    let cursor = await log.head();
    return {
      async round() {
        await log.append(events(10), appender);
        const page = await log.read({ topic: { types: ["*"] }, cursor, readable: "all" });
        if (page.tag === "err" || page.value.events.length !== 10) throw new Error("The read after an append did not give its 10 events.");
        cursor = page.value.next;
      },
      close: () => log.close(),
    };
  },
  direct(path) {
    const db = openDatabase(path);
    const log = openLog({ db, catalog: [entry], now: Date.now });
    let cursor = log.head();
    return {
      round() {
        log.append(events(10), appender);
        const result = followStep(log, { topic: { types: ["*"] }, cursor, readable: "all" });
        if (result.kind === "events") cursor = result.cursor;
      },
      close: () => void db.close(),
    };
  },
  base(path) {
    const db = openDatabase(path);
    db.exec("CREATE TABLE plain (id INTEGER PRIMARY KEY, body TEXT NOT NULL)");
    const insert = db.prepare("INSERT INTO plain (body) VALUES (?)");
    return {
      round() {
        db.exec("BEGIN IMMEDIATE");
        for (const event of events(10)) insert.run(JSON.stringify(event));
        db.exec("COMMIT");
      },
      close: () => void db.close(),
    };
  },
};

/** The planted blocks of the broken arms. Each one holds the event loop for two limits. */
const PLANTS: Readonly<Record<string, () => void>> = {
  none() {},
  work() {
    const until = performance.now() + 2 * BLOCK_LIMIT_MS;
    while (performance.now() < until);
  },
  wait: () => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2 * BLOCK_LIMIT_MS),
};

/** This function starts the witness, and gives the function that stops it and reads its stalls. */
async function startWitness(folder: string): Promise<() => Promise<readonly Stall[]>> {
  const child = spawn(process.execPath, [fileURLToPath(new URL("lag-witness.ts", import.meta.url)), folder], { stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const line = async (): Promise<string> => {
    const next = await lines.next();
    if (next.done === true) throw new Error("The witness stopped before its answer.");
    return next.value;
  };
  await line();
  return async () => {
    child.stdin.end();
    return JSON.parse(await line()) as Stall[];
  };
}

const { arm = "", plant = "none" } = parseArgs({ options: { arm: { type: "string" }, plant: { type: "string" } } }).values;
const open = ARMS[arm];
const block = PLANTS[plant];
if (open === undefined || block === undefined) throw new Error(`The arm "${arm}" with the plant "${plant}" does not exist.`);

const folder = mkdtempSync(join(tmpdir(), "eventlog-lag-"));
try {
  const { round, close } = await open(join(folder, "arm.db"));
  const stop = await startWitness(folder);
  const watch = watchEventLoop({ limitMs: BLOCK_LIMIT_MS });
  for (let index = 0; index < ROUNDS; index += 1) {
    await round();
    if (index === ROUNDS / 2) block();
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  const { longestMs, blocks } = watch.span();
  watch.stop();
  const stalls = await stop();
  await close();
  const read: LagRead = {
    longestMs,
    blocks: blocks.map(({ startedAt, durationMs, cpuMs }) => ({ durationMs, cpuMs, stallMs: stallOf({ startedAt: performance.timeOrigin + startedAt, durationMs }, stalls) })),
  };
  process.stdout.write(`${JSON.stringify({ ms: longestMs, read })}\n`);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
