/**
 * The note writes of the OTLP sink as two pure parts: a request builder and an answer extractor. A note is a mark or a
 * region of a person on the time charts. The sink writes it with the annotations API of Grafana:
 *
 * - `POST /api/annotations` adds a note, and the answer gives its id.
 * - `PATCH /api/annotations/{id}` changes the fields of a note that the body gives.
 * - `DELETE /api/annotations/{id}` deletes a note.
 *
 * The sink takes a write only through its request hook for notes. With no hook, it refuses each write with 403. A sink
 * that is older than `CHART_EVENTS_SINK_VERSION` has no such route, and it answers 404 with no JSON message.
 */

import * as z from "zod";
import { CHART_EVENTS_SINK_VERSION, SINK_NOTES_PATH, SINK_TOO_OLD, SINK_UPGRADE_STEPS, SinkAnswerError, SinkInputError, tagProblems } from "./api.js";
import { DEFAULT_SINK_URL, MAX_NOTE_TEXT, type SinkAddNoteInput, type SinkChangeNoteInput, type SinkDeleteNoteInput, type SinkNoteOutput } from "./types.js";
import { baseOrProblems, excerpt, parseJson } from "./shared.js";
import { sendToSink, type SinkCallOptions, type SinkMethod, type SinkWriteFetch } from "./call.js";

/** The method and the path template of each note write */
export const SINK_NOTE_WRITES: { readonly [W in SinkNoteWrite]: { readonly method: SinkMethod; readonly template: string } } = {
  addNote: { method: "POST", template: SINK_NOTES_PATH },
  changeNote: { method: "PATCH", template: `${SINK_NOTES_PATH}/{id}` },
  deleteNote: { method: "DELETE", template: `${SINK_NOTES_PATH}/{id}` },
};

/** The name of a note write */
export type SinkNoteWrite = "addNote" | "changeNote" | "deleteNote";

/** The names of the note writes */
export const SINK_NOTE_WRITE_NAMES: readonly SinkNoteWrite[] = ["addNote", "changeNote", "deleteNote"];

/** The input of each note write, without the base URL and the time limit */
export interface SinkNoteInputs {
  readonly addNote: Omit<SinkAddNoteInput, "baseUrl" | "timeoutMs">;
  readonly changeNote: Omit<SinkChangeNoteInput, "baseUrl" | "timeoutMs">;
  readonly deleteNote: Omit<SinkDeleteNoteInput, "baseUrl" | "timeoutMs">;
}

/** One note write: the name of the write and its input */
export type SinkNoteCommand = { [W in SinkNoteWrite]: { readonly write: W; readonly input: SinkNoteInputs[W] } }[SinkNoteWrite];

/** One request of a note write. Its fields fit the `init` of `fetch`. */
export interface SinkNoteRequest {
  readonly method: SinkMethod;
  readonly url: string;
  /** The path with no id, for the span and the metric */
  readonly template: string;
  readonly headers: Readonly<Record<string, string>>;
  /** The JSON body, or no body for a delete */
  readonly body?: string | undefined;
}

/** The codes of a `SinkNoteError` */
export type SinkNoteCode = "SINK_NOTE_INVALID" | "SINK_NOTE_REFUSED" | "SINK_NOTE_NOT_FOUND" | "SINK_NOTES_FULL" | "SINK_NOTE_FAILED" | typeof SINK_TOO_OLD;

/**
 * The extractor throws this error when the sink refuses a note write. The code tells the cause:
 *
 * - `SINK_NOTE_INVALID`: 400, the sink found problems in the body.
 * - `SINK_NOTE_REFUSED`: 403, the request hook of the sink refused the write, or the sink has no hook.
 * - `SINK_NOTE_NOT_FOUND`: 404 with a JSON message, the sink has no note with the id.
 * - `SINK_NOTES_FULL`: 409, the sink has its most notes.
 * - `SINK_NOTE_FAILED`: another status, or a body of an unknown shape.
 */
export class SinkNoteError extends SinkAnswerError {
  readonly code: SinkNoteCode;
  readonly write: SinkNoteWrite;
  readonly method: SinkMethod;
  /** The path template of the write, for example `/api/annotations/{id}` */
  readonly template: string;
  /** The problems of the sink, for a `SINK_NOTE_INVALID` */
  readonly problems: readonly string[];
  readonly retryable: boolean;

  constructor(write: SinkNoteWrite, code: SinkNoteCode, status: number, message: string, problems: readonly string[] = []) {
    super(message, status);
    this.code = code;
    this.write = write;
    this.method = SINK_NOTE_WRITES[write].method;
    this.template = SINK_NOTE_WRITES[write].template;
    this.problems = problems;
    this.retryable = code === "SINK_NOTE_FAILED" && status >= 500;
  }
}

/**
 * The extractor throws this error when the sink has no route of the note writes: the sink is older than `needs`. Its
 * code is `SINK_TOO_OLD`, as the code of a `SinkTooOldError` of a query. A retry gives the same answer.
 */
export class SinkNoteTooOldError extends SinkNoteError {
  override readonly code: typeof SINK_TOO_OLD = SINK_TOO_OLD;
  override readonly retryable: false = false;
  /** The first version of the sink with the note writes */
  readonly needs: string;
  /** The steps that upgrade the sink, from `SINK_UPGRADE_STEPS` */
  readonly steps: readonly string[];

  constructor(write: SinkNoteWrite) {
    const { method, template } = SINK_NOTE_WRITES[write];
    const [install, restart] = SINK_UPGRADE_STEPS;
    super(
      write,
      SINK_TOO_OLD,
      404,
      `The sink is older than version ${CHART_EVENTS_SINK_VERSION}, the first version with the route ${method} ${template}. To upgrade the sink, run "${install}", then "${restart}".`,
    );
    this.needs = CHART_EVENTS_SINK_VERSION;
    this.steps = SINK_UPGRADE_STEPS;
  }
}

/** This function gives the problems of the time and the end of a note. An end before the time is a problem. */
function timeProblems(timeMs: number | undefined, timeEndMs: number | null | undefined): string[] {
  const problems: string[] = [];
  const isTime = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;
  if (timeMs !== undefined && !isTime(timeMs)) problems.push("timeMs must be a time in milliseconds from 0");
  if (typeof timeEndMs === "number" && !isTime(timeEndMs)) problems.push("timeEndMs must be a time in milliseconds from 0, or null");
  if (timeMs !== undefined && typeof timeEndMs === "number" && timeEndMs < timeMs) problems.push("timeEndMs must not be before timeMs");
  return problems;
}

/** This function gives the problems of the text of a note. */
function textProblems(text: string | undefined): string[] {
  return text !== undefined && (text.trim() === "" || text.length > MAX_NOTE_TEXT) ? [`text must have from 1 to ${MAX_NOTE_TEXT} characters, not only spaces`] : [];
}

/** This function gives the problems of the id of a note. */
function idProblems(id: number): string[] {
  return Number.isSafeInteger(id) && id > 0 ? [] : ["id must be the id of a note: a whole number from 1"];
}

/** This function gives the body of a note in the shape of the annotations API of Grafana: `time`, `timeEnd`, `text` and `tags`. */
function bodyOf(note: { readonly timeMs?: number | undefined; readonly timeEndMs?: number | null | undefined; readonly text?: string | undefined; readonly tags?: readonly string[] | undefined }): string {
  return JSON.stringify({
    ...(note.timeMs === undefined ? {} : { time: note.timeMs }),
    ...(note.timeEndMs === undefined ? {} : { timeEnd: note.timeEndMs }),
    ...(note.text === undefined ? {} : { text: note.text }),
    ...(note.tags === undefined ? {} : { tags: note.tags }),
  });
}

/**
 * This function gives the request of one note write. It throws a `SinkInputError` for a bad field: the time, the end,
 * the text, the tags, the id or the base URL. A change with no field is a problem. The default base URL is
 * `DEFAULT_SINK_URL`. The `extra` headers go with the request, for example the token of the request hook of the sink.
 */
export function noteRequest(command: SinkNoteCommand, baseUrl: string = DEFAULT_SINK_URL, extra: Readonly<Record<string, string>> = {}): SinkNoteRequest {
  const problems: string[] = [];
  let body: string | undefined;
  let id: number | undefined;
  if (command.write === "addNote") {
    const note = command.input;
    problems.push(...timeProblems(note.timeMs, note.timeEndMs), ...textProblems(note.text), ...tagProblems(note.tags));
    if (note.text === undefined) problems.push(`text must have from 1 to ${MAX_NOTE_TEXT} characters, not only spaces`);
    body = bodyOf(note);
  } else if (command.write === "changeNote") {
    const note = command.input;
    id = note.id;
    problems.push(...idProblems(note.id), ...timeProblems(note.timeMs, note.timeEndMs), ...textProblems(note.text), ...tagProblems(note.tags));
    if (note.timeMs === undefined && note.timeEndMs === undefined && note.text === undefined && note.tags === undefined) {
      problems.push("a change must give timeMs, timeEndMs, text or tags");
    }
    body = bodyOf(note);
  } else {
    id = command.input.id;
    problems.push(...idProblems(command.input.id));
  }
  const base = baseOrProblems(baseUrl);
  if ("problems" in base) problems.push(...base.problems);
  if (problems.length > 0 || "problems" in base) throw new SinkInputError(problems);
  const { method, template } = SINK_NOTE_WRITES[command.write];
  return {
    method,
    url: `${base.base}${SINK_NOTES_PATH}${id === undefined ? "" : `/${id}`}`,
    template,
    headers: { ...extra, accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body }),
  };
}

const messageBody = z.object({ message: z.string() });
const addedBody = z.object({ id: z.number().int().positive() });

/**
 * This function reads the answer of the sink to a note write: its HTTP status and its body text. `id` is the id of
 * the note of a change or a delete.
 *
 * - A 200 gives the id of the note. For an add, the id comes from the body.
 * - A 404 to an add, or a 404 with no JSON message, throws a `SinkNoteTooOldError` with the code `SINK_TOO_OLD`.
 * - A 404 with a JSON message to a change or a delete throws a `SinkNoteError` with the code `SINK_NOTE_NOT_FOUND`.
 * - Another status throws a `SinkNoteError` with the code of the status.
 */
export function readNoteAnswer(write: SinkNoteWrite, status: number, text: string, id?: number): SinkNoteOutput {
  const { method, template } = SINK_NOTE_WRITES[write];
  const path = `${method} ${template}`;
  const body = parseJson(text);
  const message = messageBody.safeParse(body);
  const said = message.success ? message.data.message : excerpt(text);
  if (status === 200) {
    if (write === "addNote") {
      const added = addedBody.safeParse(body);
      if (!added.success) throw new SinkNoteError(write, "SINK_NOTE_FAILED", status, `The answer of the sink for ${path} has no id of the note: ${excerpt(text)}`);
      return { id: added.data.id };
    }
    if (id === undefined) throw new SinkNoteError(write, "SINK_NOTE_FAILED", status, `The extractor of ${path} needs the id of the note`);
    return { id };
  }
  if (status === 404 && (write === "addNote" || !message.success)) throw new SinkNoteTooOldError(write);
  if (status === 404) throw new SinkNoteError(write, "SINK_NOTE_NOT_FOUND", status, `The sink has no note with the id ${id ?? "?"}: ${said}`);
  if (status === 400) throw new SinkNoteError(write, "SINK_NOTE_INVALID", status, `The sink refused the note of ${path}: ${said}`, said.split("; "));
  if (status === 403) throw new SinkNoteError(write, "SINK_NOTE_REFUSED", status, `The sink refused the write ${path}: ${said}`);
  if (status === 409) throw new SinkNoteError(write, "SINK_NOTES_FULL", status, `The sink refused the note of ${path}: ${said}`);
  throw new SinkNoteError(write, "SINK_NOTE_FAILED", status, `The sink gave HTTP ${status} for ${path}: ${said}`);
}

/** This function tells if an error is a `SinkNoteError`, also a copy of one from another face with its code. */
export function isSinkNoteError(error: unknown): error is { readonly code: SinkNoteCode; readonly message: string } {
  if (error instanceof SinkNoteError) return true;
  const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined;
  return typeof code === "string" && code.startsWith("SINK_NOTE");
}

/**
 * This function sends one note write to the sink and reads its answer. The builder examines the input before the
 * request. `headers` go with the request, for the request hook of the sink.
 */
export async function writeNote(
  fetch: SinkWriteFetch,
  command: SinkNoteCommand,
  options: SinkCallOptions & { readonly headers?: Readonly<Record<string, string>> | undefined },
): Promise<SinkNoteOutput> {
  const baseUrl = options.baseUrl ?? DEFAULT_SINK_URL;
  const request = noteRequest(command, baseUrl, options.headers);
  const send = (url: string, init: { readonly headers: Readonly<Record<string, string>>; readonly signal: AbortSignal }) =>
    fetch(url, { ...init, method: request.method, ...(request.body === undefined ? {} : { body: request.body }) });
  const answer = await sendToSink(send, request, { baseUrl, timeoutMs: options.timeoutMs, signal: options.signal });
  return readNoteAnswer(command.write, answer.status, answer.text, command.write === "addNote" ? undefined : command.input.id);
}
