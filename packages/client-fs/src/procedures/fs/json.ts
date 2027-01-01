/**
 * read.json procedure
 *
 * Read and parse JSON file
 */

import type { ProcedurePath } from "@procedures/client";
import type { FileHandle } from "node:fs/promises";
import type { MissingJsonOutput, ReadJsonInput, ReadJsonOutput } from "../../types.js";
import { endAtStop, type StopContext } from "../../stop.js";
import { openIfPresent, openRegularFile } from "./open-file.js";
import { readOpenFile } from "./read.js";

/** The path of the procedure, for its errors. */
export const READ_JSON: ProcedurePath = ["fs", "read", "json"];

/** The error code of a file whose text is not JSON. */
const INVALID_JSON = "ERR_FS_INVALID_JSON";

/**
 * This function parses the text of a JSON file. It removes one byte order mark at the start. The error of a
 * text that is not JSON names the file, and the position when the engine gives it. It does not show the text,
 * because a file can hold a secret, and the message of the engine has a part of it.
 */
function parsedJson(text: string, path: string): unknown {
  const start = text.startsWith("\uFEFF") ? 1 : 0;
  try {
    return JSON.parse(text.slice(start));
  } catch (error) {
    // The engine gives the position at the end. Another message can quote the text of the file, and that text is not a position.
    const found = / JSON at position (\d+)(?: \(line \d+ column \d+\))?$/.exec((error as Error).message)?.[1];
    const position = found === undefined ? undefined : Number(found) + start;
    const where = position === undefined ? "" : `, at position ${String(position)}`;
    const message = `fs.read.json: the file ${JSON.stringify(path)} is not correct JSON${where}`;
    throw Object.assign(new SyntaxError(message), { code: INVALID_JSON, path, ...(position !== undefined && { position }) });
  }
}

/** This function reads and parses an open JSON file, and closes the file. */
export async function readOpenJson(handle: FileHandle, input: ReadJsonInput, signal?: AbortSignal): Promise<ReadJsonOutput> {
  const { path, maxBytes } = input;
  const { content, stats } = await readOpenFile(handle, { path, encoding: "utf8", maxBytes }, signal, READ_JSON);
  return { path, data: parsedJson(content, path), stats };
}

/** This function gives the output of a read with `allowMissing` when the JSON file does not exist. */
export function missingJson(path: string): MissingJsonOutput {
  return { path, data: null, stats: null };
}

/**
 * Read and parse JSON file
 */
export function readJson(input: ReadJsonInput & { allowMissing?: false | undefined }, ctx?: StopContext): Promise<ReadJsonOutput>;
export function readJson(input: ReadJsonInput, ctx?: StopContext): Promise<ReadJsonOutput | MissingJsonOutput>;
export function readJson(input: ReadJsonInput, ctx?: StopContext): Promise<ReadJsonOutput | MissingJsonOutput> {
  return endAtStop(ctx?.signal, READ_JSON, async () => {
    const handle = await openIfPresent(() => openRegularFile(input.path, READ_JSON), input.allowMissing);
    return handle === undefined ? missingJson(input.path) : readOpenJson(handle, input, ctx?.signal);
  });
}
