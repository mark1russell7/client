/**
 * read.json procedure
 *
 * Read and parse JSON file
 */

import type { ProcedurePath } from "@procedures/client";
import type { FileHandle } from "node:fs/promises";
import type { ReadJsonInput, ReadJsonOutput } from "../../types.js";
import { endAtStop, type StopContext } from "../../stop.js";
import { openRegularFile } from "./open-file.js";
import { readOpenFile } from "./read.js";

/** The path of the procedure, for its errors. */
export const READ_JSON: ProcedurePath = ["fs", "read", "json"];

/** This function reads and parses an open JSON file, and closes the file. */
export async function readOpenJson(handle: FileHandle, input: ReadJsonInput, signal?: AbortSignal): Promise<ReadJsonOutput> {
  const { path, maxBytes } = input;
  const { content, stats } = await readOpenFile(handle, { path, encoding: "utf8", maxBytes }, signal, READ_JSON);
  return { path, data: JSON.parse(content), stats };
}

/**
 * Read and parse JSON file
 */
export function readJson(input: ReadJsonInput, ctx?: StopContext): Promise<ReadJsonOutput> {
  return endAtStop(ctx?.signal, READ_JSON, async () => readOpenJson(await openRegularFile(input.path, READ_JSON), input, ctx?.signal));
}
