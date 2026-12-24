/** The parts of an adapter that has no tables: a store of keys or a store of files. */

import type { StoreAdapter, StoreCollection } from "./adapter.js";
import { CAPABILITIES, CAPABILITY_IDS, type CapabilityId, type CapabilityLine, type CapabilityList } from "./capabilities.js";
import { NO_CALL, NO_SQL, TABLES_ONLY } from "./definition-lines.js";
import { DatastoreRefusal } from "./refusal.js";

const NO_TABLES = "The adapter keeps no tables.";

const WORDS: Partial<Readonly<Record<CapabilityId, CapabilityLine>>> = { ...NO_CALL, ...TABLES_ONLY, ...NO_SQL };

/** This function gives the full capability list of a store with no tables, from the lines of its keys or its files. */
export function listWithoutTables(own: Partial<CapabilityList>): CapabilityList {
  const lineOf = (id: CapabilityId): CapabilityLine => own[id] ?? WORDS[id] ?? { level: "none", how: NO_TABLES, evidence: "contract" };
  return Object.fromEntries(CAPABILITY_IDS.map((id) => [id, lineOf(id)])) as CapabilityList;
}

/** This function refuses a call that needs a table. */
const refuse = async (): Promise<never> => {
  throw new DatastoreRefusal("NO_CAPABILITY", `The store cannot do this: ${CAPABILITIES["one-record"].title}. ${NO_TABLES}`, { capability: "one-record" });
};

const collection: StoreCollection = { get: refuse, getAll: refuse, getBatch: refuse, find: refuse, has: refuse, size: refuse };

/** The methods of the tables for a store that has none. Each call is refused. */
export const WITHOUT_TABLES: Pick<StoreAdapter, "collection" | "write"> = { collection: () => collection, write: refuse };
