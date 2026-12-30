/**
 * The place of a fault of a graph that the JSON Schema cannot check. The library refuses such a graph with a `RangeError`,
 * and its text names the ids of the graph. Here the fault is the path of the field and a reason with no id.
 */

import { checkParents, checkPort, type Box, type Graph, type Port } from "@mark1russell7/highways";

/** The place of a fault, and its reason. The reason names no text of the graph. */
export interface GraphFault {
  readonly field: string;
  readonly reason: string;
}

/** The fields of a plug with a rule of their own, and each rule. */
const PORT_RULES = {
  range: "The range is two numbers from 0 to 1, and the start is not after the end.",
  rowHeight: "The row height is a finite number that is not negative.",
  along: "The along value is a number from 0 to 1. It needs a side, and it takes no at point.",
} as const;

/** This function tells whether a check of the library throws. */
function throws(check: () => void): boolean {
  try {
    check();
    return false;
  } catch {
    return true;
  }
}

/** This function tells whether a box is in a second box. */
const inside = (inner: Box, outer: Box): boolean =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;

/** This function finds the fault of a graph that the library refused. A fault with no known field has the path of the graph. */
export function graphFault(graph: Graph): GraphFault {
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  for (const [at, node] of graph.nodes.entries())
    for (const [place, port] of (node.ports ?? []).entries())
      for (const field of ["range", "rowHeight", "along"] as const) {
        // The check of the library reads one rule at a time, so the first one that throws is the field
        const { range, rowHeight, ...fixed } = port;
        const part: Port = field === "along" ? fixed : { id: port.id, [field]: { range, rowHeight }[field] };
        if (throws(() => checkPort(node, part))) return { field: `graph.nodes[${at}].ports[${place}].${field}`, reason: PORT_RULES[field] };
      }
  const lost = graph.nodes.findIndex(({ parent }) => parent !== undefined && !byId.has(parent));
  if (lost >= 0) return { field: `graph.nodes[${lost}].parent`, reason: "The parent names no node of the graph." };
  if (throws(() => checkParents(graph))) return { field: "graph.nodes", reason: "The parents of a node make a cycle." };
  const out = graph.nodes.findIndex(({ box, parent }) => parent !== undefined && !inside(box, byId.get(parent)!.box));
  if (out >= 0) return { field: `graph.nodes[${out}].box`, reason: "The box is not in the box of its parent. The option outside of some strategies can skip or clamp it." };
  return { field: "graph", reason: "The library refuses the graph with this strategy and these options." };
}
