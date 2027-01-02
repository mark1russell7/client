/** The SSE transport: a name of the API with no implementation. MCP replaced it with Streamable HTTP. */

import type { SseTransportOptions } from "../types.js";

/**
 * This function has no transport to give: it throws an error that names the HTTP transport.
 *
 * @deprecated Use `transport: "http"`, or the HTTP face of `createMcpHost()`. This name goes away in 0.79.0.
 * @throws Error - the SSE transport has no implementation
 */
export function createSseTransport(_options?: SseTransportOptions): never {
  throw new Error(
    "The SSE transport of MCP has no implementation here. Use transport: 'http' (Streamable HTTP), the HTTP transport of the current MCP specification, and mount its handleHttp on your listener.",
  );
}
