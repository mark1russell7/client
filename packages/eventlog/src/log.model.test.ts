// The model test and the stop test of the log. The stop test starts a child process and stops it during its appends,
// so it runs in the CI of the repository, where `pnpm build` comes first: the child imports the built entry.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { openDatabase } from "@mark1russell7/sqlite";
import type { Result } from "@mark1russell7/optional";
import { pathToFileURL } from "node:url";
import { step, runModel, type Step } from "@mark1russell7/rigor-testkit/model";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildEvent, decodeCursor, encodeCursor, openLog, type Appender, type EventEnvelope, type Log } from "./index.js";
import { ENTRY, FACT, valueOf } from "../test/samples.js";

const NOW: number = Date.parse("2026-03-04T05:07:07.089Z");
const SITE: Appender = { producer: "site", authtype: "service", authid: "site" };

/** This function gives the value of a good result of the log. It throws on an error. */
function okOf<T>(result: Result<T, unknown>): T {
  if (result.tag === "err") throw new Error(`an error where the test expects a value: ${String(result.error)}`);
  return result.value;
}

/** This function gives a document event: a number, a workspace and a title. Two titles of one number have one id. */
function doc(n: number, workspace: string, title: string): EventEnvelope {
  return valueOf(buildEvent(ENTRY, { ...FACT, workspace, subject: `document/${String(n)}`, data: { id: String(n), version: 1, title } }));
}

/** The model: the ids in the order of the log, the title of each id, and the position of each consumer. */
interface Model {
  readonly order: string[];
  readonly titles: Map<string, string>;
  readonly workspaces: Map<string, string>;
  readonly consumers: Map<string, number>;
  head: number;
}

interface System {
  readonly db: DatabaseSync;
  readonly log: Log;
}

const pick = fc.record({ n: fc.integer({ min: 1, max: 8 }), workspace: fc.constantFrom("a", "b"), title: fc.constantFrom("one", "two") });

const appendStep: fc.Arbitrary<Step<System, Model>> = fc.array(pick, { minLength: 1, maxLength: 6 }).map((picks) =>
  step(`append ${JSON.stringify(picks)}`, (sut, model) => {
    const results = sut.log.append(
      picks.map(({ n, workspace, title }) => doc(n, workspace, title)),
      SITE,
    );
    for (const [index, { n, workspace, title }] of picks.entries()) {
      const id = doc(n, workspace, title).id;
      const result = results[index];
      const known = model.titles.get(id);
      if (known === undefined) {
        model.order.push(id);
        model.titles.set(id, title);
        model.workspaces.set(id, workspace);
        model.head += 1;
        expect(result).toMatchObject({ kind: "added", sequence: String(model.head).padStart(16, "0") });
      } else {
        expect(result?.kind).toBe(known === title && model.workspaces.get(id) === workspace ? "duplicate" : "conflict");
      }
    }
  }),
);

const ackStep: fc.Arbitrary<Step<System, Model>> = fc.record({ consumer: fc.constantFrom("indexer", "mailer"), at: fc.nat() }).map(({ consumer, at }) =>
  step(`ack ${consumer} ${String(at)}`, (sut, model) => {
    const position = model.head === 0 ? 0 : at % (model.head + 1);
    const result = okOf(sut.log.ack(consumer, encodeCursor({ log: sut.log.id, position })));
    model.consumers.set(consumer, Math.max(model.consumers.get(consumer) ?? 0, position));
    expect(result.position).toBe(model.consumers.get(consumer));
  }),
);

const readStep: fc.Arbitrary<Step<System, Model>> = fc.record({ limit: fc.integer({ min: 1, max: 4 }), workspace: fc.constantFrom("a", "b", undefined) }).map(({ limit, workspace }) =>
  step(`read in pages of ${String(limit)} from ${workspace ?? "each workspace"}`, (sut, model) => {
    const seen: EventEnvelope[] = [];
    let cursor: string | undefined;
    for (let pages = 0; pages <= model.head + 1; pages += 1) {
      const page = okOf(sut.log.read({ topic: { types: ["document.*"], workspaces: workspace === undefined ? undefined : [workspace] }, cursor, limit, readable: "all" }));
      seen.push(...page.events);
      if (page.next === cursor || page.events.length === 0) break;
      cursor = page.next;
    }
    expect(seen.map((event) => event.id)).toEqual(model.order.filter((id) => workspace === undefined || model.workspaces.get(id) === workspace));
    const sequences = seen.map((event) => event.sequence ?? "");
    expect([...sequences].sort()).toEqual(sequences);
    expect(new Set(sequences).size).toBe(sequences.length);
  }),
);

describe("the model of the log", () => {
  it("agrees with a list of ids for each run of appends, reads and acks", () => {
    runModel<System, Model>({
      create: () => {
        const db = openDatabase(":memory:");
        return { sut: { db, log: openLog({ db, catalog: [ENTRY], now: () => NOW }) }, model: { order: [], titles: new Map(), workspaces: new Map(), consumers: new Map(), head: 0 } };
      },
      steps: fc.oneof(appendStep, appendStep, ackStep, readStep),
      check: (sut, model) => {
        expect(decodeCursor(sut.log.head())?.position).toBe(model.head);
        expect(new Map(sut.log.positions().map((one) => [one.consumer, one.position]))).toEqual(model.consumers);
      },
      dispose: (sut) => sut.db.close(),
      maxSteps: 30,
      numRuns: 60,
    });
  });
});

/** The program of the child: it appends one event at a time, and writes the id of each added event on one line. */
function childProgram(entry: string, file: string): string {
  return `
import { openDatabase } from "@mark1russell7/sqlite";
import { buildEvent, decodeCatalogEntry, openLog } from ${JSON.stringify(entry)};
const catalogEntry = ${JSON.stringify(ENTRY)};
const db = openDatabase(${JSON.stringify(file)});
const log = openLog({ db, catalog: [catalogEntry], now: () => ${String(NOW)} });
const appender = ${JSON.stringify(SITE)};
for (let n = 1; ; n += 1) {
  const built = buildEvent(catalogEntry, { ...${JSON.stringify(FACT)}, data: { id: String(n), version: 1 } });
  const [result] = log.append([built.value], appender);
  if (result.kind === "added") process.stdout.write(built.value.id + "\\n");
}
`;
}

describe("a stop of the process during the appends", () => {
  const entry = join(import.meta.dirname, "..", "dist", "index.js");

  it.skipIf(!existsSync(entry))("keeps each event that the append gave as added, with no position two times", async () => {
    const folder = mkdtempSync(join(tmpdir(), "eventlog-stop-"));
    const file = join(folder, "log.db");
    try {
      const printed: string[] = [];
      for (let round = 0; round < 3; round += 1) {
        const child = spawn(process.execPath, ["--no-warnings", "--input-type=module", "-e", childProgram(pathToFileURL(entry).href, file)], { cwd: join(import.meta.dirname, ".."), stdio: ["ignore", "pipe", "inherit"] });
        let buffer = "";
        await new Promise<void>((resolve, reject) => {
          child.on("error", reject);
          child.on("exit", () => resolve());
          child.stdout.on("data", (chunk: Buffer) => {
            buffer += chunk.toString("utf8");
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";
            printed.push(...lines);
            // Each round stops the child at another count of events.
            if (printed.length >= 40 * (round + 1)) child.kill("SIGKILL");
          });
        });
      }
      const db = openDatabase(file);
      try {
        const log = openLog({ db, catalog: [ENTRY], now: () => NOW });
        const events: EventEnvelope[] = [];
        let cursor: string | undefined;
        for (;;) {
          const page = okOf(log.read({ topic: { types: ["*"] }, cursor, limit: 1000, readable: "all" }));
          events.push(...page.events);
          if (page.events.length < 1000) break;
          cursor = page.next;
        }
        const ids = new Set(events.map((event) => event.id));
        expect(printed.filter((id) => !ids.has(id))).toEqual([]);
        const positions = events.map((event) => Number(event.sequence));
        expect(positions).toEqual(positions.map((_, index) => index + 1));
        expect(ids.size).toBe(events.length);
        expect(decodeCursor(log.head())?.position).toBe(events.length);
      } finally {
        db.close();
      }
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }, 60_000);
});
