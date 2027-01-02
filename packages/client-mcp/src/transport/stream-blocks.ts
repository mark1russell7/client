/**
 * The text blocks of a stream result. An MCP tool result is one message, so it has the last items
 * of a long stream. A limit of the blocks and a limit of their bytes bound the message. The oldest
 * blocks go first, and one line at the start of the result tells how many.
 */

import type { McpTextBlock } from "../types.js";

/** The most text blocks of a stream result, when the host asks for no more items. */
export const MAX_STREAM_BLOCKS = 100;

/** The most bytes of the text of a stream result, when the host gives no limit: 4 MiB. */
export const MAX_STREAM_BYTES = 4_194_304;

/** The blocks of one stream result. */
export interface StreamBlocks {
  /** The number of items that came, also the items that are not shown. */
  readonly count: number;
  /** This function adds the text of the next item. The last item always stays, also above the limit of the bytes. */
  add(text: string): void;
  /** This function gives the blocks: the line for the items that are not shown, the items, and the lines of the end. */
  result(...end: readonly string[]): McpTextBlock[];
}

/** This function makes the blocks of a stream result with their limits. */
export function createStreamBlocks(maxBlocks: number, maxBytes: number): StreamBlocks {
  const shown: { readonly text: string; readonly bytes: number }[] = [];
  let bytes = 0;
  let count = 0;
  return {
    get count() {
      return count;
    },
    add(text) {
      const size = Buffer.byteLength(text);
      shown.push({ text, bytes: size });
      bytes += size;
      count++;
      while (shown.length > 1 && (shown.length > maxBlocks || bytes > maxBytes)) bytes -= shown.shift()!.bytes;
    },
    result(...end) {
      const hidden = count - shown.length;
      const lead = hidden > 0 ? [`(${count} items: the first ${hidden} are not shown)`] : [];
      return [...lead, ...shown.map((block) => block.text), ...end].map((text) => ({ type: "text", text }));
    },
  };
}
