/**
 * The value `@<file>` of a command line: the text of a file.
 *
 * The flags, the arguments and `--data` use this one reader, so the rules are the same for each.
 */

import { errorMessage } from "@mark1russell7/text";

/** The text of a value, or the message of the file that cannot be read. */
export type AtFileText = { ok: true; text: string } | { ok: false; error: string };

/** This function tells whether a value names a file: `@<file>`, and not `@` alone or `@@<text>`. */
export function namesFile(text: string): boolean {
  return text.length > 1 && text.startsWith("@") && !text.startsWith("@@");
}

/**
 * This function gives the text of a value. `@<file>` is the text of the file, without the byte
 * order mark that some editors put at its start. `@@<text>` is the text `@<text>`. Each other
 * value is its own text.
 */
export function readAtFile(text: string, label: string, readFile: (path: string) => string): AtFileText {
  if (text.startsWith("@@")) return { ok: true, text: text.slice(1) };
  if (!namesFile(text)) return { ok: true, text };
  const path = text.slice(1);
  try {
    return { ok: true, text: readFile(path).replace(/^\uFEFF/, "") };
  } catch (error) {
    return { ok: false, error: `${label}: cannot read ${path}: ${errorMessage(error)}` };
  }
}
