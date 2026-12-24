/**
 * The rules that the middlewares share, with no client: which error is a failure of the network, which one proves that no
 * request left, the fields of an error item, and a wait that ends with its signal.
 */

import { getEventListeners } from "node:events";
import { describe, expect, it, vi } from "vitest";
import type { Clock } from "../../clock.js";
import {
  ABORTED_FIRST,
  capacityFieldsOf,
  deliveryOf,
  errorItem,
  isAvailabilityFailure,
  isNetworkError,
  isNotSentError,
  monotonicNow,
  nextOrAbort,
  retryAfterOf,
  sleep,
  thrownItem,
} from "./items.js";
import type { ResponseItem } from "../types.js";

/** This function makes an error with more fields. */
const errorWith = (message: string, fields: object = {}): Error => Object.assign(new Error(message), fields);

/** This function makes an error whose cause is the error itself. */
function ownCause(message: string): Error {
  const error = errorWith(message);
  return Object.assign(error, { cause: error });
}

/** An item of a host that gives no metadata. */
const noMetadata = { ...errorItem("1", "TIMEOUT", "late", true), metadata: undefined } as unknown as ResponseItem<unknown>;
const itemWith = (metadata: Record<string, unknown>): ResponseItem<unknown> => ({ ...errorItem("1", "TIMEOUT", "late", true), metadata });

describe("the fields of an error item", () => {
  it("gives the wait of the server only for a finite number that is not negative", () => {
    expect([0, 250].map((value) => retryAfterOf(itemWith({ "retry-after": value })))).toEqual([0, 250]);
    expect([-1, Infinity, NaN, "250", null, undefined].map((value) => retryAfterOf(itemWith({ "retry-after": value })))).toEqual(Array(6).fill(undefined));
    expect(retryAfterOf(noMetadata)).toBeUndefined();
  });

  it("gives the delivery only for its two words", () => {
    expect(["not-sent", "indeterminate", "sent", 1].map((delivery) => deliveryOf(itemWith({ delivery })))).toEqual(["not-sent", "indeterminate", undefined, undefined]);
    expect(deliveryOf(noMetadata)).toBeUndefined();
  });

  it("gives the units and the capacity only when both are finite numbers", () => {
    expect(capacityFieldsOf({ units: 3, capacity: 2, more: true })).toEqual({ units: 3, capacity: 2 });
    const wrong = [null, undefined, "text", {}, { units: 3 }, { capacity: 2 }, { units: "3", capacity: 2 }, { units: 3, capacity: "2" }, { units: Infinity, capacity: 2 }, { units: 3, capacity: NaN }];
    for (const fields of wrong) expect(capacityFieldsOf(fields)).toEqual({});
  });
});

describe("the kind of a thrown error", () => {
  it("is a network failure by its code, its cause or its message", () => {
    const network = [
      errorWith("x", { code: "ECONNRESET" }),
      errorWith("x", { cause: errorWith("y", { code: "EPIPE" }) }),
      new TypeError("fetch failed"),
      new TypeError("NetworkError when attempting to fetch resource."),
      errorWith("WebSocket connection closed"),
    ];
    for (const error of network) expect(isNetworkError(error)).toBe(true);
    const other = [undefined, null, "ECONNRESET", { code: "ECONNRESET" }, errorWith("x", { code: 7 }), new TypeError("x is not a function"), errorWith("fetch failed"), errorWith("x", { cause: errorWith("y") }), ownCause("x")];
    for (const error of other) expect(isNetworkError(error)).toBe(false);
  });

  it("proves that no request left only when the connection did not open", () => {
    const notSent = [
      errorWith("x", { code: "ECONNREFUSED" }),
      errorWith("x", { cause: errorWith("y", { code: "ENOTFOUND" }) }),
      errorWith("WebSocket disconnected"),
      errorWith("Connection timeout"),
    ];
    for (const error of notSent) expect(isNotSentError(error)).toBe(true);
    const other = [
      undefined,
      { code: "ECONNREFUSED" },
      errorWith("x", { code: "ECONNRESET" }),
      errorWith("x", { cause: errorWith("y") }),
      errorWith("x", { cause: "ECONNREFUSED" }),
      ownCause("x"),
      // The words are the full message, so a longer message proves nothing
      errorWith("The call failed: WebSocket disconnected"),
      errorWith("Connection timeout of the database"),
    ];
    for (const error of other) expect(isNotSentError(error)).toBe(false);
  });

  it("says that the service is not available for a code of the list and for a network failure", () => {
    expect([{ code: "UNAVAILABLE" }, errorWith("x", { code: "ECONNRESET" })].map(isAvailabilityFailure)).toEqual([true, true]);
    expect([undefined, {}, { code: 503 }, { code: "VALIDATION_ERROR" }, errorWith("x")].map(isAvailabilityFailure)).toEqual(Array(5).fill(false));
  });

  it("gives an item for each thrown value, also for undefined", () => {
    expect(thrownItem("7", undefined)).toMatchObject({ id: "7", status: { type: "error", code: "THROWN", retryable: false }, metadata: { delivery: "indeterminate" } });
    expect(thrownItem("7", errorWith("no", { code: "ECONNREFUSED" }))).toMatchObject({ status: { code: "ECONNREFUSED", message: "no", retryable: true }, metadata: { delivery: "not-sent" } });
  });
});

describe("a wait with a signal", () => {
  /** A clock whose one timer the test ends. */
  function handClock(): { clock: Clock; end: () => void; cancel: ReturnType<typeof vi.fn>; waits: number[] } {
    let work = (): void => undefined;
    const cancel = vi.fn();
    const waits: number[] = [];
    const after = (ms: number, call: () => void): (() => void) => {
      waits.push(ms);
      work = call;
      return cancel;
    };
    return { clock: { after } as unknown as Clock, end: () => work(), cancel, waits };
  }
  const listeners = (signal: AbortSignal): number => getEventListeners(signal, "abort").length;

  it("arms no timer when the signal is aborted already", async () => {
    const { clock, waits } = handClock();
    expect(await sleep(10, AbortSignal.abort(), clock)).toBe(false);
    expect(waits).toEqual([]);
  });

  it("stops its timer at an abort, and keeps no listener after each end", async () => {
    const stopped = new AbortController();
    const first = handClock();
    const cut = sleep(-5, stopped.signal, first.clock);
    expect([first.waits, listeners(stopped.signal)]).toEqual([[0], 1]);
    stopped.abort();
    expect(await cut).toBe(false);
    expect([first.cancel.mock.calls.length, listeners(stopped.signal)]).toEqual([1, 0]);

    const open = new AbortController();
    const second = handClock();
    const full = sleep(10, open.signal, second.clock);
    second.end();
    expect(await full).toBe(true);
    expect([second.cancel.mock.calls.length, listeners(open.signal)]).toEqual([0, 0]);
  });

  it("gives the next item, its error or the abort, and keeps no listener", async () => {
    const iterator = (next: () => Promise<IteratorResult<number>>): AsyncIterator<number> => ({ next });
    const { signal } = new AbortController();
    expect(await nextOrAbort(iterator(async () => ({ done: false, value: 1 })), signal)).toEqual({ done: false, value: 1 });
    expect(listeners(signal)).toBe(0);
    await expect(nextOrAbort(iterator(async () => Promise.reject(new Error("broken"))), signal)).rejects.toThrow("broken");
    expect(listeners(signal)).toBe(0);

    const caller = new AbortController();
    const waiting = nextOrAbort(iterator(() => new Promise(() => undefined)), caller.signal);
    caller.abort();
    expect(await waiting).toBe(ABORTED_FIRST);
    expect(listeners(caller.signal)).toBe(0);
  });
});

describe("the monotonic time", () => {
  it("comes from the performance clock, and from the wall clock on a host with none", () => {
    const near = (value: number, clock: number): void => expect(Math.abs(value - clock)).toBeLessThan(1000);
    near(monotonicNow(), performance.now());
    vi.stubGlobal("performance", undefined);
    try {
      near(monotonicNow(), Date.now());
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
