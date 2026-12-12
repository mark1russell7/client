/**
 * The error record of a sink error: the record of `@mark1russell7/otel-ts/error`, with the procedure and the facts of
 * the sink. A view, a copy, a report and a log line then use one record, with its trace link and its context.
 */

import { errorRecord, type ErrorRecord, type ErrorRecordOptions } from "@mark1russell7/otel-ts/error";
import { SINK_ROUTES, SinkAnswerError, SinkQueryError, SinkTooOldError, type SinkRoute } from "./api.js";

/** The facts of an error record: flat values with no secret */
export type SinkErrorAttributes = Readonly<Record<string, string | number | boolean>>;

/** This function gives the route of a sink error, or `undefined` for another error. */
function routeOf(error: unknown): SinkRoute | undefined {
  return error instanceof SinkAnswerError || error instanceof SinkQueryError ? error.route : undefined;
}

/**
 * This function gives the facts of a sink error for its record: the route, the URL path and the HTTP status. A
 * `SinkTooOldError` also gives the version that the route needs. Another error gives no fact.
 */
export function sinkErrorAttributes(error: unknown): SinkErrorAttributes {
  const route = routeOf(error);
  const place = route === undefined ? {} : { "sink.route": route, "url.path": SINK_ROUTES[route] };
  if (error instanceof SinkTooOldError) return { ...place, "http.response.status_code": error.status, "sink.version.needed": error.needs };
  if (error instanceof SinkAnswerError) return { ...place, "http.response.status_code": error.status };
  if (error instanceof SinkQueryError) return { ...place, "http.response.status_code": 400, ...(error.position === undefined ? {} : { "sink.query.position": error.position }) };
  return {};
}

/**
 * This function gives the error record of a sink error. The record has the trace and the context keys of the active
 * context, or of `options.from`. The procedure is `sink.<route>` when the error knows its route. The facts come from
 * `sinkErrorAttributes`, and `options.attributes` adds to them. The function does not throw.
 */
export function sinkErrorRecord(error: unknown, options: ErrorRecordOptions = {}): ErrorRecord {
  const route = routeOf(error);
  const procedure = options.procedure ?? (route === undefined ? undefined : { name: `sink.${route}` });
  return errorRecord(error, {
    ...options,
    ...(procedure === undefined ? {} : { procedure }),
    attributes: { ...sinkErrorAttributes(error), ...options.attributes },
  });
}
