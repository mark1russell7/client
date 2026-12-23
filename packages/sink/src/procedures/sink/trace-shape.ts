/**
 * The procedure `sink.traceShape`: the query `GET /api/trace-shape` of the sink.
 */

import { querySink, windowOf, type SinkContext } from "../../call.js";
import type { SinkTraceShapeInput, SinkTraceShapeOutput } from "../../types.js";

/** This function gives the shape of the traces of each service in the window: how deep, how linked and how complete they are. */
export async function sinkTraceShape(input: SinkTraceShapeInput, context: SinkContext): Promise<SinkTraceShapeOutput> {
  return querySink(context.fetch, { route: "traceShape", window: windowOf(input) }, { ...input, signal: context.signal });
}
