/**
 * The copies of the store for the forms of the numbers (roadmap CLI-96). Each copy comes from the source of this tree, so
 * the arms follow the code. A text that this file does not find stops the job, and `tenant-form-copies.test.ts` finds it
 * before a run. The copies are only for the benches.
 *
 * - `today`: the store, with a hold in the write.
 * - `forma`: a counter for each partition, and a queue for each partition. The option `sequence: "partition"` of the store
 *   has this form with a mark on the counter of the collection. This copy has no mark, so an old writer can operate beside it.
 * - `formaguard`: `forma`, and a change read gives a full result when the counter of the collection is above the frozen number 0. So an old writer shows up.
 * - `formb`: a counter outside the transaction, with a watermark for readers, and no queue. A write of one document needs no transaction here.
 * - `formbbound`: form B with a bound on the calls in progress in each process, in place of the queue.
 * - `formbboundid`: `formbbound` with a chain for each id, so the writes of one id of one process keep their order. Only `set` has the chain in this copy.
 * - `outside`: a counter outside the transaction with no watermark. This form loses writes, so it proves that the test of the rule finds a miss.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { swap } from "./tenant-copies.js";

/** The copies of the store. */
export const FORM_COPIES = ["today", "forma", "formaguard", "formb", "formbbound", "formbbound8", "formbbound32", "formbboundid", "outside"] as const;

/** One copy of the store. */
export type FormCopy = (typeof FORM_COPIES)[number];

const ENQUEUE = "function enqueueWrite<R>(db: Db, name: string, task: () => Promise<R>): Promise<R> {\n";
/** The first text after the task of a write. A copy with no queue returns before it, so it has no queue and no permit of the option `writesInFlight`. */
const TURN = "    if (this.writesInFlight === Infinity) return enqueueWrite(db, this.counterId, run);\n";
const TRANSACTION = "    if (client) {\n      const session = client.startSession();";
const NUMBERS_IN_TRANSACTION = "return write(counter.seq - count + 1, session);";
const PENDING_WRITE = "result = await write(first);";

/** This function adds a hold of a random time in the write, up to `FORM_HOLD_MS`. So other writers and readers pass a write in progress. */
function withHold(text: string): string {
  const hold = 'const formHold = async (): Promise<void> => {\n  const most = Number(process.env["FORM_HOLD_MS"] ?? 0);\n  if (most > 0) await new Promise((resolve) => setTimeout(resolve, Math.random() * most));\n};\n\n';
  const held = swap(text, ENQUEUE, `${hold}${ENQUEUE}`);
  return swap(swap(held, NUMBERS_IN_TRANSACTION, `await formHold();\n          ${NUMBERS_IN_TRANSACTION}`), PENDING_WRITE, `await formHold();\n      ${PENDING_WRITE}`);
}

const PARTITION_COUNTER = '`seq${SEPARATOR}${this.collectionName}${SEPARATOR}${this.partition ?? ""}`';

const forma = (text: string): string =>
  swap(
    swap(text, `this.counterId = sequence === "partition" ? ${PARTITION_COUNTER} : this.collectionName;`, `this.counterId = ${PARTITION_COUNTER};`),
    'this.ownScope = sequence === "partition" ? (this.partition ?? "") : undefined;',
    'this.ownScope = this.partition ?? "";',
  );

const formaguard = (text: string): string =>
  swap(
    forma(text),
    "      const match = since === undefined ? null : /^([^.]+)\\.(\\d+)(?:\\.[^.]+)?$/.exec(since);\n",
    "      const oldWriter = await db.collection<CounterDoc>(this.countersName).findOne({ _id: this.collectionName });\n      if ((oldWriter?.seq ?? 0) > 0) return full();\n      const match = since === undefined ? null : /^([^.]+)\\.(\\d+)(?:\\.[^.]+)?$/.exec(since);\n",
  );

/** This function gives a copy with no queue, no permit and no transaction. A write is `call`, on the path of a host with no transactions. */
const outOfTransaction = (text: string, call: string): string => swap(swap(text, TURN, `    if (db) return ${call};\n${TURN}`), TRANSACTION, TRANSACTION.replace("if (client)", "if (client && !db)"));

const formb = (text: string): string => outOfTransaction(text, "run()");

/** The text of the bound of `formbbound`. One process has at most this count of calls in progress. The next call in arrival order takes the place of a call that ends. */
const formGate = (bound: number): string => `const FORM_BOUND = ${String(bound)};
let formIn = 0;
const formWaiting: Array<() => void> = [];
async function formGated<R>(task: () => Promise<R>): Promise<R> {
  if (formIn >= FORM_BOUND) await new Promise<void>((resolve) => formWaiting.push(resolve));
  else formIn++;
  try {
    return await task();
  } finally {
    const next = formWaiting.shift();
    if (next) next();
    else formIn--;
  }
}
`;

const boundOf = (bound: number) => (text: string): string => outOfTransaction(swap(text, ENQUEUE, `${formGate(bound)}${ENQUEUE}`), "formGated(run)");

/** The text of the rule of `formbboundid`. A write of an id starts after the end of the earlier write of this id in this process. The entry of an id goes when its last write ends. */
const FORM_ID_CHAIN = `const formIds = new Map<string, Promise<unknown>>();
function formOfId<R>(key: string, task: () => Promise<R>): Promise<R> {
  const run = (formIds.get(key) ?? Promise.resolve()).then(task);
  const settled = run.then(() => undefined, () => undefined);
  formIds.set(key, settled);
  void settled.then(() => {
    if (formIds.get(key) === settled) formIds.delete(key);
  });
  return run;
}

`;

const SET = "  async set(id: string, value: T, options?: StorageItemWriteOptions): Promise<void> {\n";

/** This function adds the rule of each id to the bound. A write that waits for its id does not hold a place of the bound, because the chain is outside the bound. */
const boundWithIdRule = (text: string): string =>
  swap(
    swap(boundOf(16)(text), ENQUEUE, `${FORM_ID_CHAIN}${ENQUEUE}`),
    SET,
    `  async set(id: string, value: T, options?: StorageItemWriteOptions): Promise<void> {\n    return formOfId(\`\${this.collectionName}\\u001f\${this.partition ?? ""}\\u001f\${id}\`, () => this.formSet(id, value, options));\n  }\n\n  private async formSet(id: string, value: T, options?: StorageItemWriteOptions): Promise<void> {\n`,
  );

const NUMBERS = '{ $inc: { seq: count }, $setOnInsert: { epoch: randomUUID() } },\n            { upsert: true, returnDocument: "after"';

const outside = (text: string): string => swap(text, `${NUMBERS}, session }`, `${NUMBERS} }`);

const CHANGES: Record<FormCopy, (text: string) => string> = { today: (text) => text, forma, formaguard, formb, formbbound: boundOf(16), formbbound8: boundOf(8), formbbound32: boundOf(32), formbboundid: boundWithIdRule, outside };

/** This function gives the text of each copy of the store. */
export function formCopiesOf(source: string): Record<FormCopy, string> {
  const text = withHold(source);
  return Object.fromEntries(FORM_COPIES.map((copy) => [copy, CHANGES[copy](text)])) as Record<FormCopy, string>;
}

/** This function writes each copy of the store next to the source. */
export function writeFormCopies(): void {
  const copies = formCopiesOf(readFileSync(new URL("../src/storage/document-storage.ts", import.meta.url), "utf8"));
  for (const copy of FORM_COPIES) writeFileSync(new URL(`../src/storage/document-storage.${copy}.ts`, import.meta.url), copies[copy]);
}
