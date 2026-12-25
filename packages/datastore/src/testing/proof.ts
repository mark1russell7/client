/** The parts that the proofs of the contract share: the form of a proof, a refused call, and the rows of a test. */

import { rejects } from "@mark1russell7/rigor-testkit";
import assert from "node:assert/strict";
import type { Catalog } from "../catalog/records.js";
import type { DatastoreRow, StoreAdapter } from "../contract/adapter.js";
import { builtOn, type CapabilityId } from "../contract/capabilities.js";
import type { Datastore } from "../contract/datastore.js";
import type { DatastoreWrite } from "../contract/operations.js";
import type { NativeRun } from "../contract/native.js";
import { DatastoreRefusal } from "../contract/refusal.js";

/** The texts of a store with tables for the proofs of the group `native`. Each text is about the people. */
export interface NativeTexts {
  /** This text reads the names of the people from an age, in their order. The first value is the age. The column of the answer is `name`. */
  readonly names: string;
  /** This text gives a different name to the person `p1`. The first value is the name. It gives no row. */
  readonly rename: string;
  /** The texts that write. A session of reads refuses each of them. */
  readonly writes: readonly string[];
}

/** What a proof gets with its open datastore. */
export interface ProofContext {
  readonly adapter: StoreAdapter;
  /** This function lets a time in milliseconds pass for the store. */
  readonly pass: (ms: number) => Promise<void>;
  /** The records of the texts in the language of the store. */
  readonly runs: readonly NativeRun[];
  /** The texts of the store, when the suite does not know its language. */
  readonly texts?: NativeTexts | undefined;
  /** This function gives rows to a table. A system that takes no write gets them in its own way. */
  readonly fill: (table: string, rows: readonly DatastoreRow[]) => Promise<void>;
}

/** The proof of one line. `has` uses the capability, and `lacks` checks the refusal of a call with the level `none`. */
export interface Proof {
  /** The catalog of the store at the start. The default is the catalog of the suite. */
  readonly catalog?: Catalog;
  /** Without it, the datastore has no call that uses the capability. */
  readonly has?: (store: Datastore<Catalog>, context: ProofContext) => Promise<void>;
  readonly lacks?: (store: Datastore<Catalog>) => Promise<void>;
}

/** The proofs of some capabilities. */
export type Proofs = Readonly<Partial<Record<CapabilityId, Proof>>>;

/** This function checks that a call is refused, because it needs the capability or one that the capability is built on. */
export async function refused(call: () => unknown, capability: CapabilityId): Promise<void> {
  const error = await rejects(async () => call(), `a call that needs ${capability}`);
  assert.ok(error instanceof DatastoreRefusal, `a call that needs ${capability} must reject with a DatastoreRefusal, not ${String(error)}`);
  assert.equal(error.code, "NO_CAPABILITY", "the code of the refusal");
  assert.ok(error.capability !== undefined && builtOn(capability).includes(error.capability), `the refusal must name ${capability}, not ${error.capability}`);
}

/** This function checks that a call rejects with a code. */
export async function rejectsWith(code: string, what: string, call: () => unknown): Promise<void> {
  const error = await rejects(async () => call(), what);
  assert.equal((error as { code?: unknown }).code, code, `the code of the error of ${what}`);
}

/** This function makes a write of a row. */
export const set = (table: string, value: DatastoreRow, expectedVersion?: string | null): DatastoreWrite => ({ type: "set", table, id: value.id, row: value, ...(expectedVersion === undefined ? {} : { expectedVersion }) });

/** This function writes rows one by one, so a store with no commit can do it. */
export async function fill(store: Datastore, table: string, rows: readonly DatastoreRow[]): Promise<void> {
  for (const one of rows) await store.collection(table).set(one.id, one);
}

/** This function checks that a write rejects and changes no row of the tables. */
export async function keepsRows(store: Datastore, what: string, batch: readonly DatastoreWrite[], names: readonly string[] = ["people", "tasks", "notes", "badges", "teams", "members"]): Promise<unknown> {
  const tables = names.map((name) => store.collection(name));
  const before = await Promise.all(tables.map((table) => table.getAll()));
  const error = await rejects(() => store.write(batch), what);
  assert.deepEqual(await Promise.all(tables.map((table) => table.getAll())), before, `the rows after the refused write: ${what}`);
  return error;
}

/** This function gives the rows of a good query. */
export async function rowsOf(store: Datastore, query: object): Promise<readonly unknown[]> {
  const result = await store.query(query);
  assert.ok(result.ok, `the query gave problems: ${JSON.stringify(result)}`);
  return result.rows;
}
