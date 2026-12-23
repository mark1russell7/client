/**
 * The table of the capabilities in `CAPABILITIES.md`. This test writes the file from the lists of the adapters, with
 * `vitest run src/capability-table.test.ts -u`. The last case of the contract tests of each adapter compares its column
 * with the results, so a level that no test showed fails there.
 */

import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { TABLE_FILE } from "../test/capability-table.js";
import { CAPABILITY_IDS, type CapabilityList } from "./contract/index.js";
import { DUCKDB_CAPABILITIES } from "./duckdb/index.js";
import { EVENT_CAPABILITIES } from "./events/index.js";
import { GRAPH_CAPABILITIES } from "./graph/index.js";
import { GRAPHQL_CAPABILITIES } from "./graphql/index.js";
import { MEMORY_CAPABILITIES } from "./memory/index.js";
import { MONGO_REPLICA_CAPABILITIES, MONGO_SINGLE_CAPABILITIES } from "./mongo/index.js";
import { MARIADB_CAPABILITIES, MYSQL_CAPABILITIES } from "./mysql/index.js";
import { POSTGRES_CAPABILITIES } from "./postgres/index.js";
import { ETCD_CAPABILITIES } from "./etcd/index.js";
import { FOLDER_CAPABILITIES } from "./folder/index.js";
import { REDIS_CAPABILITIES } from "./redis/index.js";
import { S3_PROVIDERS, s3Capabilities } from "./s3/index.js";
import { SERIES_CAPABILITIES } from "./series/index.js";
import { SQLITE_CAPABILITIES } from "./sqlite/index.js";
import { capabilityTable, readCapabilityTable } from "./testing/index.js";

const LISTS: Readonly<Record<string, CapabilityList>> = {
  "Memory": MEMORY_CAPABILITIES,
  "SQLite": SQLITE_CAPABILITIES,
  "Postgres": POSTGRES_CAPABILITIES,
  "MySQL": MYSQL_CAPABILITIES,
  "MariaDB": MARIADB_CAPABILITIES,
  "DuckDB": DUCKDB_CAPABILITIES,
  "Redis": REDIS_CAPABILITIES,
  "etcd": ETCD_CAPABILITIES,
  "Folder": FOLDER_CAPABILITIES,
  "S3": s3Capabilities(S3_PROVIDERS.aws),
  "S3, no preconditions": s3Capabilities(S3_PROVIDERS.b2),
  "Nodes and edges": GRAPH_CAPABILITIES,
  "MongoDB, replica set": MONGO_REPLICA_CAPABILITIES,
  "MongoDB, single server": MONGO_SINGLE_CAPABILITIES,
  "Event log": EVENT_CAPABILITIES,
  "Series": SERIES_CAPABILITIES,
  "GraphQL": GRAPHQL_CAPABILITIES,
};
const levels = Object.fromEntries(Object.entries(LISTS).map(([name, list]) => [name, Object.fromEntries(CAPABILITY_IDS.map((id) => [id, list[id].level]))]));

const INTRODUCTION = `# Capabilities

The contract tests of each adapter show the levels of this table. The last test of each suite compares its results with
the column of the adapter. The build stops for a level that no test shows.

- \`store\`: the store does the work.
- \`core\`: the core of the datastore does the work.
- \`none\`: no program does it, and the datastore refuses the call.

`;

it("has a column for each adapter, with the level of each line", async () => {
  const text = `${INTRODUCTION}${capabilityTable(levels)}`;
  await expect(text).toMatchFileSnapshot(fileURLToPath(TABLE_FILE));
  expect(readCapabilityTable(text)).toEqual(levels);
});

it("shows a line with no proven level as a dash", () => {
  expect(readCapabilityTable(capabilityTable({ New: { filter: "core" } }))["New"]).toMatchObject({ filter: "core", totals: "-" });
  expect(readCapabilityTable("")).toEqual({});
});
