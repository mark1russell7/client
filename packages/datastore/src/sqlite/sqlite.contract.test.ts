/** The contract tests of a store adapter, on the SQLite adapter. */

import { describe, it } from "vitest";
import { levelHere } from "../../test/authorizer.js";
import { tableOf } from "../../test/capability-table.js";
import { CAPABILITY_IDS, type CapabilityLevel } from "../contract/index.js";
import { capabilityTable, describeAdapterContract, readCapabilityTable } from "../testing/index.js";
import { sqliteAdapter } from "./index.js";

/** The column of SQLite, with the levels that this Node.js has. */
const levels = readCapabilityTable(tableOf("SQLite").text)["SQLite"]!;
const table = { column: "SQLite", text: capabilityTable({ SQLite: Object.fromEntries(CAPABILITY_IDS.map((id) => [id, levelHere(id, levels[id] as CapabilityLevel)])) }) };

/** The clock of the time limits. A case moves it. */
let time = 0;

describeAdapterContract("sqliteAdapter", { create: (catalog) => sqliteAdapter({ catalog, now: () => time }), pass: async (ms) => void (time += ms), table }, { describe, it });
