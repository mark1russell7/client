/**
 * The shared parts of the tests: a pace on a test clock, and a false fetch that records its requests.
 * No test sends a request to the network.
 */

import type { Pace } from "polite-crawler/api";
import { HostScheduler } from "polite-crawler/politeness";
import type { GeoFetch } from "../src/polite.js";

/** A pace on a test clock: each rest moves the clock, and no test waits. */
export function testPace(start = 1_000_000): Pace {
  let time = start;
  const clock = { now: () => time, sleep: async (ms: number) => void (time += ms) };
  return { scheduler: new HostScheduler(clock, 4), now: clock.now };
}

/** One answer of a false fetch. A body that is not text goes out as JSON. */
export interface FalseAnswer {
  readonly status?: number;
  readonly body: unknown;
  readonly headers?: Record<string, string>;
}

/** One request that a false fetch got. `at` is the time of the pace, when the fetch has one. */
export interface SeenRequest {
  readonly url: string;
  readonly method: string | undefined;
  readonly headers: Record<string, string>;
  readonly body: string | undefined;
  readonly timeoutMs: number | undefined;
  readonly at: number;
}

/** A fetch that gives the answers in turn (the last one again after the end). It has its headers as a record, as `createHostFetch()` does. */
export function scriptedFetch(answers: readonly FalseAnswer[], pace?: Pace): { readonly fetch: GeoFetch; readonly requests: SeenRequest[]; readonly urls: string[] } {
  const requests: SeenRequest[] = [];
  const urls: string[] = [];
  const fetch: GeoFetch = async (url, init) => {
    const { status = 200, body, headers = { "content-type": "application/json" } } = answers[Math.min(urls.length, answers.length - 1)]!;
    urls.push(url);
    requests.push({ url, method: init.method, headers: init.headers, body: init.body, timeoutMs: init.timeoutMs, at: pace?.now() ?? 0 });
    const text = typeof body === "string" ? body : JSON.stringify(body);
    return { ok: status === 200, status, headers, text: async () => text, json: async () => JSON.parse(text) as unknown };
  };
  return { fetch, requests, urls };
}

/** A fetch that gives each request the same answer. */
export const recordingFetch = (body: unknown, status = 200): ReturnType<typeof scriptedFetch> => scriptedFetch([{ body, status }]);

/** A fetch that gives no answer: each request ends only when its signal aborts. */
export const waitingFetch = (): ((url: string, init: { readonly signal: AbortSignal }) => Promise<never>) => async (_url, init) =>
  new Promise((_resolve, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason as Error), { once: true }));
