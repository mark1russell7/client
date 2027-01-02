/** The log records of this package. They carry the trace of the active context, and a library writes no console line. */

import { errorMessage } from "@mark1russell7/text";
import { diagnostics, type Diagnostics } from "@mark1russell7/otel-ts/log";

/** The logger of the package: each record goes to the logger provider of the program. */
export const log: Diagnostics = diagnostics("@procedures/mcp-server");

/** This function writes a warning for an error that does not stop the program: the caller goes on without the part that failed. */
export function warnOf(message: string, error: unknown, attributes: Readonly<Record<string, string | number>> = {}): void {
  log.warn(message, { ...attributes, "error.message": errorMessage(error) });
}
