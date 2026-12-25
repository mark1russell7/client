/**
 * The proofs of the groups `feature` and `native`. Each proof gives the store one definition in its own words, reads the definitions
 * back, and gives the store what it read. A text of a definition differs from store to store, so each proof has the texts of each one.
 */

import assert from "node:assert/strict";
import type { Catalog } from "../catalog/records.js";
import type { FeatureRecord } from "../catalog/shapes.js";
import type { StoreAdapter } from "../contract/adapter.js";
import type { CapabilityId } from "../contract/capabilities.js";
import type { Datastore } from "../contract/datastore.js";
import type { NativeRun } from "../contract/native.js";
import { CONTRACT_CATALOG, PEOPLE, row } from "./fixtures.js";
import { fill, keepsRows, refused, rejectsWith, set, type NativeTexts, type Proof, type Proofs } from "./proof.js";

const PEOPLE_ID = "tbl-people0000";

/** The words of a store: its quote for a name, its mark of a value, and its own words for a feature. */
interface Words {
  readonly quote: (name: string) => string;
  readonly mark: string;
  readonly number: string;
  readonly trigger: { readonly event: string; readonly text: string };
  readonly index: string;
  readonly divided: string;
  readonly routine: Pick<FeatureRecord, "routine" | "arguments" | "text">;
}

/** This function gives the quote of the names of a store. */
const quoteWith = (mark: string) => (name: string): string => `${mark}${name}${mark}`;

const ANSI = { quote: quoteWith('"'), mark: "?", number: "double precision", index: '(("s_age" + 1))', divided: "PARTITION BY HASH (a)" };
const MYSQL: Words = {
  quote: quoteWith("`"),
  mark: "?",
  number: "double",
  trigger: { event: "BEFORE UPDATE", text: "FOR EACH ROW SET @datastore = 1" },
  index: "((`s_age` + 1))",
  divided: "PARTITION BY HASH (a) PARTITIONS 2",
  routine: { routine: "function", text: "() RETURNS int DETERMINISTIC RETURN 1" },
};
const POSTGRES: Words = {
  ...ANSI,
  mark: "$1",
  trigger: { event: "BEFORE UPDATE", text: "FOR EACH ROW EXECUTE FUNCTION suppress_redundant_updates_trigger()" },
  routine: { routine: "function", arguments: "n integer", text: "(n integer) RETURNS integer LANGUAGE sql AS $$ SELECT n + 1 $$" },
};
/** The words by the kind of the store. MariaDB has no index of an expression, so its index has the start of a text. */
const WORDS: Readonly<Record<string, Words>> = {
  postgresql: POSTGRES,
  mysql: MYSQL,
  mariadb: { ...MYSQL, index: "(`s_name`(10))" },
  sqlite: { ...ANSI, number: "REAL", trigger: { event: "AFTER INSERT", text: 'BEGIN DELETE FROM "s-teams" WHERE 0; END' }, routine: POSTGRES.routine },
};

const wordsOf = (system: string): Words => WORDS[system] ?? WORDS["sqlite"]!;

/** This function makes the record of a feature. */
const feature = (system: string, id: string, fields: Partial<FeatureRecord> & Pick<FeatureRecord, "kind">): FeatureRecord => ({ id: `fea-${id.padEnd(10, "0")}`, name: `f ${id}`, stored: `f_${id}`, ...(fields.text === undefined ? {} : { dialect: system }), ...fields });

const withFeatures = (features: readonly FeatureRecord[]): Catalog => ({ ...CONTRACT_CATALOG, features });

/** This function changes the catalog of a store, and checks that the store took it. */
async function change(store: Datastore<Catalog>, next: Catalog): Promise<void> {
  const result = await store.change([next]);
  assert.ok(result.ok, `the change gave problems: ${JSON.stringify(result)}`);
}

/** This function makes the proof of a kind of a feature. `uses` is what a caller sees of it. */
function featureProof(capability: CapabilityId, make: (words: Words, system: string) => readonly FeatureRecord[], uses: (store: Datastore<Catalog>) => Promise<void> = async () => undefined): Proof {
  return {
    has: async (store, { adapter: { system } }) => {
      const features = make(wordsOf(system), system);
      await fill(store, "people", PEOPLE.slice(0, 1));
      await change(store, withFeatures(features));
      const found = await store.features();
      const places = (list: readonly FeatureRecord[]): string[] => list.map(({ id, kind, stored }) => JSON.stringify([id, kind, stored])).sort();
      assert.deepEqual(places(found), places(features), "the features that the store gives");
      await uses(store);
      // A store writes a text in its own way. The words of the store make the same features again.
      await change(store, withFeatures(found));
      assert.deepEqual(await store.features(), found, "the features after a change with the words of the store");
      await uses(store);
      assert.deepEqual(await store.collection("people").get("p1"), PEOPLE[0], "a row after the changes of the features");
    },
    lacks: (store) => refused(() => store.change([withFeatures(make(wordsOf("sqlite"), "sqlite"))]), capability),
  };
}

const log = (system: string): FeatureRecord => feature(system, "log", { kind: "table", text: "(a INTEGER, b INTEGER)" });
const view = (kind: "view" | "kept-view") => ({ quote }: Words, system: string): readonly FeatureRecord[] => [feature(system, "names", { kind, text: `AS SELECT ${quote("_id")} AS a FROM ${quote("s-people")}` })];
const index = (more: (words: Words) => Partial<FeatureRecord>) => (words: Words, system: string): readonly FeatureRecord[] => [feature(system, "index", { kind: "index", container: PEOPLE_ID, text: words.index, ...more(words) })];

const sqlTexts = ({ quote, mark }: Words): NativeTexts => ({
  names: `SELECT ${quote("s_name")} AS name FROM ${quote("s-people")} WHERE ${quote("s_age")} >= ${mark} ORDER BY ${quote("s_name")}`,
  rename: `UPDATE ${quote("s-people")} SET ${quote("s_name")} = ${mark} WHERE ${quote("_id")} = 'p1'`,
  writes: [`UPDATE ${quote("s-people")} SET ${quote("s_name")} = 'Bad'`, `DELETE FROM ${quote("s-people")}`, `INSERT INTO ${quote("s-people")} (${quote("_id")}) VALUES ('bad')`, `CREATE TABLE ${quote("bad")} (a INTEGER)`, `DROP TABLE ${quote("s-tasks")}`],
});

/** The commands of MongoDB. A pipeline has two stages that write, and `$$v1` is the first value. */
const MONGO_TEXTS: NativeTexts = {
  names: JSON.stringify({ aggregate: "s-people", pipeline: [{ $match: { $expr: { $gte: ["$values.s_age", "$$v1"] } } }, { $sort: { "values.s_name": 1 } }, { $project: { _id: 0, name: "$values.s_name" } }] }),
  rename: JSON.stringify({ update: "s-people", updates: [{ q: { _id: "p1" }, u: [{ $set: { "values.s_name": "$$v1" } }] }] }),
  writes: [{ $out: "s-people" }, { $out: "bad" }, { $merge: { into: "s-people", on: "_id", whenMatched: "replace" } }, { $merge: "s-tasks" }].map((stage) => JSON.stringify({ aggregate: "s-people", pipeline: [{ $match: {} }, stage] })),
};

/** The texts on the graph store of SQLite. A row is a node, and its cells are one JSON text. */
const SQLITE_GRAPH_TEXTS: NativeTexts = {
  names: "SELECT properties ->> 's_name' AS name FROM graph_nodes WHERE label = 's-people' AND properties ->> 's_age' >= ? ORDER BY name",
  rename: "UPDATE graph_nodes SET properties = json_set(properties, '$.s_name', ?) WHERE label = 's-people' AND id = 'p1'",
  writes: ["UPDATE graph_nodes SET properties = '{}'", "DELETE FROM graph_edges", "INSERT INTO graph_nodes (label, id, properties) VALUES ('s-people', 'bad', '{}')", "CREATE TABLE bad (a INTEGER)", "DROP TABLE graph_edges"],
};

/** This function gives the texts of a store with tables. */
function nativeTextsOf({ system, graph, capabilities }: StoreAdapter): NativeTexts {
  if (system === "mongodb") return MONGO_TEXTS;
  // The method or the line can be wrong in an adapter with a fault. One of the two is sufficient here.
  const keepsGraph = graph !== undefined || capabilities["graph-value"].level === "store";
  return keepsGraph && system === "sqlite" ? SQLITE_GRAPH_TEXTS : sqlTexts(wordsOf(system));
}

/** This function tells if a store keeps tables. A store of keys has different proofs. */
const hasTables = ({ capabilities }: StoreAdapter): boolean => capabilities["one-record"].level !== "none";

/** The key of the proofs of a store of keys. A script names its keys itself, so the key does not have the start of a container. */
const SCRIPT_KEY = "datastore-native-proof";
const script = (command: string, ...values: readonly string[]): string => `return redis.call('${command}', '${SCRIPT_KEY}'${values.map((value) => `, ${value}`).join("")})`;

/** This function does a write of a text with its confirm step. */
async function confirmed(store: Datastore<Catalog>, text: string, values: readonly string[] = []): Promise<unknown> {
  const asked = await store.native.write(text, { values });
  assert.equal(asked.done, false, "the first call of a write only asks");
  return store.native.write(text, { values, confirm: (asked as { confirm: string }).confirm });
}

/** The proof of a session of reads in a store of keys. A script reads, and the server refuses each command that writes. */
async function scriptReads(store: Datastore<Catalog>, runs: readonly NativeRun[]): Promise<void> {
  const list = "return {ARGV[1], ARGV[2]}";
  assert.deepEqual(await store.native.read(list, { values: ["a", 1], by: "reader" }), { rows: [{ value: "a" }, { value: "1" }], more: false }, "the rows of a text");
  assert.deepEqual(await store.native.read(list, { values: ["a", "b"], limit: 1 }), { rows: [{ value: "a" }], more: true }, "the rows of a text with a limit");
  const writes = [script("SET", "ARGV[1]"), script("SADD", "ARGV[1]"), script("DEL")];
  for (const text of writes) await rejectsWith("READ_ONLY", text, () => store.native.read(text, { values: ["bad"] }));
  assert.deepEqual(await store.native.read(script("EXISTS")), { rows: [{ value: 0 }], more: false }, "the key after the refused writes");
  assert.deepEqual(runs.map(({ outcome, rows }) => [outcome, rows]), [["ok", 2], ["ok", 1], ...writes.map(() => ["refused", 0]), ["ok", 1]], "the records of the runs");
}

/** The proof of a write in a store of keys. The proof removes its key at the end. */
async function scriptWrites(store: Datastore<Catalog>, runs: readonly NativeRun[]): Promise<void> {
  assert.deepEqual(await confirmed(store, script("SADD", "ARGV[1]"), ["Ada"]), { done: true, rows: [{ value: 1 }], more: false, changes: 1 }, "the answer of a write");
  assert.deepEqual(runs.map(({ mode, outcome }) => [mode, outcome]), [["write", "started"], ["write", "ok"]], "the records of the write");
  assert.deepEqual(await store.native.read(script("EXISTS")), { rows: [{ value: 1 }], more: false }, "the key after the write");
  assert.deepEqual(await confirmed(store, script("DEL")), { done: true, rows: [{ value: 1 }], more: false, changes: 1 }, "the answer of a delete");
}

/** The key of the proofs of a store of keys, as a mark of a text. A request of etcd has its key as base64. */
const KEY = JSON.stringify("$1");
const PUT = `{"success": [{"request_put": {"key": ${KEY}, "value": "$2"}}]}`;
const DROP = `{"success": [{"request_delete_range": {"key": ${KEY}}}]}`;

/** The proof of a session of reads in etcd. A range reads, and the server refuses the request of a transaction. */
async function rangeReads(store: Datastore<Catalog>, runs: readonly NativeRun[]): Promise<void> {
  const count = `{"key": ${KEY}, "count_only": true}`;
  for (const text of [PUT, DROP]) await rejectsWith("READ_ONLY", text, () => store.native.read(text, { values: [SCRIPT_KEY, "bad"] }));
  assert.deepEqual(await store.native.read(count, { values: [SCRIPT_KEY], by: "reader" }), { rows: [{ count: 0 }], more: false }, "the key after the refused writes");
  await rejectsWith("BAD_TEXT", "a text that is not JSON", () => store.native.read("get a"));
  assert.deepEqual(runs.map(({ outcome, rows, by }) => [outcome, rows, by]), [["refused", 0, undefined], ["refused", 0, undefined], ["ok", 1, "reader"], ["error", 0, undefined]], "the records of the runs");
}

/** The proof of a write in etcd. The proof removes its key at the end. */
async function rangeWrites(store: Datastore<Catalog>, runs: readonly NativeRun[]): Promise<void> {
  assert.deepEqual(await confirmed(store, PUT, [SCRIPT_KEY, "Ada"]), { done: true, rows: [{ succeeded: true }], more: false, changes: 1 }, "the answer of a write");
  assert.deepEqual(runs.map(({ mode, outcome }) => [mode, outcome]), [["write", "started"], ["write", "ok"]], "the records of the write");
  const { rows } = await store.native.read(`{"key": ${KEY}}`, { values: [SCRIPT_KEY] });
  assert.deepEqual(rows.map(({ key, value }) => [key, value]), [[SCRIPT_KEY, "Ada"]], "the key after the write");
  assert.deepEqual(await confirmed(store, DROP, [SCRIPT_KEY]), { done: true, rows: [{ succeeded: true }], more: false, changes: 1 }, "the answer of a delete");
}

/** The proof of a session of reads on the index of a store of files. The index is a table of SQLite. */
async function indexReads(store: Datastore<Catalog>, runs: readonly NativeRun[]): Promise<void> {
  const list = "SELECT value FROM json_each(?)";
  assert.deepEqual(await store.native.read(list, { values: ['["a", "b"]'], by: "reader" }), { rows: [{ value: "a" }, { value: "b" }], more: false }, "the rows of a text");
  assert.deepEqual(await store.native.read(list, { values: ['["a", "b"]'], limit: 1 }), { rows: [{ value: "a" }], more: true }, "the rows of a text with a limit");
  const writes = ["INSERT INTO _datastore_keys (container, key) VALUES ('bad', 'bad')", "DELETE FROM _datastore_keys", "DROP TABLE _datastore_keys", "CREATE TABLE bad (a INTEGER)"];
  for (const text of writes) await rejectsWith("READ_ONLY", text, () => store.native.read(text));
  assert.deepEqual(await store.native.read("SELECT count(*) AS count FROM _datastore_keys"), { rows: [{ count: 0 }], more: false }, "the index after the refused writes");
  assert.deepEqual(runs.map(({ outcome, rows }) => [outcome, rows]), [["ok", 2], ["ok", 1], ...writes.map(() => ["refused", 0]), ["ok", 1]], "the records of the runs");
}

/** The proofs of the sessions of a store with no tables, by its system. The default is the scripts of Redis. */
const NO_TABLE_PROOFS: Readonly<Record<string, { readonly reads: typeof scriptReads; readonly writes?: typeof scriptWrites }>> = {
  etcd: { reads: rangeReads, writes: rangeWrites },
  folder: { reads: indexReads },
};

/** The proofs of the features of an SQL store and of the texts in its language. */
export const FEATURE_PROOFS: Proofs = {
  "feature-table": featureProof("feature-table", (_words, system) => [log(system)]),
  "feature-view": featureProof("feature-view", view("view")),
  "feature-kept-view": featureProof("feature-kept-view", view("kept-view")),
  "feature-check": featureProof(
    "feature-check",
    ({ quote }, system) => [feature(system, "check", { kind: "check", container: PEOPLE_ID, text: `${quote("s_age")} >= 18` })],
    async (store) => {
      await keepsRows(store, "a row that a check refuses", [set("people", row("p9", { name: "Eve", age: 7 }))]);
    },
  ),
  "feature-generated": featureProof("feature-generated", ({ quote, number }, system) => [feature(system, "next", { kind: "generated", container: PEOPLE_ID, type: number, text: `${quote("s_age")} + 1`, kept: true })]),
  "feature-sequence": featureProof("feature-sequence", (_words, system) => [feature(system, "count", { kind: "sequence", sequence: { start: "5", step: "2" } })]),
  "feature-index": featureProof("feature-index", index(() => ({}))),
  "feature-partial-index": featureProof("feature-partial-index", index(({ quote }) => ({ where: `${quote("s_age")} > 5` }))),
  "feature-partition": featureProof("feature-partition", ({ divided }, system) => {
    const table = log(system);
    return [table, feature(system, "log", { id: "fea-parts00000", kind: "partition", container: table.id, text: divided })];
  }),
  "feature-trigger": featureProof("feature-trigger", ({ trigger }, system) => [feature(system, "trigger", { kind: "trigger", container: PEOPLE_ID, ...trigger })]),
  "feature-routine": featureProof("feature-routine", ({ routine }, system) => [feature(system, "routine", { kind: "routine", ...routine })]),
  "feature-type": featureProof("feature-type", (_words, system) => [
    feature(system, "mood", { kind: "type", text: "AS ENUM ('calm', 'sad')" }),
    feature(system, "notes", { kind: "table", text: "(a f_mood, b f_mood[])" }),
  ]),
  "native-read": {
    has: async (store, { adapter, runs, texts }) => {
      if (!hasTables(adapter)) return (NO_TABLE_PROOFS[adapter.system]?.reads ?? scriptReads)(store, runs);
      const { names, writes } = texts ?? nativeTextsOf(adapter);
      await fill(store, "people", PEOPLE);
      assert.deepEqual(await store.native.read(names, { values: [25], by: "reader" }), { rows: [{ name: "Ada" }], more: false }, "the rows of a text");
      assert.deepEqual(await store.native.read(names, { values: [0], limit: 1 }), { rows: [{ name: "Ada" }], more: true }, "the rows of a text with a limit");
      for (const text of writes) await rejectsWith("READ_ONLY", text, () => store.native.read(text));
      assert.deepEqual((await store.collection("people").getAll()).map(({ id }) => id).sort(), PEOPLE.map(({ id }) => id).sort(), "the people after the refused writes");
      assert.deepEqual(await store.collection("people").get("p1"), PEOPLE[0], "a row after the refused writes");
      await fill(store, "tasks", [row("t1", { title: "Dig" })]);
      const own = runs.map(({ mode, outcome, by, rows }) => ({ mode, outcome, by, rows }));
      assert.deepEqual(own, [{ mode: "read", outcome: "ok", by: "reader", rows: 1 }, { mode: "read", outcome: "ok", by: undefined, rows: 1 }, ...writes.map(() => ({ mode: "read", outcome: "refused", by: undefined, rows: 0 }))], "the records of the runs");
    },
    lacks: (store) => refused(() => store.native.read("SELECT 1"), "native-read"),
  },
  "native-write": {
    has: async (store, { adapter, runs, texts }) => {
      if (!hasTables(adapter)) return (NO_TABLE_PROOFS[adapter.system]?.writes ?? scriptWrites)(store, runs);
      await fill(store, "people", PEOPLE);
      const [text, values] = [(texts ?? nativeTextsOf(adapter)).rename, ["Ada B."]];
      const asked = await store.native.write(text, { values });
      assert.equal(asked.done, false, "the first call of a write only asks");
      assert.deepEqual(await store.collection("people").get("p1"), PEOPLE[0], "the row before the confirm");
      const other = await store.native.write(text, { values: ["Bad"], confirm: (asked as { confirm: string }).confirm });
      assert.equal(other.done, false, "the confirm text of a different value");
      assert.deepEqual(runs, [], "a write that no person confirmed has no run");
      const done = await store.native.write(text, { values, confirm: (asked as { confirm: string }).confirm });
      assert.deepEqual(done, { done: true, rows: [], more: false, changes: 1 }, "the answer of a write");
      assert.equal((await store.collection("people").get("p1"))?.values["s_name"], "Ada B.", "the row after the write");
      assert.deepEqual(runs.map(({ mode, outcome }) => [mode, outcome]), [["write", "started"], ["write", "ok"]], "the records of the write");
    },
    lacks: (store) => refused(() => store.native.write("DELETE FROM a"), "native-write"),
  },
};
