/**
 * The procedure `sink.traceShapeRatchet`: the query `GET /api/trace-shape/ratchet` of the sink.
 */

import { querySink, type SinkContext } from "../../call.js";
import type { SinkTraceShapeRatchetInput, SinkTraceShapeRatchetOutput } from "../../types.js";

/** This function gives the ratchet of each measure of the shape of the traces of each service, and the losses. */
export async function sinkTraceShapeRatchet(input: SinkTraceShapeRatchetInput, context: SinkContext): Promise<SinkTraceShapeRatchetOutput> {
  return querySink(context.fetch, { route: "traceShapeRatchet" }, { ...input, signal: context.signal });
}
