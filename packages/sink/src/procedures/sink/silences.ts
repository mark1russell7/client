/**
 * The procedures `sink.addSilence` and `sink.endSilence`: the silence writes of the sink.
 */

import { writeSilence } from "../../silences.js";
import type { SinkAddSilenceInput, SinkEndSilenceInput, SinkEndSilenceOutput, SinkSilenceOutput } from "../../types.js";
import type { SinkNoteContext } from "./notes.js";

/** The context of a silence write: the write fetch, the signal of the call, and the headers for the request hook of the sink */
export type SinkSilenceContext = SinkNoteContext;

/** This function adds a silence to the sink, and gives the silence that the sink stores. */
export async function sinkAddSilence(input: SinkAddSilenceInput, context: SinkSilenceContext): Promise<SinkSilenceOutput> {
  const { baseUrl, timeoutMs, ...silence } = input;
  return writeSilence(context.fetch, "addSilence", silence, { baseUrl, timeoutMs, signal: context.signal, headers: context.headers });
}

/** This function ends a silence of a person at the time of the sink, and gives its id. */
export async function sinkEndSilence(input: SinkEndSilenceInput, context: SinkSilenceContext): Promise<SinkEndSilenceOutput> {
  const { baseUrl, timeoutMs, id } = input;
  return writeSilence(context.fetch, "endSilence", { id }, { baseUrl, timeoutMs, signal: context.signal, headers: context.headers });
}
