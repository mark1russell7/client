/**
 * The capabilities of a store as data. Each adapter gives a list with one line for each capability, and the contract
 * tests of the entry `@procedures/datastore/testing` prove each line.
 */

/**
 * The levels of a capability.
 *
 * - `store`: the store does the work.
 * - `core`: the core of the datastore does the work, on `CORE_ROWS` rows at most.
 * - `none`: no program does it. The datastore refuses a call that needs it, with the reason.
 */
export const LEVELS = ["store", "core", "none"] as const;

/** A level of a capability. */
export type CapabilityLevel = (typeof LEVELS)[number];

/** The groups of the capabilities. */
export const CAPABILITY_GROUPS = ["read", "write", "live", "speed"] as const;

/** A group of capabilities. */
export type CapabilityGroup = (typeof CAPABILITY_GROUPS)[number];

/** The capabilities, in the order of a list, each with its group and its title. */
export const CAPABILITIES = {
  "filter": { group: "read", title: "Filter, order and limit" },
  "totals": { group: "read", title: "Group and totals" },
  "link": { group: "read", title: "Follow a link" },
  "full-join": { group: "read", title: "Keep the rows of each side" },
  "sets": { group: "read", title: "Union, intersect and except" },
  "path": { group: "read", title: "Follow a link many steps" },
  "nested": { group: "read", title: "Open a list in a row" },
  "search": { group: "read", title: "Search the text with a rank" },
  "commit": { group: "write", title: "Write many rows in one commit" },
  "version": { group: "write", title: "Refuse a write over a newer row" },
  "values": { group: "write", title: "Refuse a bad or missing value" },
  "unique": { group: "write", title: "Hold a value one time" },
  "keys": { group: "write", title: "Refuse a link to a missing row" },
  "feed": { group: "live", title: "Tell each change" },
  "kept": { group: "live", title: "Keep the result of a view" },
  "index": { group: "speed", title: "Index a column" },
  "explain": { group: "speed", title: "Explain a query" },
} as const satisfies Readonly<Record<string, { readonly group: CapabilityGroup; readonly title: string }>>;

/** The id of a capability. */
export type CapabilityId = keyof typeof CAPABILITIES;

/** The ids of the capabilities, in the order of a list. */
export const CAPABILITY_IDS = /* @__PURE__ */ Object.keys(CAPABILITIES) as readonly CapabilityId[];

/** The evidence of a line: a contract test on this adapter, or the documents of the product with no test. */
export const EVIDENCE = ["contract", "product"] as const;

/** One line of a capability list. */
export interface CapabilityLine {
  readonly level: CapabilityLevel;
  /** The words for a person: how the store or the core does it, or the reason why no program does it. */
  readonly how: string;
  readonly evidence: (typeof EVIDENCE)[number];
  /** The setting that the store needs for this level, for example a replica set. */
  readonly needs?: string;
}

/** The capability list of one store, with its settings of now. */
export type CapabilityList = Readonly<Record<CapabilityId, CapabilityLine>>;

/** The capabilities that the core can do for a store that cannot. A different line cannot have the level `core`. */
export const CORE_CAPABILITIES: readonly CapabilityId[] = ["filter", "totals", "link", "values", "unique", "keys"];

/** The most rows that the core reads for one operation. */
export const CORE_ROWS = 10_000;
