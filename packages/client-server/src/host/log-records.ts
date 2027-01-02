/**
 * The log records of a host: each line of the server, the faces and the transports as a log record
 * of OpenTelemetry, through the log bridge of otel-ts (`diagnostics()` of `@mark1russell7/otel-ts/log`).
 *
 * - The record goes out in the active context. Thus it has the trace id and the span id of the call,
 *   and the processors of otel-ts add its context keys, for example `request.id` and `enduser.id`.
 * - The server writes a failure in the context of its call, also after the span of the call ended.
 * - The bridge removes the known secret forms from each text. With no logger provider, a record goes
 *   nowhere, and the console gets its lines as before.
 */

import { diagnostics } from "@mark1russell7/otel-ts/log";
import { LOG_ATTRIBUTE_PREFIX, logAttributes, telemetryErrorOf, type Logger } from "@procedures/client";

/** The name of the scope of the log records of a host. */
export const HOST_LOG_SCOPE = "@procedures/peer";

/** The prefix of the attributes of a line. The field `requestId` gives `procedure.log.request_id`. */
export const HOST_LOG_PREFIX: "procedure.log." = LOG_ATTRIBUTE_PREFIX;

/** The records go to the global logger provider of the moment of each line, so a host can start before the SDK. */
const records = diagnostics(HOST_LOG_SCOPE);

/**
 * This function gives a logger that makes a log record of each line. With `next`, the line goes to
 * `next` too, and the console gets nothing. Without it, the console gets its lines as without a logger.
 */
export function recordLogger(next?: Logger): Logger {
  return {
    log(level, message, fields) {
      if (level === "error") {
        const { error, ...rest } = fields;
        // The console and the next logger get the error as it is: an operator reads them at the host
        records.error(message, telemetryErrorOf(error), logAttributes(rest));
      } else {
        records[level](message, logAttributes(fields));
      }
      next?.log(level, message, fields);
    },
    keepsConsole: next === undefined || next.keepsConsole === true,
  };
}
