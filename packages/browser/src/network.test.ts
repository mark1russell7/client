import { fakeClock } from "@mark1russell7/algebra/clock";
import { describe, expect, it } from "vitest";
import { QUIET_MS, watchNetwork, type QuietPage, type QuietRequest, type StreamRule } from "./network.js";

/** This function gives a page with no browser. `start` starts a request and gives the function that ends it. */
function fakePage(): { page: QuietPage; listeners: () => number; start: (path: string, event?: "requestfinished" | "requestfailed") => () => void } {
  const listeners: { event: string; listener: (request: QuietRequest) => void }[] = [];
  const send = (event: string, request: QuietRequest): void => {
    for (const one of listeners) if (one.event === event) one.listener(request);
  };
  return {
    page: {
      on: (event, listener) => void listeners.push({ event, listener }),
      off: (event, listener) => void listeners.splice(listeners.findIndex((one) => one.event === event && one.listener === listener), 1),
    },
    listeners: () => listeners.length,
    start: (path, event = "requestfinished") => {
      const request = { url: () => `http://site.test${path}` };
      send("request", request);
      return () => send(event, request);
    },
  };
}

/** This function gives the end of a wait: undefined while it waits. */
function endOf(wait: Promise<boolean>): { value: boolean | undefined } {
  const end: { value: boolean | undefined } = { value: undefined };
  void wait.then((value) => (end.value = value));
  return end;
}

const isStream: StreamRule = ({ pathname }) => pathname === "/api/changes";

describe("watchNetwork", () => {
  it("ends after the quiet time while a stream is open, where each other request holds the wait", async () => {
    const clock = fakeClock();
    const { page, start } = fakePage();
    const network = watchNetwork(page, { isStream, clock });
    const stream = start("/api/changes?from=4");
    const load = start("/");
    const end = endOf(network.quiet(20_000));
    await clock.advance(5_000);
    expect(end.value).toBeUndefined();
    expect(network.open()).toEqual(["http://site.test/"]);
    load();
    await clock.advance(QUIET_MS - 1);
    // The end of a stream does not start the quiet time again.
    stream();
    expect(end.value).toBeUndefined();
    await clock.advance(1);
    expect(end.value).toBe(true);
  });

  it("starts the quiet time again at each new request, and a failed request ends too", async () => {
    const clock = fakeClock();
    const { page, start } = fakePage();
    const end = endOf(watchNetwork(page, { clock, quietMs: 100 }).quiet(20_000));
    await clock.advance(99);
    const second = start("/a.js", "requestfailed");
    await clock.advance(1_000);
    expect(end.value).toBeUndefined();
    second();
    await clock.advance(100);
    expect(end.value).toBe(true);
  });

  it("gives false at the limit for a request with no end, and counts a stream with no rule", async () => {
    const clock = fakeClock();
    const { page, start } = fakePage();
    const network = watchNetwork(page, { clock });
    start("/api/changes");
    const end = endOf(network.quiet(2_000));
    await clock.advance(2_000);
    expect(end.value).toBe(false);
    // The watch goes on: a second wait has its own limit.
    expect(network.open()).toEqual(["http://site.test/api/changes"]);
  });

  it("removes its listeners at the close, and a wait that is open then ends", async () => {
    const clock = fakeClock();
    const { page, start, listeners } = fakePage();
    const network = watchNetwork(page, { clock });
    expect(listeners()).toBe(3);
    start("/hangs");
    const end = endOf(network.quiet(20_000));
    network.close();
    network.close();
    expect(listeners()).toBe(0);
    expect(network.open()).toEqual([]);
    await clock.advance(QUIET_MS);
    expect(end.value).toBe(true);
  });

  it("counts no request after the close of a page with no off", () => {
    const { page, start } = fakePage();
    const network = watchNetwork({ on: page.on.bind(page) }, {});
    network.close();
    start("/late");
    expect(network.open()).toEqual([]);
  });

  it("gives an error of the stream rule to the wait, and not to the event of the page", async () => {
    const clock = fakeClock();
    const { page, start } = fakePage();
    const network = watchNetwork(page, {
      clock,
      isStream: () => {
        throw new Error("the rule is broken");
      },
    });
    const open = expect(network.quiet(20_000)).rejects.toThrow("the rule is broken");
    expect(() => start("/")).not.toThrow();
    await open;
    await expect(network.quiet(20_000)).rejects.toThrow("the rule is broken");
  });

  it("uses the real clock by default", async () => {
    expect(await watchNetwork(fakePage().page, { quietMs: 1 }).quiet(5_000)).toBe(true);
  });
});
