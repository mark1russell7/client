/**
 * The parser of a stream of chunks, on the recorded fixtures of `test/fixtures`.
 *
 * The property cuts the bytes of a fixture at random places, also in the middle of a character,
 * and checks that the parser gives the same events as one read of the whole text.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { normalizeText, type ClaudeEvent } from "./events.js";
import { createClaudeStreamParser, parseClaudeStream } from "./stream.js";

const fixture = (name: string): Buffer => readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url));
const SUCCESS = fixture("run-success.ndjson");
const MAX_TURNS = fixture("run-max-turns.ndjson");

const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`claude-cli stream: ${name}`), numRuns: 200 });

/** This function cuts bytes at the given places. */
function cut(bytes: Uint8Array, places: readonly number[]): Uint8Array[] {
  const sorted = [...new Set(places)].sort((a, b) => a - b);
  const chunks: Uint8Array[] = [];
  let start = 0;
  for (const place of sorted) {
    chunks.push(bytes.subarray(start, place));
    start = place;
  }
  chunks.push(bytes.subarray(start));
  return chunks;
}

async function collect(chunks: Iterable<string | Uint8Array> | AsyncIterable<string | Uint8Array>): Promise<ClaudeEvent[]> {
  const events: ClaudeEvent[] = [];
  for await (const event of parseClaudeStream(chunks)) events.push(event);
  return events;
}

describe("parseClaudeStream", () => {
  it("gives the events of the success fixture in order", async () => {
    const events = await collect([SUCCESS]);
    expect(events.map((event) => event.type)).toEqual(["meta", "meta", "meta", "text", "tool-use", "tool-result", "tool-use", "meta", "tool-result", "text", "result"]);
    expect(events[7]).toEqual({
      type: "meta",
      subtype: "permission_denied",
      sessionId: "5362494e-a534-412f-b12d-b6a15d5f39b1",
      toolName: "Bash",
      toolUseId: "toolu_1",
      reason: "Bash(git push --force:*) is a deny rule",
      reasonType: "rule",
    });
    expect(events.at(-1)).toMatchObject({
      type: "result",
      subtype: "success",
      turns: 7,
      costUsd: 1.25,
      stopReason: "end_turn",
      refusals: [
        { toolName: "Bash", toolUseId: "toolu_1", input: { command: "git push --force" } },
        { toolName: "WebFetch", toolUseId: "toolu_2", input: { url: "https://example.com" } },
      ],
    });
  });

  it("reads an async stream, and a last line with no line end", async () => {
    const text = MAX_TURNS.toString("utf8").trimEnd();
    async function* chunks(): AsyncGenerator<string> {
      yield text.slice(0, 50);
      yield text.slice(50);
    }
    const events = await collect(chunks());
    expect(events.at(-1)).toMatchObject({ type: "result", subtype: "error_max_turns", isError: true, errors: ["Reached the maximum number of turns (1)"] });
  });

  it("gives the events of a line when its chunk comes, before the next chunk", () => {
    const parser = createClaudeStreamParser();
    const [first, rest] = [SUCCESS.subarray(0, SUCCESS.indexOf(0x0a) + 1), SUCCESS.subarray(SUCCESS.indexOf(0x0a) + 1)];
    expect(parser.push(first)).toHaveLength(1);
    expect(parser.push(rest)).toHaveLength(10);
    expect(parser.end()).toEqual([]);
  });

  it("reads lines that end in \\r\\n", async () => {
    const crlf = SUCCESS.toString("utf8").replaceAll("\n", "\r\n");
    expect(await collect([crlf])).toEqual(normalizeText(SUCCESS.toString("utf8")));
  });

  it("gives the same events for each cut of the bytes", async () => {
    for (const bytes of [SUCCESS, MAX_TURNS]) {
      const whole = normalizeText(bytes.toString("utf8"));
      await fc.assert(
        fc.asyncProperty(fc.array(fc.integer({ min: 0, max: bytes.length }), { maxLength: 40 }), async (places) => {
          expect(await collect(cut(bytes, places))).toEqual(whole);
        }),
        params(`cuts of ${bytes.length} bytes`)
      );
    }
  });
});
