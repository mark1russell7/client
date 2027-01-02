/** The log records of this package. They carry the trace of the active context, and a library writes no console line. */

import { diagnostics, type Diagnostics } from "@mark1russell7/otel-ts/log";

/** The logger of the package: each record goes to the logger provider of the program. */
export const log: Diagnostics = diagnostics("@procedures/mcp-server");
