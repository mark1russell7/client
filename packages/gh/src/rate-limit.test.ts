/** The core for the rate limits: the resource of a path, and the laws of its state under answers in each order. */
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LONGEST_RATE_WAIT_MS, rateLimits, rateResourceOf } from "./rate-limit.js";
import type { RestReply } from "./rest.js";

const SEED = seedOf("gh: rate limits");
const budget = (resource: string, remaining: number, reset: number): RestReply => ({
  status: 200,
  body: null,
  headers: { "x-ratelimit-resource": resource, "x-ratelimit-limit": "5000", "x-ratelimit-remaining": String(remaining), "x-ratelimit-reset": String(reset) },
});

describe("rateResourceOf", () => {
  it("reads the resource from the path, with and without the first slash and a query", () => {
    expect(["/graphql", "graphql", "/search/issues?q=/graphql", "search/code", "/rate_limit", "/repos/search/graphql", "/"].map(rateResourceOf)).toEqual(["graphql", "graphql", "search", "code_search", "rate_limit", "core", "core"]);
  });
});

describe("the state of the rate limits", () => {
  const resource = fc.constantFrom("core", "search", "graphql");

  it("keeps the smallest budget of the newest window, in each order of the answers", () => {
    const answer = fc.record({ remaining: fc.nat({ max: 5000 }), reset: fc.constantFrom(1000, 2000, 3000) });
    fc.assert(
      fc.property(fc.array(answer, { minLength: 1, maxLength: 12 }), (answers) => {
        const limits = rateLimits();
        for (const one of answers) limits.note({ resource: "core", reply: budget("core", one.remaining, one.reset), started: limits.mark(), at: 0 });
        const reset = Math.max(...answers.map((one) => one.reset));
        const remaining = Math.min(...answers.filter((one) => one.reset === reset).map((one) => one.remaining));
        expect(limits.budget("core")).toMatchObject({ reset, remaining });
      }),
      { seed: SEED, numRuns: 200 },
    );
  });

  it("holds another resource only after a secondary refusal, and never longer than the longest wait", () => {
    const refusal = fc.record({ resource, status: fc.constantFrom(403, 429), remaining: fc.constantFrom("0", "7", undefined), retryAfter: fc.constantFrom("5", "999999", undefined) });
    fc.assert(
      fc.property(fc.array(refusal, { maxLength: 8 }), (refusals) => {
        const limits = rateLimits();
        let secondary = false;
        for (const one of refusals) {
          const headers = { "x-ratelimit-resource": one.resource, ...(one.remaining === undefined ? {} : { "x-ratelimit-remaining": one.remaining }), ...(one.retryAfter === undefined ? {} : { "retry-after": one.retryAfter }) };
          const note = limits.note({ resource: one.resource, reply: { status: one.status, headers, body: { message: "rate limit" } }, started: limits.mark(), at: 0 });
          expect(note).toMatchObject({ refused: true, first: true });
          secondary ||= one.remaining !== "0" || one.retryAfter !== undefined;
        }
        expect(limits.waitMs("other", 0) > 0).toBe(secondary);
        expect(limits.waitMs(undefined, 0) > 0).toBe(refusals.length > 0);
        expect(limits.waitMs(undefined, 0)).toBeLessThanOrEqual(LONGEST_RATE_WAIT_MS);
        for (const one of refusals) expect(limits.waitMs(one.resource, 0)).toBeGreaterThan(0);
      }),
      { seed: SEED, numRuns: 200 },
    );
  });

  it("does not take a late answer for the end of a refusal, and ends the strikes after a later one", () => {
    const limits = rateLimits();
    const refused: RestReply = { status: 429, headers: {}, body: null };
    const ok: RestReply = { status: 200, headers: {}, body: null };
    const waits: number[] = [];
    const refuse = (): number => waits.push(limits.note({ resource: "core", reply: refused, started: limits.mark(), at: 0 }).waitMs);
    const early = limits.mark();
    refuse();
    limits.note({ resource: "core", reply: ok, started: early, at: 0 });
    refuse();
    limits.note({ resource: "core", reply: ok, started: limits.mark(), at: 0 });
    refuse();
    expect(waits).toEqual([60_000, 120_000, 60_000]);
  });
});
