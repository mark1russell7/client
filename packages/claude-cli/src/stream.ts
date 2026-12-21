/**
 * The parser of a stream of `claude -p --output-format stream-json --verbose`, chunk by chunk.
 *
 * A chunk can end in the middle of a line or of a character. The line splitter of
 * `@procedures/shell` keeps that part until the rest comes. Each complete line goes to
 * `normalizeLine`. The parser keeps no other state, and it does no I/O.
 */

import { createLineSplitter } from "@procedures/shell/command";
import { normalizeLine, type ClaudeEvent } from "./events.js";

/** The longest line of the parser by default: 64 MiB of characters. A tool result can be large. */
export const CLAUDE_MAX_LINE_LENGTH: number = 64 * 1024 * 1024;

/** The options of `createClaudeStreamParser`. */
export interface ClaudeStreamParserOptions {
  /** A longer line comes out in parts, and each part gives a `log` event (default: 64 MiB). */
  readonly maxLineLength?: number | undefined;
}

/** The parser of a stream of chunks. */
export interface ClaudeStreamParser {
  /** This method adds one chunk, and gives the events of each line that the chunk completes. */
  push(chunk: string | Uint8Array): ClaudeEvent[];
  /** This method gives the events of the last line, at the end of the stream. */
  end(): ClaudeEvent[];
}

/** This function makes a parser of a stream of chunks. */
export function createClaudeStreamParser(options: ClaudeStreamParserOptions = {}): ClaudeStreamParser {
  const lines = createLineSplitter({ maxLineLength: options.maxLineLength ?? CLAUDE_MAX_LINE_LENGTH });
  return {
    push: (chunk) => lines.push(chunk).flatMap((line) => normalizeLine(line)),
    end: () => lines.flush().flatMap((line) => normalizeLine(line)),
  };
}

/**
 * This function reads a stream of chunks, for example the stdout of the CLI, and gives each event
 * when its line is complete. The events of a chunk come before the next chunk is read.
 */
export async function* parseClaudeStream(
  chunks: AsyncIterable<string | Uint8Array> | Iterable<string | Uint8Array>,
  options: ClaudeStreamParserOptions = {}
): AsyncGenerator<ClaudeEvent, void, undefined> {
  const parser = createClaudeStreamParser(options);
  for await (const chunk of chunks) yield* parser.push(chunk);
  yield* parser.end();
}
