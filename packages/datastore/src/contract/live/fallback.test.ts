/**
 * The selection of the transport: the order of the strategies, the first message that proves one, and the turn that the
 * first strategy gets again. The clock is a test clock, so no test waits.
 */

import { Client, createRegistry, LocalTransport, type Clock } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { fallbackStrategy } from "./fallback.js";
import type { LiveMessage } from "./format.js";
import { liveQueryProcedures } from "./procedures.js";
import { pollStrategy, readLiveQuery, streamStrategy, type LiveStrategy } from "./reader.js";
import { memoryLiveSource } from "./source.js";

const MESSAGE: LiveMessage = { type: "caught-up", position: 1 };

/** This function gives a clock that moves only by `pass`. */
function handClock(): Clock & { pass: (ms: number) => Promise<void>; waits: () => number } {
  let now = 0;
  const timers = new Map<object, { at: number; run: () => void }>();
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  return {
    now: () => now,
    after: (ms, run) => {
      const key = {};
      timers.set(key, { at: now + ms, run });
      return () => void timers.delete(key);
    },
    waits: () => timers.size,
    pass: async (ms) => {
      await settle();
      now += ms;
      for (const [key, { at, run }] of timers) {
        if (at > now) continue;
        timers.delete(key);
        run();
      }
      await settle();
    },
  };
}

type Session = (since: number | undefined) => AsyncIterable<LiveMessage>;

const fails: Session = async function* () {
  throw new TypeError("refused");
};
const ends: Session = async function* () {};
const silent: Session = async function* () {
  await new Promise(() => undefined);
};
const works: Session = async function* () {
  yield MESSAGE;
  await new Promise(() => undefined);
};
const cut: Session = async function* () {
  yield MESSAGE;
  throw new TypeError("cut");
};

/** This function gives strategies with a plan for each session, and the list of the sessions that opened. */
function strategiesOf(plans: Readonly<Record<string, readonly Session[]>>) {
  const opened: string[] = [];
  const strategies = Object.entries(plans).map(([name, sessions]): LiveStrategy => {
    let count = 0;
    return {
      name,
      open: (since) => {
        opened.push(since === undefined ? name : `${name}@${String(since)}`);
        return sessions[Math.min(count++, sessions.length - 1)]!(since);
      },
    };
  });
  return { opened, strategies };
}

/** This function reads one session to its end, and gives the count of its messages, its end and its abort. */
function sessionOf(strategy: LiveStrategy, since?: number) {
  const signal = new AbortController();
  const state = { messages: 0, end: "open" };
  const done = (async () => {
    try {
      for await (const _ of strategy.open(since, signal.signal)) state.messages++;
      state.end = "end";
    } catch (error) {
      state.end = (error as Error).name;
    }
  })();
  return { state, done, abort: () => signal.abort() };
}

describe("fallbackStrategy", () => {
  it("refuses an empty list", () => {
    expect(() => fallbackStrategy([])).toThrow(RangeError);
  });

  it("stays with the first strategy when it works, and names it", async () => {
    const clock = handClock();
    const { opened, strategies } = strategiesOf({ websocket: [works], poll: [works] });
    const strategy = fallbackStrategy(strategies, { clock });
    expect(strategy.name).toBe("websocket");
    const session = sessionOf(strategy);
    await clock.pass(1_000_000);
    expect([opened, session.state, strategy.name]).toEqual([["websocket"], { messages: 1, end: "open" }, "websocket"]);
    session.abort();
    await session.done;
    expect([session.state.end, clock.waits()]).toEqual(["end", 0]);
  });

  it.each([
    ["throws", fails],
    ["ends with no message", ends],
  ])("goes to the next strategy from the same position when one %s", async (_, plan) => {
    const clock = handClock();
    const { opened, strategies } = strategiesOf({ websocket: [plan], stream: [plan], poll: [works] });
    const strategy = fallbackStrategy(strategies, { clock });
    const session = sessionOf(strategy, 7);
    await clock.pass(0);
    expect([opened, session.state, strategy.name]).toEqual([["websocket@7", "stream@7", "poll@7"], { messages: 1, end: "open" }, "poll"]);
    session.abort();
    await session.done;
  });

  it("goes to the next strategy after firstMs of silence, not before", async () => {
    const clock = handClock();
    const { opened, strategies } = strategiesOf({ websocket: [silent], poll: [works] });
    const session = sessionOf(fallbackStrategy(strategies, { clock, firstMs: 100 }));
    await clock.pass(99);
    expect(opened).toEqual(["websocket"]);
    await clock.pass(1);
    expect([opened, session.state.messages]).toEqual([["websocket", "poll"], 1]);
    session.abort();
    await session.done;
    expect(clock.waits()).toBe(0);
  });

  it("ends at once for a reader that closed before the session, and tries no other strategy", async () => {
    const clock = handClock();
    const { opened, strategies } = strategiesOf({ websocket: [silent], poll: [works] });
    const messages: LiveMessage[] = [];
    for await (const message of fallbackStrategy(strategies, { clock }).open(undefined, AbortSignal.abort())) messages.push(message);
    expect([opened, messages, clock.waits()]).toEqual([["websocket"], [], 0]);
  });

  it("gives an error after the first message to the reader, and keeps the strategy for the next session", async () => {
    const clock = handClock();
    const { opened, strategies } = strategiesOf({ websocket: [fails], stream: [cut, silent], poll: [works] });
    const strategy = fallbackStrategy(strategies, { clock, firstMs: 100 });
    const one = sessionOf(strategy);
    await one.done;
    expect(one.state).toEqual({ messages: 1, end: "TypeError" });
    // The stream gave a message before, so a silent session of it has no limit of firstMs.
    const two = sessionOf(strategy, 1);
    await clock.pass(1_000);
    expect(opened).toEqual(["websocket", "stream", "stream@1"]);
    // The reader ends a silent session after its idle time. The next session tries the next strategy.
    two.abort();
    await two.done;
    const three = sessionOf(strategy, 1);
    await clock.pass(0);
    expect([opened.at(-1), three.state.messages]).toEqual(["poll@1", 1]);
    three.abort();
    await three.done;
  });

  it("gives the last error when no strategy works, and starts at the first one again", async () => {
    const clock = handClock();
    const { opened, strategies } = strategiesOf({ websocket: [fails, works], poll: [ends] });
    const strategy = fallbackStrategy(strategies, { clock });
    const one = sessionOf(strategy);
    await one.done;
    expect(one.state).toEqual({ messages: 0, end: "LiveNoMessageError" });
    const two = sessionOf(strategy);
    await clock.pass(0);
    expect([opened, two.state.messages]).toEqual([["websocket", "poll", "websocket"], 1]);
    two.abort();
    await two.done;
  });

  it("ends a session of a later strategy after againMs, and gives the first one its turn", async () => {
    const clock = handClock();
    const { opened, strategies } = strategiesOf({ websocket: [fails, works], poll: [works] });
    const strategy = fallbackStrategy(strategies, { clock, againMs: 1_000 });
    const one = sessionOf(strategy);
    await clock.pass(999);
    expect(one.state).toEqual({ messages: 1, end: "open" });
    await clock.pass(1);
    expect(one.state).toEqual({ messages: 1, end: "end" });
    const two = sessionOf(strategy);
    await clock.pass(5_000);
    expect([opened, two.state]).toEqual([["websocket", "poll", "websocket"], { messages: 1, end: "open" }]);
    two.abort();
    await two.done;
  });

  it("counts againMs over all sessions, so a stream that a proxy cuts often does not hold its place", async () => {
    const clock = handClock();
    const { opened, strategies } = strategiesOf({ websocket: [fails, works], stream: [cut] });
    const strategy = fallbackStrategy(strategies, { clock, againMs: 1_000 });
    for (let session = 0; session < 3; session++) {
      await sessionOf(strategy).done;
      await clock.pass(400);
    }
    const last = sessionOf(strategy);
    await clock.pass(0);
    expect(opened).toEqual(["websocket", "stream", "stream", "stream", "websocket"]);
    last.abort();
    await last.done;
  });

  it("gives a reader the rows over the transport that works", async () => {
    const source = memoryLiveSource();
    source.write({ type: "set", id: "a1", values: { status: "open" } });
    const registry = createRegistry();
    for (const procedure of liveQueryProcedures({ path: ["test", "live"], sourceOf: () => source, beatMs: 50 })) registry.register(procedure);
    const works = new Client(new LocalTransport({ registry }));
    const none = new Client(new LocalTransport({ registry: createRegistry() }));
    const path = ["test", "live"];
    const strategy = fallbackStrategy([streamStrategy(none, path, "websocket"), streamStrategy(none, path, "http-stream"), pollStrategy(works, path, 5)]);
    const reader = readLiveQuery(strategy, { retryMs: 1 });
    await reader.ready;
    expect([strategy.name, reader.rows().map(({ id }) => id)]).toEqual(["poll", ["a1"]]);
    source.write({ type: "set", id: "a2", values: { status: "open" } });
    await expect.poll(() => reader.rows().map(({ id }) => id)).toEqual(["a1", "a2"]);
    reader.close();
  });
});
