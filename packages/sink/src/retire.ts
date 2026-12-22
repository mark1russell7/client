/**
 * The retire of a service as two pure parts: a request builder and an answer reader. A service that a person stops on
 * purpose is quiet, so the gate of the shape of the traces fails. A retire record tells the gate that the stop is good.
 * The sink adds the record with `POST /api/trace-shape/retired` and gives it the time of the sink.
 */

import * as z from "zod";
import { SINK_ROUTES, SinkAnswerError, SinkInputError, SinkQueryError, SinkTooOldError } from "./api.js";
import { sendToSink, type SinkCallOptions, type SinkWriteFetch } from "./call.js";
import { baseOrProblems, excerpt, parseJson } from "./shared.js";
import { DEFAULT_SINK_URL, MAX_RETIRE_REASON, MAX_RETIRE_SERVICE, RetiredServiceViewSchema, type SinkRetireServiceInput, type SinkRetireServiceOutput } from "./types.js";

/** The service and the reason of a retire, without the base URL and the time limit */
export type SinkRetire = Pick<SinkRetireServiceInput, "service" | "reason">;

/** The request of a retire. Its fields fit the `init` of `fetch`. */
export interface SinkRetireRequest {
  readonly method: "POST";
  readonly url: string;
  readonly headers: { readonly accept: "application/json"; readonly "content-type": "application/json" };
  readonly body: string;
}

const textProblems = (field: string, text: string, most: number): string[] =>
  text.trim() === "" || text.length > most ? [`${field} must have from 1 to ${most} characters, not only spaces`] : [];

/** This function gives the request of a retire. It throws a `SinkInputError` for a bad service, reason or base URL. */
export function retireRequest(retire: SinkRetire, baseUrl: string = DEFAULT_SINK_URL): SinkRetireRequest {
  const problems = [...textProblems("service", retire.service, MAX_RETIRE_SERVICE), ...textProblems("reason", retire.reason, MAX_RETIRE_REASON)];
  const base = baseOrProblems(baseUrl);
  if ("problems" in base) problems.push(...base.problems);
  if (problems.length > 0 || "problems" in base) throw new SinkInputError(problems);
  return {
    method: "POST",
    url: `${base.base}${SINK_ROUTES.retiredServices}`,
    headers: { accept: "application/json", "content-type": "application/json" },
    // The sink refuses a body with another field, so the body has only these two.
    body: JSON.stringify({ service: retire.service, reason: retire.reason }),
  };
}

const problemsBody = z.object({ problems: z.array(z.string()).min(1) });

/**
 * This function reads the answer of the sink to a retire. A 200 gives the record. A 400 with problems throws a
 * `SinkQueryError`. A 404 throws a `SinkTooOldError`, because the list and the write of the retires came in one version.
 * Another status, or a body of an unknown shape, throws a `SinkAnswerError`.
 */
export function readRetireAnswer(status: number, text: string): SinkRetireServiceOutput {
  const path = `POST ${SINK_ROUTES.retiredServices}`;
  const body = parseJson(text);
  if (status === 400) {
    const refused = problemsBody.safeParse(body);
    if (refused.success) throw new SinkQueryError(path, refused.data.problems, undefined, "retiredServices");
  }
  if (status === 404) throw new SinkTooOldError("retiredServices");
  if (status !== 200) throw new SinkAnswerError(`The sink gave HTTP ${status} for ${path}: ${excerpt(text)}.`, status, "retiredServices");
  const record = RetiredServiceViewSchema.safeParse(body);
  if (!record.success) throw new SinkAnswerError(`The answer of the sink for ${path} has an unknown shape: ${excerpt(text)}`, status, "retiredServices");
  return record.data;
}

/** This function sends one retire to the sink and reads its answer. The builder examines the input before the request. */
export async function retireService(fetch: SinkWriteFetch, retire: SinkRetire, options: SinkCallOptions): Promise<SinkRetireServiceOutput> {
  const baseUrl = options.baseUrl ?? DEFAULT_SINK_URL;
  const { method, url, headers, body } = retireRequest(retire, baseUrl);
  const answer = await sendToSink(
    (target, init) => fetch(target, { ...init, method, body }),
    { method, url, template: SINK_ROUTES.retiredServices, headers: { ...headers } },
    { baseUrl, timeoutMs: options.timeoutMs, signal: options.signal },
  );
  return readRetireAnswer(answer.status, answer.text);
}
