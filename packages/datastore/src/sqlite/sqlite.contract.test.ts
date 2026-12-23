/** The contract tests of a store adapter, on the SQLite adapter. */

import { describe, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { describeAdapterContract } from "../testing/index.js";
import { sqliteAdapter } from "./index.js";

describeAdapterContract("sqliteAdapter", { create: (catalog) => sqliteAdapter({ catalog }), table: tableOf("SQLite") }, { describe, it });
