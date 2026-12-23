/**
 * The process that `src/cut.integration.test.ts` stops in the middle of a write: `<kind> <file>`. It writes batches without an
 * end. A batch has one person and `CUT_BADGES` badges that link to the person. The process writes `start <n>` before a batch
 * and `done <n>` after it, at once, so the parent knows which batch the cut stopped.
 */

import { writeSync } from "node:fs";
import { CUT_BADGES, openCutStore, type CutKind } from "./cut-store.js";

const [kind, file] = process.argv.slice(2) as [CutKind, string];
const store = await openCutStore(kind, file);
const first = (await store.collection("people").getAll()).length;
for (let n = first; ; n += 1) {
  writeSync(1, `start ${n}\n`);
  await store.write([
    { type: "set", table: "people", id: `p${n}`, row: { id: `p${n}`, values: { name: `Person ${n}` } } },
    ...Array.from({ length: CUT_BADGES }, (_, at) => ({ type: "set" as const, table: "badges", id: `p${n}b${at}`, row: { id: `p${n}b${at}`, values: { person: `p${n}` } } })),
  ]);
  writeSync(1, `done ${n}\n`);
}
