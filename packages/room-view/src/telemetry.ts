/**
 * The telemetry of the procedures `room.*`: a span and a duration histogram for each call, and a log record for each failure.
 *
 * - The spans, the metrics and the logs go through `@opentelemetry/api`. The host registers the providers, for example
 *   with `@mark1russell7/otel-ts`. With no provider, each call is a no-op.
 * - No attribute holds a value of a room file: an `id`, a name or a length is data of the caller.
 */

import { metrics, type Attributes, type Counter, type MeterProvider } from "@opentelemetry/api";
import { createProcedureTelemetry } from "@procedures/client/observed";
import type { RoomFinding } from "./file.js";

/** The name of the tracer, the meter and the logger of the procedures `room.*`. */
export const ROOM_SCOPE = "@procedures/room-view";

/** The histogram of the duration of each call of a procedure `room.*`, in seconds. */
export const ROOM_DURATION_METRIC = "room.call.duration";

/** The counter of the findings of `room.check`, with the part and the level of each finding as attributes. */
export const ROOM_FINDINGS_METRIC = "room.check.findings";

/** The counter of one meter provider. A new global provider gets a new counter. */
let instrument: { provider: MeterProvider; findings: Counter } | undefined;

/** This function counts the findings of a check, one point for each part and level. */
export function countFindings(findings: readonly RoomFinding[]): void {
  const provider = metrics.getMeterProvider();
  if (instrument?.provider !== provider) {
    instrument = { provider, findings: provider.getMeter(ROOM_SCOPE).createCounter(ROOM_FINDINGS_METRIC, { unit: "{finding}", description: "The findings of the checks of room files" }) };
  }
  const counts = new Map<string, { finding: RoomFinding; count: number }>();
  for (const finding of findings) {
    const key = `${finding.part} ${finding.level}`;
    counts.set(key, { finding, count: (counts.get(key)?.count ?? 0) + 1 });
  }
  for (const { finding, count } of counts.values()) instrument.findings.add(count, { "room.finding.part": finding.part, "room.finding.level": finding.level });
}

/** The name of the event of the log record of a failure. */
export const ROOM_FAILURE_EVENT = "room.call.failure";

const telemetry = createProcedureTelemetry({
  scope: ROOM_SCOPE,
  durationMetric: ROOM_DURATION_METRIC,
  durationDescription: "The duration of a call of a procedure room.*",
  failureEvent: ROOM_FAILURE_EVENT,
  failureBody: (method, type) => `${method} failed: ${type}`,
  attributes: { "rpc.system.name": "procedures" },
  errorType: (error) => (error instanceof Error ? error.name : "_OTHER"),
});

/**
 * This function runs the handler of a procedure in an active span, and records its duration. A failure sets the status
 * ERROR on the span and emits one log record. Then the error goes to the caller.
 */
export const observed = <T>(method: string, run: (note: (attributes: Attributes) => void) => T | Promise<T>): Promise<T> => telemetry.observed(method, run);
