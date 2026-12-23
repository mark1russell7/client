/** The contract tests of a store adapter, on the SQLite adapter. */

import { describe, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { describeAdapterContract } from "../testing/index.js";
import { sqliteAdapter } from "./index.js";

/** The clock of the time limits. A case moves it. */
let time = 0;

describeAdapterContract("sqliteAdapter", { create: (catalog) => sqliteAdapter({ catalog, now: () => time }), pass: async (ms) => void (time += ms), table: tableOf("SQLite") }, { describe, it });
