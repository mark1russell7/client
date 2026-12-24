/** The parts of an adapter of a system of others: its reads come from pages, and it takes no write when it has none. */

import type { StoreAdapter } from "../contract/adapter.js";
import { CAPABILITY_IDS, type CapabilityId, type CapabilityLine, type CapabilityList } from "../contract/capabilities.js";
import { CORE_SEARCH, CORE_SETS } from "../contract/definition-lines.js";
import { pagedCollection, selectRows, takesCondition, type PageSource } from "../contract/page-source.js";
import { DatastoreRefusal } from "../contract/refusal.js";

/** This function makes a line that a contract test shows. */
export const line = (level: CapabilityLine["level"], how: string): CapabilityLine => ({ level, how, evidence: "contract" });

/** The lines of the reads that the core does for each source. */
const READS: Readonly<Partial<Record<CapabilityId, CapabilityLine>>> = {
  "filter": line("core", "The source gives fewer rows for a condition that it takes, and the core evaluates the query."),
  "totals": line("core", "The core reads the rows and evaluates the query."),
  "link": line("core", "The core reads the rows of each table and joins them."),
  ...CORE_SETS,
  ...CORE_SEARCH,
};

/**
 * This function gives the capability list of a source: the reads of the core, and the lines of the adapter. Each other line
 * has the level `none` with the reason of the adapter.
 */
export const sourceCapabilities = (reason: string, own: Readonly<Partial<Record<CapabilityId, CapabilityLine>>>): CapabilityList =>
  Object.fromEntries(CAPABILITY_IDS.map((id) => [id, own[id] ?? READS[id] ?? line("none", reason)])) as CapabilityList;

/** The options of `sourceAdapter`: the pages of the source, and the methods that the source does itself. */
export interface SourceAdapterOptions extends Pick<StoreAdapter, "system" | "capabilities">, Partial<Pick<StoreAdapter, "write" | "observe" | "close">> {
  readonly source: PageSource;
}

/** This function makes a store adapter from the pages of a system. Without `write`, each write is refused with the code `READ_ONLY`. */
export function sourceAdapter({ system, capabilities, source, write, observe, close }: SourceAdapterOptions): StoreAdapter {
  return {
    system,
    capabilities,
    collection: (stored) => pagedCollection(source, stored),
    select: (read) => selectRows(source, read),
    takes: (stored, condition) => takesCondition(source, stored, condition),
    write:
      write ??
      (async () => {
        throw new DatastoreRefusal("READ_ONLY", `The store takes no write. ${capabilities["one-record"].how}`);
      }),
    ...(observe === undefined ? {} : { observe }),
    close: close ?? (async () => undefined),
  };
}
