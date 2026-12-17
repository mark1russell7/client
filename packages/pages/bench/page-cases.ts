/**
 * The cases of the speed gate of the pages: `read-<blocks>` and `draw-<blocks>`, at 5 and at 50 blocks. The page is
 * made-up, and a seed fixes its rows. Each group of 5 blocks has the same parts, so only the count of the blocks is
 * different between two sizes.
 */

import { mulberry32, seedOf } from "@mark1russell7/rigor-generators";
import type { PageValue } from "@mark1russell7/render-page";
import { rowsOf } from "../test/pages.js";

/** The counts of blocks. The last one is the size of the budget. */
export const SIZES = [5, 50] as const;
export const BUDGET_SIZE = 50;

/** The operations of the gate. */
export const OPERATIONS = ["read", "draw"] as const;
export type Operation = (typeof OPERATIONS)[number];

export const PAGE_CASES: readonly string[] = OPERATIONS.flatMap((operation) => SIZES.map((blocks) => `${operation}-${blocks}`));

/** The longest time of one child, in milliseconds. A child over it in the first round skips its case, and the gate blocks. */
export const CHILD_LIMIT_MS = 60_000;

/** This function reads the operation and the count of blocks from the id of a case. */
export function parseCase(id: string): { readonly operation: Operation; readonly blocks: number } {
  if (!PAGE_CASES.includes(id)) throw new RangeError(`no case ${id}`);
  const [operation, blocks] = id.split("-");
  return { operation: operation as Operation, blocks: Number(blocks) };
}

/** The workspaces of the 4 bindings of a group. The page of the tests cannot read `orchard`, so one of them is withheld. */
const WORKSPACES = ["garden", "weather", "garden", "orchard"] as const;
const ROWS = 20;

/**
 * This function gives the seeded page. Each group of 5 blocks has 4 tables with a binding and 1 picker with 20 rows. Each
 * block has one action on the picker of its group. Each second action needs the event.
 */
export function benchPage(blocks: number): PageValue {
  const draw = mulberry32(seedOf("pages bench: rows"));
  const rows = () => Array.from({ length: ROWS }, (_, id) => ({ id: `row-${id}`, height: Math.floor(draw() * 1_000) }));
  const value: { layout: { block: string }[]; blocks: Record<string, PageValue["blocks"][string]>; bindings: Record<string, PageValue["bindings"][string]>; actions: PageValue["actions"][number][] } = { layout: [], blocks: {}, bindings: {}, actions: [] };
  for (let index = 0; index < blocks; index++) {
    const key = `b${index}`;
    const place = index % 5;
    const workspace = WORKSPACES[place];
    value.layout.push({ block: key });
    if (workspace === undefined) value.blocks[key] = { view: "picker", title: `Block ${index}`, rows: { rows: rows() } };
    else {
      value.blocks[key] = { view: "table", title: `Block ${index}`, bind: key };
      value.bindings[key] = rowsOf(workspace);
    }
    const bed = place % 2 === 0 ? {} : { bed: { type: "ref", value: ["event", "id"] } };
    value.actions.push({
      id: `a${index}`,
      label: `Action ${index}`,
      on: { block: `b${index - place + 4}`, event: "pick" },
      command: { call: { type: ["rows", "count"], value: { workspace: workspace ?? "garden", ...bed } }, into: "count" },
    });
  }
  return { title: "Bench", layout: { column: value.layout }, blocks: value.blocks, bindings: value.bindings, actions: value.actions, state: { count: { schema: { type: "integer" }, initial: 0 } } };
}
