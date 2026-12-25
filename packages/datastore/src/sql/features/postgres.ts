/**
 * The features of Postgres. The lists of Postgres have the parts of a definition, so one query writes the statement of each object.
 * The reader of a statement gives its feature.
 *
 * A type is a list of values or a list of parts. A column of a table has its name, and an array of it too.
 *
 * These parts are not in the records: domains, ranges, foreign tables, aggregates, grants, policies, comments, and the column that
 * owns a sequence. An object of an extension is not a feature, because its extension makes it.
 */

import { isAdapterName, type StoreFeature } from "../../contract/features.js";
import { literal, type SqlFeatures } from "../dialect.js";
import { native, read, type SqlProgram } from "../program.js";
import { readCreate } from "./read.js";
import type { SqlMarks } from "./tokens.js";

/** The marks of the texts of Postgres. */
export const POSTGRES_MARKS: SqlMarks = { names: '"', escapes: false };

/** The condition of an object that is in one of the schemas of the texts, and not in an extension. */
const own = (list: "pg_class" | "pg_proc" | "pg_type", id: string, namespace: string): string => `${namespace} IN (SELECT oid FROM pg_namespace WHERE nspname = ANY(current_schemas(false))) AND NOT EXISTS (SELECT 1 FROM pg_depend AS e WHERE e.classid = '${list}'::regclass AND e.objid = ${id} AND e.deptype = 'e')`;

const NUMBERS = "'START WITH ' || s.seqstart || ' INCREMENT BY ' || s.seqincrement || ' MINVALUE ' || s.seqmin || ' MAXVALUE ' || s.seqmax || ' CACHE ' || s.seqcache || CASE WHEN s.seqcycle THEN ' CYCLE' ELSE '' END";
/** The dependency of the sequence of an identity column. */
const IDENTITY = "d.classid = 'pg_class'::regclass AND d.objid = s.seqrelid AND d.refclassid = 'pg_class'::regclass AND d.deptype = 'i'";

/** The columns of a table, in the way of a statement. A column of a parent table is not in the list. */
const COLUMNS = `SELECT 0 AS part, a.attnum::text AS place, a.attnum AS number, quote_ident(a.attname) || ' ' || format_type(a.atttypid, a.atttypmod)
  || CASE WHEN a.attcollation <> t.typcollation THEN (SELECT ' COLLATE ' || quote_ident(n.nspname) || '.' || quote_ident(o.collname) FROM pg_collation AS o JOIN pg_namespace AS n ON n.oid = o.collnamespace WHERE o.oid = a.attcollation) ELSE '' END
  || CASE WHEN a.attgenerated <> '' THEN ' GENERATED ALWAYS AS (' || pg_get_expr(v.adbin, v.adrelid) || ') ' || CASE a.attgenerated WHEN 's' THEN 'STORED' ELSE 'VIRTUAL' END WHEN v.adbin IS NOT NULL THEN ' DEFAULT ' || pg_get_expr(v.adbin, v.adrelid) ELSE '' END
  || CASE WHEN a.attidentity <> '' THEN ' GENERATED ' || CASE a.attidentity WHEN 'a' THEN 'ALWAYS' ELSE 'BY DEFAULT' END || ' AS IDENTITY (' || (SELECT ${NUMBERS} FROM pg_sequence AS s JOIN pg_depend AS d ON ${IDENTITY} WHERE d.refobjid = a.attrelid AND d.refobjsubid = a.attnum) || ')' ELSE '' END
  || CASE WHEN a.attnotnull THEN ' NOT NULL' ELSE '' END AS line
  FROM pg_attribute AS a JOIN pg_type AS t ON t.oid = a.atttypid LEFT JOIN pg_attrdef AS v ON v.adrelid = a.attrelid AND v.adnum = a.attnum WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped AND a.attislocal AND NOT c.relispartition`;
/** The rules of a table: its keys, its links, its checks and its exclusions. */
const RULES = "SELECT 1, k.contype::text || k.conname, 0, 'CONSTRAINT ' || quote_ident(k.conname) || ' ' || pg_get_constraintdef(k.oid, true) FROM pg_constraint AS k WHERE k.conrelid = c.oid AND k.contype IN ('p', 'u', 'f', 'x', 'c') AND k.conislocal AND k.conparentid = 0";
const LINES = `(SELECT '(' || string_agg(line, ', ' ORDER BY part, number, place) || ')' FROM (${COLUMNS} UNION ALL ${RULES}) AS lines)`;
const DIVIDED = "CASE WHEN c.relkind = 'p' THEN ' PARTITION BY ' || pg_get_partkeydef(c.oid) ELSE '' END";
const PARENTS = "(SELECT string_agg(i.inhparent::regclass::text, ', ' ORDER BY i.inhseqno) FROM pg_inherits AS i WHERE i.inhrelid = c.oid)";
const OPTIONS = "coalesce(' WITH (' || array_to_string(c.reloptions, ', ') || ')', '')";

/** The queries that write a statement for each object. */
const STATEMENTS: readonly string[] = [
  `SELECT 'CREATE SEQUENCE ' || quote_ident(c.relname) || ' AS ' || format_type(s.seqtypid, NULL) || ' ' || ${NUMBERS} AS text FROM pg_sequence AS s JOIN pg_class AS c ON c.oid = s.seqrelid WHERE ${own("pg_class", "c.oid", "c.relnamespace")} AND NOT EXISTS (SELECT 1 FROM pg_depend AS d WHERE ${IDENTITY})`,
  `SELECT 'CREATE ' || CASE c.relpersistence WHEN 'u' THEN 'UNLOGGED ' ELSE '' END || 'TABLE ' || quote_ident(c.relname) || ' ' || coalesce(${LINES}, '()') || coalesce(' INHERITS (' || ${PARENTS} || ')', '') || ${DIVIDED} || ${OPTIONS} AS text FROM pg_class AS c WHERE ${own("pg_class", "c.oid", "c.relnamespace")} AND c.relkind IN ('r', 'p') AND NOT c.relispartition`,
  `SELECT 'CREATE ' || CASE c.relkind WHEN 'm' THEN 'MATERIALIZED ' ELSE '' END || 'VIEW ' || quote_ident(c.relname) || ${OPTIONS} || ' AS ' || rtrim(pg_get_viewdef(c.oid, true), '; ') AS text FROM pg_class AS c WHERE ${own("pg_class", "c.oid", "c.relnamespace")} AND c.relkind IN ('v', 'm')`,
  `SELECT pg_get_indexdef(x.indexrelid) AS text FROM pg_index AS x JOIN pg_class AS c ON c.oid = x.indexrelid WHERE ${own("pg_class", "x.indrelid", "c.relnamespace")} AND NOT c.relispartition AND NOT EXISTS (SELECT 1 FROM pg_constraint AS k WHERE k.conindid = x.indexrelid AND k.contype IN ('p', 'u', 'x'))`,
  `SELECT pg_get_triggerdef(t.oid, true) AS text FROM pg_trigger AS t JOIN pg_class AS c ON c.oid = t.tgrelid WHERE ${own("pg_class", "c.oid", "c.relnamespace")} AND NOT t.tgisinternal AND t.tgparentid = 0`,
  `SELECT pg_get_functiondef(p.oid) AS text, pg_get_function_identity_arguments(p.oid) AS arguments FROM pg_proc AS p WHERE ${own("pg_proc", "p.oid", "p.pronamespace")} AND p.prokind <> 'a'`,
  // Each table has a type with its name. Only a type with no table is in the list.
  `SELECT 'CREATE TYPE ' || quote_ident(t.typname) || ' AS ' || CASE t.typtype
    WHEN 'e' THEN 'ENUM (' || coalesce((SELECT string_agg(quote_literal(v.enumlabel), ', ' ORDER BY v.enumsortorder) FROM pg_enum AS v WHERE v.enumtypid = t.oid), '') || ')'
    ELSE '(' || coalesce((SELECT string_agg(quote_ident(a.attname) || ' ' || format_type(a.atttypid, a.atttypmod), ', ' ORDER BY a.attnum) FROM pg_attribute AS a WHERE a.attrelid = t.typrelid AND a.attnum > 0 AND NOT a.attisdropped), '') || ')' END AS text
    FROM pg_type AS t LEFT JOIN pg_class AS c ON c.oid = t.typrelid WHERE ${own("pg_type", "t.oid", "t.typnamespace")} AND (t.typtype = 'e' OR c.relkind = 'c')`,
];

/** The partitions that are tables of their own. */
const PARTITIONS = `SELECT c.relname AS stored, o.relname AS owner, coalesce(${LINES} || ' ', '') || pg_get_expr(c.relpartbound, c.oid) || ${DIVIDED} || ${OPTIONS} AS text FROM pg_class AS c JOIN pg_inherits AS i ON i.inhrelid = c.oid JOIN pg_class AS o ON o.oid = i.inhparent WHERE ${own("pg_class", "c.oid", "c.relnamespace")} AND c.relkind IN ('r', 'p') AND c.relispartition`;

/** This function reads the features of the schemas of the texts. */
function* readAll(): SqlProgram<readonly StoreFeature[]> {
  const found: StoreFeature[] = [];
  for (const statement of STATEMENTS) {
    const { rows } = yield read(statement);
    for (const { text, arguments: types } of rows) found.push(...readCreate(POSTGRES_MARKS, String(text)).map((one) => (typeof types === "string" ? { ...one, arguments: types } : one)));
  }
  const { rows } = yield read(PARTITIONS);
  for (const { stored, owner, text } of rows) found.push({ kind: "partition", stored: String(stored), owner: String(owner), text: String(text) });
  return found.filter(({ stored, owner = "" }) => !isAdapterName(stored) && !isAdapterName(owner));
}

/** This function gives the features of some schemas of Postgres. A new object with no table goes to the first one. */
export const postgresFeatures = (schemas: readonly string[]): SqlFeatures => ({
  marks: POSTGRES_MARKS,
  without: {},
  dropCheck: "CONSTRAINT",
  triggerOfTable: true,
  // A text names its tables with no schema. The setting ends with the transaction.
  place: [read(`SELECT set_config('search_path', ${schemas.map((schema) => `quote_ident(${literal(schema)})`).join(" || ', ' || ")}, true)`)],
  make: native,
  read: readAll,
});
