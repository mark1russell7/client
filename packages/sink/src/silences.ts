/**
 * The silence writes of the OTLP sink as two pure parts: a request builder and an answer extractor. A silence stops the
 * notices of the alerts whose labels fit its matchers, from its start to its end. The alerts stay in the lists.
 *
 * - `POST /api/alerts/silences` adds a silence, and the answer gives the silence with its id and its writer.
 * - `DELETE /api/alerts/silences/{id}` ends a silence at the time of the sink. A second end changes nothing.
 *
 * The sink takes a write only through its request hook for silences, which gives the principal of the writer. With no
 * hook, it refuses each write with 403. A sink that is older than `SILENCES_SINK_VERSION` has no such route, and it
 * answers 404 with no JSON message.
 */

import * as z from "zod";
import { SILENCES_SINK_VERSION, SINK_SILENCES_PATH, SINK_TOO_OLD, SINK_UPGRADE_STEPS, SinkAnswerError, SinkInputError } from "./api.js";
import { sendToSink, type SinkCallOptions, type SinkMethod, type SinkWriteFetch } from "./call.js";
import { baseOrProblems, excerpt, parseJson } from "./shared.js";
import {
  DEFAULT_SINK_URL,
  MAX_SILENCE_ID,
  MAX_SILENCE_MATCHERS,
  MAX_SILENCE_MS,
  MAX_SILENCE_TEXT,
  SinkSilenceOutputSchema,
  type AlertLabelMatcherView,
  type SinkAddSilenceInput,
  type SinkEndSilenceInput,
  type SinkEndSilenceOutput,
  type SinkSilenceOutput,
} from "./types.js";

/** The method and the path template of each silence write */
export const SINK_SILENCE_WRITES: { readonly [W in SinkSilenceWrite]: { readonly method: SinkMethod; readonly template: string } } = {
  addSilence: { method: "POST", template: SINK_SILENCES_PATH },
  endSilence: { method: "DELETE", template: `${SINK_SILENCES_PATH}/{id}` },
};

/** The name of a silence write */
export type SinkSilenceWrite = "addSilence" | "endSilence";

/** The names of the silence writes */
export const SINK_SILENCE_WRITE_NAMES: readonly SinkSilenceWrite[] = ["addSilence", "endSilence"];

/** The input of each silence write, without the base URL and the time limit */
export interface SinkSilenceInputs {
  readonly addSilence: Omit<SinkAddSilenceInput, "baseUrl" | "timeoutMs">;
  readonly endSilence: Omit<SinkEndSilenceInput, "baseUrl" | "timeoutMs">;
}

/** The answer of each silence write */
export interface SinkSilenceOutputs {
  readonly addSilence: SinkSilenceOutput;
  readonly endSilence: SinkEndSilenceOutput;
}

/** One silence write: the name of the write and its input */
export type SinkSilenceCommand = { [W in SinkSilenceWrite]: { readonly write: W; readonly input: SinkSilenceInputs[W] } }[SinkSilenceWrite];

/** One request of a silence write. Its fields fit the `init` of `fetch`. */
export interface SinkSilenceRequest {
  readonly method: SinkMethod;
  readonly url: string;
  /** The path with no id, for the span and the metric */
  readonly template: string;
  readonly headers: Readonly<Record<string, string>>;
  /** The JSON body, or no body for an end */
  readonly body?: string | undefined;
}

/** The codes of a `SinkSilenceError` */
export type SinkSilenceCode =
  | "SINK_SILENCE_INVALID"
  | "SINK_SILENCE_REFUSED"
  | "SINK_SILENCE_NOT_FOUND"
  | "SINK_SILENCE_CONFLICT"
  | "SINK_SILENCE_FAILED"
  | typeof SINK_TOO_OLD;

/**
 * The extractor throws this error when the sink refuses a silence write. The code tells the cause:
 *
 * - `SINK_SILENCE_INVALID`: 400, the sink found problems in the body.
 * - `SINK_SILENCE_REFUSED`: 403, the request hook of the sink refused the write, or the sink has no hook.
 * - `SINK_SILENCE_NOT_FOUND`: 404 with a JSON message. The sink has no silence of a person with the id. A silence of
 *   the settings of the sink also gives this code, because only the settings end it.
 * - `SINK_SILENCE_CONFLICT`: 409, the sink has no alert rule, or it has its most open silences.
 * - `SINK_SILENCE_FAILED`: another status, or a body of an unknown shape.
 */
export class SinkSilenceError extends SinkAnswerError {
  readonly code: SinkSilenceCode;
  readonly write: SinkSilenceWrite;
  readonly method: SinkMethod;
  /** The path template of the write, for example `/api/alerts/silences/{id}` */
  readonly template: string;
  /** The problems of the sink, for a `SINK_SILENCE_INVALID` */
  readonly problems: readonly string[];
  readonly retryable: boolean;

  constructor(write: SinkSilenceWrite, code: SinkSilenceCode, status: number, message: string, problems: readonly string[] = []) {
    super(message, status);
    this.code = code;
    this.write = write;
    this.method = SINK_SILENCE_WRITES[write].method;
    this.template = SINK_SILENCE_WRITES[write].template;
    this.problems = problems;
    // A second add makes a second silence. Thus only an end is safe to send again.
    this.retryable = write === "endSilence" && code === "SINK_SILENCE_FAILED" && status >= 500;
  }
}

/**
 * The extractor throws this error when the sink has no route of the silence writes: the sink is older than `needs`. Its
 * code is `SINK_TOO_OLD`, as the code of a `SinkTooOldError` of a query. A retry gives the same answer.
 */
export class SinkSilenceTooOldError extends SinkSilenceError {
  override readonly code: typeof SINK_TOO_OLD = SINK_TOO_OLD;
  override readonly retryable: false = false;
  /** The first version of the sink with the silence writes */
  readonly needs: string;
  /** The steps that upgrade the sink, from `SINK_UPGRADE_STEPS` */
  readonly steps: readonly string[];

  constructor(write: SinkSilenceWrite) {
    const { method, template } = SINK_SILENCE_WRITES[write];
    const [install, restart] = SINK_UPGRADE_STEPS;
    super(
      write,
      SINK_TOO_OLD,
      404,
      `The sink is older than version ${SILENCES_SINK_VERSION}, the first version with the route ${method} ${template}. To upgrade the sink, run "${install}", then "${restart}".`,
    );
    this.needs = SILENCES_SINK_VERSION;
    this.steps = SINK_UPGRADE_STEPS;
  }
}

/** This function gives the problems of the matchers of a silence. The sink examines the regular expressions. */
function matcherProblems(matchers: readonly AlertLabelMatcherView[]): string[] {
  if (matchers.length === 0 || matchers.length > MAX_SILENCE_MATCHERS) return [`matchers must have from 1 to ${MAX_SILENCE_MATCHERS} matchers`];
  return matchers.flatMap(({ label, value }, at) => [
    ...(label === "" || label.length > MAX_SILENCE_TEXT ? [`matchers[${at}].label must have from 1 to ${MAX_SILENCE_TEXT} characters`] : []),
    ...(value.length > MAX_SILENCE_TEXT ? [`matchers[${at}].value must have at most ${MAX_SILENCE_TEXT} characters`] : []),
  ]);
}

/** This function gives the problems of the times of a silence. The sink examines the end against its own time. */
function silenceTimeProblems(startsMs: number | undefined, endsMs: number): string[] {
  const isTime = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;
  const problems: string[] = [];
  if (startsMs !== undefined && !isTime(startsMs)) problems.push("startsMs must be a time in milliseconds from 0");
  if (!isTime(endsMs)) problems.push("endsMs must be a time in milliseconds from 0");
  if (problems.length > 0 || startsMs === undefined) return problems;
  if (endsMs <= startsMs) problems.push("endsMs must be after startsMs");
  if (endsMs - startsMs > MAX_SILENCE_MS) problems.push("endsMs must be at most 366 days after startsMs");
  return problems;
}

/**
 * This function gives the request of one silence write. It throws a `SinkInputError` for a bad field: the matchers, the
 * times, the comment, the id or the base URL. The default base URL is `DEFAULT_SINK_URL`. The `extra` headers go with
 * the request, for example the token of the request hook of the sink.
 */
export function silenceRequest(command: SinkSilenceCommand, baseUrl: string = DEFAULT_SINK_URL, extra: Readonly<Record<string, string>> = {}): SinkSilenceRequest {
  const problems: string[] = [];
  let body: string | undefined;
  let path = SINK_SILENCES_PATH as string;
  if (command.write === "addSilence") {
    const { matchers, startsMs, endsMs, comment } = command.input;
    problems.push(...matcherProblems(matchers), ...silenceTimeProblems(startsMs, endsMs));
    if (comment !== undefined && comment.length > MAX_SILENCE_TEXT) problems.push(`comment must have at most ${MAX_SILENCE_TEXT} characters`);
    // The sink refuses a body with another field, so the body has only these four.
    body = JSON.stringify({ matchers: matchers.map(({ label, op, value }) => ({ label, op, value })), startsMs, endsMs, comment });
  } else {
    const { id } = command.input;
    // A path segment of dots changes the path of the URL, and an encoded dot does the same.
    if (id.length > MAX_SILENCE_ID || !/^[A-Za-z0-9_-]+$/.test(id)) problems.push(`id must be the id of a silence: from 1 to ${MAX_SILENCE_ID} letters, digits, - and _`);
    path += `/${id}`;
  }
  const base = baseOrProblems(baseUrl);
  if ("problems" in base) problems.push(...base.problems);
  if (problems.length > 0 || "problems" in base) throw new SinkInputError(problems);
  const { method, template } = SINK_SILENCE_WRITES[command.write];
  return {
    method,
    url: `${base.base}${path}`,
    template,
    headers: { ...extra, accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body }),
  };
}

const problemsBody = z.object({ problems: z.array(z.string()).min(1) });
const errorBody = z.object({ error: z.string() });
const endedBody = z.object({ id: z.string().min(1) });

/**
 * This function reads the answer of the sink to a silence write: its HTTP status and its body text.
 *
 * - A 200 gives the silence of an add, or the id of an end.
 * - A 404 to an add, or a 404 with no JSON message, throws a `SinkSilenceTooOldError` with the code `SINK_TOO_OLD`.
 * - Another status throws a `SinkSilenceError` with the code of the status.
 */
export function readSilenceAnswer<W extends SinkSilenceWrite>(write: W, status: number, text: string): SinkSilenceOutputs[W] {
  const { method, template } = SINK_SILENCE_WRITES[write];
  const path = `${method} ${template}`;
  const body = parseJson(text);
  if (status === 200) {
    const read = (write === "addSilence" ? SinkSilenceOutputSchema : endedBody).safeParse(body);
    if (read.success) return read.data as SinkSilenceOutputs[W];
    throw new SinkSilenceError(write, "SINK_SILENCE_FAILED", status, `The answer of the sink for ${path} has an unknown shape: ${excerpt(text)}`);
  }
  const refused = problemsBody.safeParse(body);
  if (status === 400 && refused.success) {
    const { problems } = refused.data;
    throw new SinkSilenceError(write, "SINK_SILENCE_INVALID", status, `The sink refused the silence of ${path}: ${problems.join("; ")}`, problems);
  }
  const message = errorBody.safeParse(body);
  const said = message.success ? message.data.error : excerpt(text);
  if (status === 404 && (write === "addSilence" || !message.success)) throw new SinkSilenceTooOldError(write);
  if (status === 404) throw new SinkSilenceError(write, "SINK_SILENCE_NOT_FOUND", status, `The sink has no silence of a person with the id: ${said}`);
  if (status === 403) throw new SinkSilenceError(write, "SINK_SILENCE_REFUSED", status, `The sink refused the write ${path}: ${said}`);
  if (status === 409) throw new SinkSilenceError(write, "SINK_SILENCE_CONFLICT", status, `The sink refused the silence of ${path}: ${said}`);
  throw new SinkSilenceError(write, "SINK_SILENCE_FAILED", status, `The sink gave HTTP ${status} for ${path}: ${said}`);
}

/** This function tells if an error is a `SinkSilenceError`, also a copy of one from another face with its code. */
export function isSinkSilenceError(error: unknown): error is { readonly code: SinkSilenceCode; readonly message: string } {
  if (error instanceof SinkSilenceError) return true;
  const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined;
  return typeof code === "string" && code.startsWith("SINK_SILENCE_");
}

/**
 * This function sends one silence write to the sink and reads its answer. The builder examines the input before the
 * request. `headers` go with the request, for the request hook of the sink. The function sends each write one time.
 */
export async function writeSilence<W extends SinkSilenceWrite>(
  fetch: SinkWriteFetch,
  write: W,
  input: SinkSilenceInputs[W],
  options: SinkCallOptions & { readonly headers?: Readonly<Record<string, string>> | undefined },
): Promise<SinkSilenceOutputs[W]> {
  const baseUrl = options.baseUrl ?? DEFAULT_SINK_URL;
  const request = silenceRequest({ write, input } as SinkSilenceCommand, baseUrl, options.headers);
  const answer = await sendToSink(
    (url, init) => fetch(url, { ...init, method: request.method, ...(request.body === undefined ? {} : { body: request.body }) }),
    request,
    { baseUrl, timeoutMs: options.timeoutMs, signal: options.signal },
  );
  return readSilenceAnswer(write, answer.status, answer.text);
}
