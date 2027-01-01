/**
 * The removal of escape codes from the output of a program. Node has `stripVTControlCharacters`, but the pattern of an older Node
 * does not know each code, for example a window title with a space. So the general forms go first.
 */

import { stripVTControlCharacters } from "node:util";

/** The general form of a control sequence, for example a color, and of a system command, for example a title or a link. */
// oxlint-disable-next-line no-control-regex
const SEQUENCES = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;

/** This function removes the ANSI escape sequences from a text. */
export function stripAnsi(text: string): string {
  return stripVTControlCharacters(text.replace(SEQUENCES, ""));
}
