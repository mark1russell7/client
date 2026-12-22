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

import { diagnostics, type DiagnosticAttributes } from "@mark1russell7/otel-ts/log";
import type { LogFields, Logger } from "@procedures/client";

/** The name of the scope of the log records of a host. */
export const HOST_LOG_SCOPE = "@procedures/peer";

/** The prefix of the attributes of a line. The field `requestId` gives `procedure.log.request_id`. */
export const HOST_LOG_PREFIX = "procedure.log.";

/** This function gives the attribute name of a field: the prefix and the name in snake case. */
const attributeName = (field: string): string => HOST_LOG_PREFIX + field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

/** This function gives an object as text. An object that JSON cannot write gives its text of `String()`. */
function attributeText(value: unknown): string {
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/**
 * This function gives the attributes of the fields of a line. `rpc.method` is the name of the
 * procedure, as on the span of the call. The field `error` of an error line is not here: the bridge
 * makes the error record of it.
 */
function attributesOf(fields: LogFields): DiagnosticAttributes {
  const attributes: Record<string, string | number | boolean> = {};
  for (const [field, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    const name = field === "procedure" ? "rpc.method" : attributeName(field);
    attributes[name] = typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? value : attributeText(value);
  }
  return attributes;
}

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
        records.error(message, error, attributesOf(rest));
      } else {
        records[level](message, attributesOf(fields));
      }
      next?.log(level, message, fields);
    },
    keepsConsole: next === undefined || next.keepsConsole === true,
  };
}
