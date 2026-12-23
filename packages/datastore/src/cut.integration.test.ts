/**
 * A cut of the process in the middle of a write. A child process writes batches of linked rows, and the test stops it with
 * `SIGKILL` after a seeded time. The next process must find each batch whole or not there, and each batch that the child
 * saw as done. The same file takes all the cuts, so each child also starts on the file that a cut left.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CUT_BADGES, CUT_KINDS, openCutStore, type CutKind } from "../test/cut-store.js";

/** The cuts of one file. */
const CUTS = 6;
/** The longest time from the first write to the cut, in milliseconds. */
const LONGEST_MS = 60;

const root = fileURLToPath(new URL("..", import.meta.url));
let folder = "";
beforeAll(() => void (folder = mkdtempSync(join(tmpdir(), "datastore-cut-"))));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

/** This function starts the writer, stops it after `ms`, and gives the last batch that started and the last one that is done. */
async function cut(kind: CutKind, file: string, ms: number): Promise<{ started: number; done: number }> {
  const child = spawn(process.execPath, ["--import", "tsx", "test/cut-writer.ts", kind, file], { cwd: root, stdio: ["ignore", "pipe", "inherit"] });
  const closed = once(child, "close") as Promise<[number | null, NodeJS.Signals | null]>;
  let text = "";
  child.stdout.setEncoding("utf8").on("data", (part: string) => void (text += part));
  await Promise.race([once(child.stdout, "data"), closed]);
  await new Promise((resolve) => setTimeout(resolve, ms));
  child.kill("SIGKILL");
  const [code, signal] = await closed;
  if (signal !== "SIGKILL") throw new Error(`the writer ended before the cut, with the code ${String(code)} and the signal ${String(signal)}`);
  const last = (word: string): number => Number([...text.matchAll(new RegExp(`^${word} (\\d+)$`, "gm"))].at(-1)?.[1] ?? -1);
  return { started: last("start"), done: last("done") };
}

describe.skipIf(process.platform === "win32")("a cut of the process in the middle of a write", () => {
  it.each(CUT_KINDS)("leaves each batch whole or not there on %s", async (kind) => {
    const random = mulberry32(seedOf(`datastore: the cuts of ${kind}`));
    const file = join(folder, `${kind}.db`);
    let inWrite = 0;
    for (let n = 0; n < CUTS; n += 1) {
      const { started, done } = await cut(kind, file, Math.floor(random() * LONGEST_MS));
      if (started > done) inWrite += 1;
      const store = await openCutStore(kind, file);
      const people = (await store.collection("people").getAll()).map(({ id }) => id);
      const badges = await store.collection("badges").getAll();
      await store.close();
      const count = new Map(people.map((id) => [id, 0]));
      for (const { id, values } of badges) {
        const person = String(values["person"]);
        expect(count.has(person), `the badge ${id} links to the person ${person}`).toBe(true);
        count.set(person, count.get(person)! + 1);
      }
      for (const [id, own] of count) expect(own, `the badges of ${id}`).toBe(CUT_BADGES);
      // A batch that the writer saw as done stays. The batch of the cut can be there too: its commit was before the cut
      expect(people.length).toBeGreaterThanOrEqual(done + 1);
      expect(people.length).toBeLessThanOrEqual(started + 1);
    }
    expect(inWrite, "the cuts in the middle of a write").toBeGreaterThan(0);
  }, 60_000);
});
