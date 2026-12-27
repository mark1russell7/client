/** The dialect of Postgres for the SQL layer: its types, its quotes, its limits, its transactions and the trigger of its feed. */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { utf8Size } from "@mark1russell7/text/unicode";
import { ID_COLUMN } from "../sql/tables.js";
import { literal, quotedName, tableName, type SqlDialect, type SqlFault, type SqlKind, type SqlObject, type SqlPlaces } from "../sql/dialect.js";
import { postgresFeatures } from "../sql/features/postgres.js";
import { postgresNative } from "../sql/native/postgres.js";
import { define, read } from "../sql/program.js";

/** The kind of the store, as `db.system.name` of the semantic conventions. */
export const POSTGRES_SYSTEM = "postgresql";

/** The faults of the codes of Postgres. A table of a code is in the appendix A of its manual. */
const FAULTS: ReadonlyMap<unknown, SqlFault> = new Map<unknown, SqlFault>([
  ["23503", "link"],
  ["23505", "unique"],
  ["40001", "retry"],
  ["40P01", "retry"],
  // A NUL character, a bad character, a bad escape of JSON, a bad text of a type, and a text that is too long for an index.
  ["22021", "value"],
  ["22P05", "value"],
  ["22P02", "value"],
  ["54000", "value"],
  ["22003", "range"],
]);

/** The order of texts is the order of their code points. The reference evaluator differs only for the characters from U+E000 to U+FFFF. */
const TEXT = 'text COLLATE "C"';

/** The type of a parameter of a query. */
const PARAMETERS = { "text": (mark: string) => `CAST(${mark} AS text) COLLATE "C"`, "number": (mark: string) => `CAST(${mark} AS double precision)`, "yes-no": (mark: string) => `CAST(${mark} AS boolean)` } as const;

/** The name of the setting that has the writer of a transaction. */
const WRITER = "datastore.writer";

/** The most bytes of a message. Postgres refuses a message of 8000 bytes or more. */
const MESSAGE_BYTES = 7999;

/** The options of `postgresDialect`. */
export interface PostgresDialectOptions {
  /** The schema of the tables. */
  readonly schema: string;
  /** The id of the adapter. Each message of the feed has the id of its writer. */
  readonly writer: string;
  /** The namespaces of the catalog. The schema of one has the name of `schema`, a colon and the stored name of the namespace. */
  readonly places?: SqlPlaces;
}

/** The most bytes of a name. Postgres cuts a longer one. */
const NAME_BYTES = 63;

/** This function gives the schema of a namespace. A name that is too long is a hash. */
function schemaIn(schema: string, namespace: string): string {
  const name = `${schema}:${namespace}`;
  return utf8Size(name) > NAME_BYTES ? `namespace:${canonicalHash(name).slice(0, 24)}` : name;
}

/** This function gives the name of the channel of the feed of a schema. */
export const channelOf = (schema: string): string => `datastore:${canonicalHash(schema).slice(0, 24)}`;

/** The body of the function of the triggers. A message is the list `[kind, writer, table, id]`. A list with no id tells that the id is too long. */
const TELL = `RETURNS trigger LANGUAGE plpgsql AS $tell$
DECLARE
  id text;
  told text;
BEGIN
  IF TG_OP = 'DELETE' THEN id := OLD.${ID_COLUMN}; ELSE id := NEW.${ID_COLUMN}; END IF;
  told := json_build_array(CASE TG_OP WHEN 'DELETE' THEN 'delete' ELSE 'set' END, current_setting('${WRITER}', true), TG_TABLE_NAME, id)::text;
  IF octet_length(told) > ${MESSAGE_BYTES} THEN told := json_build_array('long', current_setting('${WRITER}', true), TG_TABLE_NAME)::text; END IF;
  PERFORM pg_notify(TG_ARGV[0], told);
  RETURN NULL;
END $tell$`;

/**
 * This function gives the statement that reads the columns and the objects of some schemas. The first one is the schema of the store.
 * A table is also in the state when its trigger calls the function of the store. So a catalog that does not have the namespace of a
 * table finds the table, and makes no second one with no rows. The statement finds the tables one time, and each part starts from them.
 * With a test of the schema in each part, the server read the columns of all schemas of the database.
 */
function stateOf(schemas: readonly string[]): string {
  const own = `n.nspname IN (${schemas.map(literal).join(", ")})`;
  const text = (name: string): string => `CAST(${name} AS text)`;
  const inSchema = (oid: string): string => `JOIN pg_catalog.pg_namespace AS n ON n.oid = ${oid}`;
  const tables = "FROM own JOIN pg_catalog.pg_class AS c USING (oid) JOIN pg_catalog.";
  const ofTable = (kind: string, name: string, from: string): string => `SELECT '${kind}', ${text("c.relname")}, ${text(name)}, '' ${tables}${from}`;
  return `WITH own AS (SELECT c.oid FROM pg_catalog.pg_class AS c ${inSchema("c.relnamespace")} WHERE ${own} UNION SELECT f.tgrelid FROM pg_catalog.pg_trigger AS f JOIN pg_catalog.pg_proc AS p ON p.oid = f.tgfoid ${inSchema("p.pronamespace")} WHERE n.nspname = ${literal(schemas[0]!)} AND p.proname LIKE 'tell:%') ${[
    `SELECT 'column' AS kind, ${text("c.relname")} AS owner, ${text("a.attname")} AS name, format_type(a.atttypid, a.atttypmod) AS type ${tables}pg_attribute AS a ON a.attrelid = c.oid WHERE c.relkind IN ('r', 'p') AND a.attnum > 0 AND NOT a.attisdropped`,
    `SELECT 'schema', '', ${text("n.nspname")}, '' FROM pg_catalog.pg_namespace AS n WHERE ${own}`,
    `SELECT 'function', '', ${text("p.proname")}, '' FROM pg_catalog.pg_proc AS p ${inSchema("p.pronamespace")} WHERE ${own} AND p.proname LIKE 'tell:%'`,
    ofTable("index", "i.relname", "pg_index AS x ON x.indrelid = c.oid JOIN pg_catalog.pg_class AS i ON i.oid = x.indexrelid"),
    ofTable("key", "k.conname", "pg_constraint AS k ON k.conrelid = c.oid WHERE k.contype = 'f'"),
    ofTable("trigger", "t.tgname", "pg_trigger AS t ON t.tgrelid = c.oid WHERE NOT t.tgisinternal"),
    ofTable("place", "n.nspname", "pg_namespace AS n ON n.oid = c.relnamespace WHERE c.relkind IN ('r', 'p')"),
  ].join(" UNION ALL ")}`;
}

/** This function gives a text as a cell of a kind. */
const cast = (sql: string, to: SqlKind): string => (to === "number" ? `CAST(${sql} AS double precision)` : to === "yes-no" ? `CAST(${sql} AS boolean)` : `CAST(${sql} AS text)`);

/** This function gives the dialect of Postgres for the tables of one schema. */
export function postgresDialect({ schema, writer, places = { all: [], live: [], tables: new Map() } }: PostgresDialectOptions): SqlDialect {
  const quote = '"';
  const channel = channelOf(schema);
  const tell = `tell:${canonicalHash(TELL).slice(0, 24)}`;
  const tellName = tableName({ quote, schema }, tell);
  const same = (sql: string): string => sql;
  const inPlace = (namespace: string): string => schemaIn(schema, namespace);
  const schemas = new Map([...places.tables].map(([table, namespace]) => [table, inPlace(namespace)]));
  const all = [schema, ...places.all.map(inPlace)];
  const features = postgresFeatures(all);
  const madeBy = (name: string): SqlObject => ({ kind: "schema", name, sql: `CREATE SCHEMA ${quotedName({ quote }, name)}` });
  return {
    system: POSTGRES_SYSTEM,
    quote,
    schema,
    schemas,
    placed: (next) => postgresDialect({ schema, writer, places: next }),
    mark: (index) => `$${index}`,
    types: {
      "id": { definition: TEXT, name: "text" },
      "text": { definition: TEXT, name: "text" },
      "number": { definition: "double precision", name: "double precision" },
      "yes-no": { definition: "boolean", name: "boolean" },
      "json": { definition: "jsonb", name: "jsonb" },
    },
    idDefinition: `${TEXT} PRIMARY KEY NOT NULL`,
    place: { column: "_seq", definition: "bigint GENERATED BY DEFAULT AS IDENTITY" },
    tableOptions: "",
    // Postgres cuts a name at 63 bytes, and a change of a type adds `:new` to a name.
    nameBytes: 59,
    parameters: 1000,
    references: { form: "constraint", suffix: " DEFERRABLE INITIALLY DEFERRED", checkedAt: "commit" },
    uniquePart: same,
    upsert: "conflict",
    retype: "in-place",
    // An index is in the schema of its table.
    dropIndex: (_table, index, stored = "") => `DROP INDEX ${tableName({ quote, schema: schemas.get(stored) ?? schema }, index)}`,
    dropKey: "CONSTRAINT",
    rollsBack: true,
    state: stateOf(all),
    objects: [
      madeBy(schema),
      ...places.live.map((namespace) => madeBy(inPlace(namespace))),
      { kind: "function", name: tell, sql: `CREATE FUNCTION ${tellName}() ${TELL}` },
    ],
    triggers: (table, stored): SqlObject[] => {
      const textOn = (on: string): string => `AFTER INSERT OR UPDATE OR DELETE ON ${on} FOR EACH ROW EXECUTE FUNCTION ${tellName}(${literal(channel)})`;
      // The name has the table in the first schema, so a move of the table keeps its trigger.
      const name = `feed:${canonicalHash(textOn(tableName({ quote, schema }, stored))).slice(0, 24)}`;
      return [{ kind: "trigger", name, sql: `CREATE TRIGGER ${quotedName({ quote }, name)} ${textOn(table)}` }];
    },
    expressions: {
      yes: "TRUE",
      no: "FALSE",
      same: (left, right) => `(${left} IS NOT DISTINCT FROM ${right})`,
      typed: (mark, kind) => `(${PARAMETERS[kind](mark)})`,
      real: (sql) => `CAST(${sql} AS double precision)`,
      // Postgres stops an arithmetic that leaves the range, so each result is finite.
      finite: (sql) => `(${sql} + 0)`,
      divisor: (sql) => `NULLIF(${sql}, 0)`,
      concat: (parts) => `(${parts.join(" || ")})`,
      asc: "ASC NULLS FIRST",
      desc: "DESC NULLS LAST",
      limit: "mark",
    },
    conversions: { jsonText: (sql) => `CAST(${sql} AS text)`, toJson: (sql) => `to_jsonb(${sql})`, ofJson: (sql) => `(${sql} #>> '{}')`, cast },
    lock: " FOR UPDATE",
    writes: { begin: [define("BEGIN ISOLATION LEVEL REPEATABLE READ"), read(`SELECT set_config('${WRITER}', $1, true)`, [writer])], end: [define("COMMIT")], fail: [define("ROLLBACK")] },
    definitions: { begin: [define("BEGIN"), read("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [channel])], end: [define("COMMIT")], fail: [define("ROLLBACK")] },
    features,
    native: postgresNative(features.place),
    faultOf: (error) => FAULTS.get((error as { code?: unknown } | null)?.code),
  };
}
