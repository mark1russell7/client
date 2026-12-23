/**
 * The table of the capabilities as Markdown: one row for each capability, and one column for each adapter. The results of
 * the contract tests give the levels, so a level in the table is a level that a test showed.
 */

import { CAPABILITIES, CAPABILITY_IDS, type CapabilityId, type CapabilityLevel } from "../contract/capabilities.js";

/** The result of the case of one line. */
export interface LineResult {
  readonly capability: CapabilityId;
  /** The level that the list says. */
  readonly level: CapabilityLevel;
  /** This field is `false` when the case of the line failed. */
  readonly passed: boolean;
}

/** The levels that the cases of one adapter showed. */
export type ProvenLevels = Partial<Readonly<Record<CapabilityId, CapabilityLevel>>>;

/** This function gives the levels of the lines whose cases passed. */
export const provenLevels = (results: readonly LineResult[]): ProvenLevels => Object.fromEntries(results.filter(({ passed }) => passed).map(({ capability, level }) => [capability, level]));

/** The cell of a line with no level, because no case of the line passed. */
const NOT_PROVEN = "-";

/** This function gives the table. The key of `columns` is the title of a column. */
export function capabilityTable(columns: Readonly<Record<string, ProvenLevels>>): string {
  const line = (cells: readonly string[]): string => `| ${cells.join(" | ")} |`;
  const titles = Object.keys(columns);
  return [
    line(["Group", "Capability", "What it does", ...titles]),
    line(["---", "---", "---", ...titles.map(() => "---")]),
    ...CAPABILITY_IDS.map((id) => line([CAPABILITIES[id].group, `\`${id}\``, CAPABILITIES[id].title, ...titles.map((title) => columns[title]![id] ?? NOT_PROVEN)])),
    "",
  ].join("\n");
}

/** This function reads the columns of the first table of a text that `capabilityTable` wrote. */
export function readCapabilityTable(text: string): Record<string, Record<string, string>> {
  const rows = text.split(/\r?\n/).filter((line) => line.startsWith("|")).map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
  const [head = [], , ...lines] = rows;
  return Object.fromEntries(head.slice(3).map((title, n) => [title, Object.fromEntries(lines.map((cells) => [cells[1]!.replaceAll("`", ""), cells[n + 3]!]))]));
}
