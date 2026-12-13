/**
 * The procedure handler of HTTP on Node: the handler of `handler.ts` with the compressor of
 * `node:zlib`.
 *
 * `handler.ts` loads no Node module (CLI-3), so its compression needs a compressor from its
 * caller. This module gives `zlibCompressor()` as the default compressor. The entry
 * `@procedures/client/node` exports this `procedureHandler`.
 */

import type { RequestHandler } from "../../../server/types.js";
import { createProcedureHandler, type NodeProcedureHandler, type ProcedureHandlerOptions } from "./handler.js";
import { zlibCompressor } from "./zlib-compressor.js";

/** The default compressor: Brotli quality 4 and gzip level 6 */
const DEFAULT_COMPRESSOR = zlibCompressor();

/**
 * This function makes a procedure handler: a request handler of `node:http` that serves the
 * procedures of `server` under `options.basePath`, with wire protocol v1.
 *
 * A JSON answer of 1 KiB or more goes with `br` or `gzip` when the request accepts one of them.
 * The compression uses `zlibCompressor()`, unless `options.compression` gives another compressor
 * or is `false`.
 *
 * @example
 * ```typescript
 * const server = new ProcedureServer({ registry, token });
 * const procedures = procedureHandler(server, { basePath: "/api/proc" });
 * createServer((req, res) => {
 *   if (procedures(req, res)) return;
 *   appRoutes(req, res); // for example /api/chat
 * }).listen(4820);
 * ```
 */
export function procedureHandler(server: RequestHandler, options: ProcedureHandlerOptions = {}): NodeProcedureHandler {
  return createProcedureHandler(server, options, { compressor: DEFAULT_COMPRESSOR });
}
