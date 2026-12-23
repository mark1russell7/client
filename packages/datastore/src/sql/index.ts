/**
 * The entry `@procedures/datastore/sql`: one layer for each store that speaks SQL. An adapter gives the record of its dialect and a
 * driver, and the layer does the rest: the tables, the changes of the definitions, the reads, the writes, the queries and the feed.
 *
 * - `SqlDialect` has each difference between two products as data.
 * - `sqlAdapter` is the store adapter of a dialect and a driver.
 * - `serverDriver` is the driver of a product with a pool of connections.
 */

export { openSqlAdapter, refusalOf, sqlAdapter, type SqlAdapterOptions, type SqlDriver, type SqlNote } from "./adapter.js";
export { contractLine, sqlCapabilities, type SqlWords } from "./capabilities.js";
export { definitionPlan, META_TABLE, metaTable, readState, type DefinitionPlan, type SqlState } from "./definitions.js";
export { kindOf, literal, quotedName, tableName, type SqlConversions, type SqlDialect, type SqlExpressions, type SqlFault, type SqlFrame, type SqlKind, type SqlObject, type SqlType } from "./dialect.js";
export { define, read, runLater, runNow, write, type SqlAnswer, type SqlCell, type SqlProgram, type SqlRecord, type SqlStatement } from "./program.js";
export { compileSql, type SqlQuery } from "./query.js";
export { serverDriver, TRANSACTION_TRIES, type SqlConnection } from "./server.js";
export { decodeRow, encodeRow, ID_COLUMN, REST_COLUMN, sqlSchema, type SqlAction, type SqlColumn, type SqlIndex, type SqlReference, type SqlSchema, type SqlTable } from "./tables.js";
