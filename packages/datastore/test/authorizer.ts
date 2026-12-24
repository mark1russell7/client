/** The part of Node.js that the texts of a person on SQLite need: a connection that asks for each action of a text. */

import { openDatabase } from "@mark1russell7/sqlite";
import type { CapabilityId, CapabilityLevel } from "../src/contract/index.js";

const db = openDatabase(":memory:");

/** This value tells if this Node.js has the authorizer. Node.js has it from 24.10. With no authorizer, SQLite takes no text of a person. */
export const HAS_AUTHORIZER: boolean = typeof (db as { setAuthorizer?: unknown }).setAuthorizer === "function";
db.close();

/** The level that SQLite has for a capability on this Node.js. The table has the levels of a Node.js with the authorizer. */
export const levelHere = (id: CapabilityId, level: CapabilityLevel): CapabilityLevel => (!HAS_AUTHORIZER && id.startsWith("native-") ? "none" : level);
