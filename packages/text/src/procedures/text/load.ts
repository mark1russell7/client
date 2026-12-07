/**
 * The procedure `text.load`: the text files of a folder, as sources for `text.search`.
 *
 * The walk comes from `@mark1russell7/files`. The procedure reads only the files under the folder.
 */

import { readFile, stat } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import { findFilesAsync } from "@mark1russell7/files";
import { TextLoadInputSchema, type TextLoadInput, type TextLoadOutput, type TextSource } from "../../types.js";

/**
 * This function reads the text files of a folder that match an include pattern and no ignore pattern.
 *
 * - The id and the source of each file are its path from the folder, with `/`.
 * - The sources are in the sorted order of the paths.
 * - A file that is not valid UTF-8 text gets the replacement character for each bad byte.
 * - The function stops with an error before it reads more than `maxFiles` files or `maxBytes` bytes.
 *
 * @param input - The folder, the patterns and the limits.
 * @returns The sources and the count of their bytes.
 * @throws Error when the files are more than a limit.
 */
export async function textLoad(input: TextLoadInput): Promise<TextLoadOutput> {
  const { folder, include, ignore, maxFiles, maxBytes } = TextLoadInputSchema.parse(input);
  const root = resolve(folder);
  const paths = await findFilesAsync({ root, include, ignore });
  if (paths.length > maxFiles) throw new Error(`text.load: ${String(paths.length)} files match, more than maxFiles (${String(maxFiles)}). Give narrower patterns or a larger maxFiles.`);
  let bytes = 0;
  for (const path of paths) bytes += (await stat(path)).size;
  if (bytes > maxBytes) throw new Error(`text.load: the files have ${String(bytes)} bytes, more than maxBytes (${String(maxBytes)}). Give narrower patterns or a larger maxBytes.`);
  const sources: TextSource[] = [];
  for (const path of paths) {
    const id = relative(root, path).split(sep).join("/");
    sources.push({ id, source: id, text: await readFile(path, "utf8") });
  }
  return { sources, bytes };
}
