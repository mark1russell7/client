/**
 * gh.call.parse procedure
 *
 * The parts of a `gh api` command. The procedure reads the words only: it runs no command and sends no request.
 */

import { ghApiArgs, ghApiMethod } from "../../../api-words.js";
import type { GhCallParseInput, GhCallParseOutput } from "../../../types.js";

/** This function gives the endpoint, the method, the fields and the input file of the words of a `gh api` command. */
export async function ghCallParse(input: GhCallParseInput): Promise<GhCallParseOutput> {
  if (input.words[0] !== "api") throw new Error("gh.call.parse: the first word must be api");
  const call = ghApiArgs(input.words);
  return {
    ...(call.endpoint === undefined ? {} : { endpoint: call.endpoint }),
    method: ghApiMethod(call),
    fields: call.fields.map((field) => ({ ...field })),
    ...(call.input === undefined ? {} : { input: call.input }),
  };
}
