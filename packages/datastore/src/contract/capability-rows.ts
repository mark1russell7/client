/** The capability list of a store as the rows of a page: each line with its id, its group and its title. */

import type { Shape } from "../catalog/shapes.js";
import { CAPABILITIES, CAPABILITY_IDS, type CapabilityGroup, type CapabilityId, type CapabilityLevel, type CapabilityLine, type CapabilityList } from "./capabilities.js";

/** One line of a capability list with its id, its group and its title. */
export interface CapabilityRow extends CapabilityLine {
  readonly id: CapabilityId;
  readonly group: CapabilityGroup;
  readonly title: string;
}

/** The shape of each group that is for one shape only. */
const GROUP_SHAPES: Readonly<Partial<Record<CapabilityGroup, Shape>>> = { key: "key", file: "file", document: "document", graph: "graph" };

/** The shape of each line of the group `shape`. */
const ROW_SHAPES: Readonly<Partial<Record<CapabilityId, Shape>>> = { "event-rows": "event", "time-rows": "time", "type-rows": "graphql" };

/** The groups whose lines write. */
const WRITE_GROUPS: ReadonlySet<CapabilityGroup> = new Set(["write", "transaction", "define"]);

/** The lines that only write, in the groups that also read. */
const WRITE_LINES: ReadonlySet<CapabilityId> = new Set(["key-swap", "key-count", "document-swap", "document-guard", "file-swap", "file-grace", "graph-swap", "graph-ends", "native-write"]);

/** This function makes a line of a host. The evidence of a host is its own use of the store, so the default is `product`. */
export const capabilityLine = (level: CapabilityLevel, how: string, evidence: CapabilityLine["evidence"] = "product"): CapabilityLine => ({ level, how, evidence });

/** This function gives a line with the level `none` to each capability of some groups. The words of a group tell why the host does not have it. */
export function linesWithout<G extends CapabilityGroup>(words: Readonly<Record<G, string>>, evidence?: CapabilityLine["evidence"]): Readonly<Record<{ [Id in CapabilityId]: (typeof CAPABILITIES)[Id]["group"] extends G ? Id : never }[CapabilityId], CapabilityLine>> {
  const known = new Map<string, string>(Object.entries(words));
  return Object.fromEntries(CAPABILITY_IDS.flatMap((id) => (known.has(CAPABILITIES[id].group) ? [[id, capabilityLine("none", known.get(CAPABILITIES[id].group)!, evidence)]] : []))) as ReturnType<typeof linesWithout<G>>;
}

/** This function gives the list of a store that takes no write: each line that writes has the level `none` and the words `how`. */
export function readOnlyList(list: CapabilityList, how: string): CapabilityList {
  const isWrite = (id: CapabilityId): boolean => list[id].level !== "none" && (WRITE_GROUPS.has(CAPABILITIES[id].group) || WRITE_LINES.has(id));
  return Object.fromEntries(CAPABILITY_IDS.map((id) => [id, isWrite(id) ? capabilityLine("none", how) : list[id]])) as CapabilityList;
}

/** The options of `capabilityRows`. */
export interface CapabilityRowsOptions {
  /** The shapes whose data the store keeps. A group of a different shape is not in the answer. */
  readonly shapes: readonly Shape[];
  /** The groups that the host has no call for. */
  readonly without?: readonly CapabilityGroup[];
}

/** This function gives the rows of a capability list for a store of some shapes, in the order of `CAPABILITY_IDS`. */
export function capabilityRows(list: CapabilityList, { shapes, without = [] }: CapabilityRowsOptions): CapabilityRow[] {
  return CAPABILITY_IDS.flatMap((id): CapabilityRow[] => {
    const { group, title } = CAPABILITIES[id];
    const shape = GROUP_SHAPES[group] ?? ROW_SHAPES[id];
    return without.includes(group) || (shape !== undefined && !shapes.includes(shape)) ? [] : [{ id, group, title, ...list[id] }];
  });
}
