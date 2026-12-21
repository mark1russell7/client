/**
 * The procedures `sink.addNote`, `sink.changeNote` and `sink.deleteNote`: the note writes of the sink.
 */

import type { SinkWriteFetch } from "../../call.js";
import { writeNote } from "../../notes.js";
import type { SinkAddNoteInput, SinkChangeNoteInput, SinkDeleteNoteInput, SinkNoteOutput } from "../../types.js";

/** The context of a note write: the write fetch, the signal of the call, and the headers for the request hook of the sink */
export interface SinkNoteContext {
  readonly fetch: SinkWriteFetch;
  readonly signal?: AbortSignal | undefined;
  readonly headers?: Readonly<Record<string, string>> | undefined;
}

/** This function adds a note to the sink, and gives its id. */
export async function sinkAddNote(input: SinkAddNoteInput, context: SinkNoteContext): Promise<SinkNoteOutput> {
  const { baseUrl, timeoutMs, ...note } = input;
  return writeNote(context.fetch, { write: "addNote", input: note }, { baseUrl, timeoutMs, signal: context.signal, headers: context.headers });
}

/** This function changes the fields of a note that the input gives. The other fields stay. */
export async function sinkChangeNote(input: SinkChangeNoteInput, context: SinkNoteContext): Promise<SinkNoteOutput> {
  const { baseUrl, timeoutMs, ...note } = input;
  return writeNote(context.fetch, { write: "changeNote", input: note }, { baseUrl, timeoutMs, signal: context.signal, headers: context.headers });
}

/** This function deletes a note of the sink. */
export async function sinkDeleteNote(input: SinkDeleteNoteInput, context: SinkNoteContext): Promise<SinkNoteOutput> {
  const { baseUrl, timeoutMs, id } = input;
  return writeNote(context.fetch, { write: "deleteNote", input: { id } }, { baseUrl, timeoutMs, signal: context.signal, headers: context.headers });
}
