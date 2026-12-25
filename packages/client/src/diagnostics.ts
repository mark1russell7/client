/**
 * The log records of the core: each line that the core writes with no logger is a log record of
 * OpenTelemetry too, so the sink of the program gets it with the trace of the call.
 *
 * - The core uses `@opentelemetry/api` only (decision D2 of otel-ts). With no logger provider, a
 *   record goes nowhere, and the console gets the line as before.
 * - The record goes out in the active context. Thus it has the trace id and the span id of the call.
 * - A mark replaces each known form of a secret in each text (`redactSecretShapes()`).
 * - A host gives its own logger (`recordLogger()` of `@procedures/peer`), which makes the record. The
 *   core then makes none, so a line gives one record.
 */

import { context, logs, SeverityNumber } from "@opentelemetry/api";
import { errorMessage } from "@mark1russell7/text";
import { redactSecretShapes } from "@mark1russell7/text/redact";
import type { LogFields, LogLevel } from "./logger.js";

/** The name of the scope of the log records of the core. */
export const DIAGNOSTIC_SCOPE = "@procedures/client";

/** The prefix of the attributes of a line. The field `requestId` gives `procedure.log.request_id`. */
export const LOG_ATTRIBUTE_PREFIX = "procedure.log.";

/** The severity of each level. */
const SEVERITIES = Object.freeze({ debug: SeverityNumber.DEBUG, info: SeverityNumber.INFO, warn: SeverityNumber.WARN, error: SeverityNumber.ERROR } as const);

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
 * procedure, as on the span of the call. Each other field gets the prefix and its name in snake case.
 * An empty field gives no attribute.
 */
export function logAttributes(fields: LogFields): Record<string, string | number | boolean> {
  const attributes: Record<string, string | number | boolean> = {};
  for (const [field, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    const name = field === "procedure" ? "rpc.method" : LOG_ATTRIBUTE_PREFIX + field.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
    attributes[name] = typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? value : attributeText(value);
  }
  return attributes;
}

/** This function gives the attributes of an error, with the names of the semantic conventions. */
function errorAttributes(error: unknown): Record<string, string> {
  if (error === undefined || error === null) return {};
  const message = errorMessage(error);
  if (!(error instanceof Error)) return { "exception.message": message };
  return { "exception.type": error.name, "exception.message": message, ...(error.stack === undefined ? {} : { "exception.stacktrace": error.stack }) };
}

/** This function makes one log record of a line, in the active context. It does not throw. */
export function recordLine(level: LogLevel, message: string, fields: LogFields): void {
  const { error, ...rest } = fields;
  const from = context.active();
  try {
    const logger = logs.getLogger(DIAGNOSTIC_SCOPE);
    if (!logger.enabled({ severityNumber: SEVERITIES[level], context: from })) return;
    const attributes: Record<string, string | number | boolean> = { ...logAttributes(rest), ...errorAttributes(error) };
    for (const [name, value] of Object.entries(attributes)) if (typeof value === "string") attributes[name] = redactSecretShapes(value);
    logger.emit({ severityNumber: SEVERITIES[level], severityText: level.toUpperCase(), body: redactSecretShapes(message), attributes, context: from });
  } catch {
    // A provider that fails must not stop the call that writes the line
  }
}
