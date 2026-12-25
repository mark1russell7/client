/** The part of Node.js that the texts of a person on SQLite need: a connection that asks for each action of a text. */

import { openDatabase } from "@mark1russell7/sqlite";
import { CAPABILITY_IDS, type CapabilityId, type CapabilityLevel } from "../src/contract/index.js";
import { capabilityTable, readCapabilityTable } from "../src/testing/index.js";
import { tableOf } from "./capability-table.js";

const db = openDatabase(":memory:");

/** This value tells if this Node.js has the authorizer. Node.js has it from 24.10. With no authorizer, SQLite takes no text of a person. */
export const HAS_AUTHORIZER: boolean = typeof (db as { setAuthorizer?: unknown }).setAuthorizer === "function";
db.close();

/** The level that SQLite has for a capability on this Node.js. The table has the levels of a Node.js with the authorizer. */
export const levelHere = (id: CapabilityId, level: CapabilityLevel): CapabilityLevel => (!HAS_AUTHORIZER && id.startsWith("native-") ? "none" : level);

/** This function gives the option `table` of a store that keeps its data in SQLite, with the levels that this Node.js has. */
export function tableHere(column: string): ReturnType<typeof tableOf> {
  const levels = readCapabilityTable(tableOf(column).text)[column]!;
  return { column, text: capabilityTable({ [column]: Object.fromEntries(CAPABILITY_IDS.map((id) => [id, levelHere(id, levels[id] as CapabilityLevel)])) }) };
}

/** This function does some work on a Node.js with no authorizer. */
export async function withoutAuthorizer(work: () => Promise<void>): Promise<void> {
  const connection = openDatabase(":memory:");
  const prototype = Object.getPrototypeOf(connection) as { setAuthorizer?: unknown };
  connection.close();
  const { setAuthorizer } = prototype;
  prototype.setAuthorizer = undefined;
  try {
    await work();
  } finally {
    prototype.setAuthorizer = setAuthorizer;
  }
}
