/**
 * The property tests of the request builder for the sink routes of 12-21. The seeds come from `rigor-generators`.
 *
 * - The sink reads the lists `name` and `tags` of `GET /api/chart-events` with one rule: each value of the key, split at
 *   each comma, with no empty text. Each list that the builder sends gives the same list back under that rule.
 * - A name or a tag with a comma gets a `SinkInputError`, so the builder never sends a list that the sink splits.
 * - A window of the service graph gets a `SinkInputError` only when it is longer than 24 hours, as in the sink.
 */

import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { sinkRequest, SinkInputError } from "./api.js";
import { MAX_CHART_EVENT_NAMES, MAX_CHART_EVENT_TAGS, MAX_SERVICE_GRAPH_MS } from "./types.js";

/** The list rule of the sink (`listOf` of `@mark1russell7/otel-sink`): each value of the key, split at each comma, with no empty text */
const sinkList = (query: URLSearchParams, key: string): string[] =>
  query
    .getAll(key)
    .flatMap((list) => list.split(","))
    .filter((text) => text !== "");

/** A text with no comma and no star, with at least one character that is not a space */
const word = fc.string({ minLength: 1, maxLength: 12 }).filter((text) => !text.includes(",") && !text.includes("*") && text.trim() !== "");

/** A pattern of event names: one name, or a prefix with a last star, or the star alone */
const pattern = fc.oneof(word, word.map((text) => `${text}*`), fc.constant("*"));

describe("the lists of a read of the events of the charts", () => {
  it("gives the sink the same names and tags under its list rule", () => {
    fc.assert(
      fc.property(
        fc.array(pattern, { minLength: 1, maxLength: MAX_CHART_EVENT_NAMES }),
        fc.array(word, { minLength: 1, maxLength: MAX_CHART_EVENT_TAGS }),
        (names, tags) => {
          const query = new URL(sinkRequest({ route: "chartEvents", names, tags }).url).searchParams;
          expect(sinkList(query, "name")).toEqual(names);
          expect(sinkList(query, "tags")).toEqual(tags);
        },
      ),
      { seed: seedOf("sink chart-events: list round trip"), numRuns: 300 },
    );
  });

  it("refuses each name and each tag with a comma, before any request", () => {
    const withComma = fc.tuple(fc.string({ maxLength: 6 }), fc.string({ maxLength: 6 })).map(([a, b]) => `${a},${b}`);
    fc.assert(
      fc.property(withComma, fc.boolean(), (text, asTag) => {
        const query = asTag ? { route: "chartEvents" as const, tags: [text] } : { route: "chartEvents" as const, names: [text] };
        expect(() => sinkRequest(query)).toThrow(SinkInputError);
      }),
      { seed: seedOf("sink chart-events: comma refusal"), numRuns: 200 },
    );
  });
});

describe("the window of the service graph", () => {
  it("refuses a window only when it is longer than 24 hours", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 41 }), fc.integer({ min: 1, max: 2 * MAX_SERVICE_GRAPH_MS }), (since, length) => {
        const build = () => sinkRequest({ route: "serviceGraph", window: { since, until: since + length } });
        if (length > MAX_SERVICE_GRAPH_MS) expect(build).toThrow(SinkInputError);
        else expect(build).not.toThrow();
      }),
      { seed: seedOf("sink service-graph: window length"), numRuns: 300 },
    );
  });
});
