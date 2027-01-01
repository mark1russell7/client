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

/** This function reads and parses an open JSON file, and closes the file. */
export async function readOpenJson(handle: FileHandle, input: ReadJsonInput, signal?: AbortSignal): Promise<ReadJsonOutput> {
  const { path, maxBytes } = input;
  const { content, stats } = await readOpenFile(handle, { path, encoding: "utf8", maxBytes }, signal, READ_JSON);
  return { path, data: JSON.parse(content), stats };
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
