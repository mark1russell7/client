/**
 * The ends of the reader half: a session that stops at its abort, a transport that gives no message or does not stop, and
 * data that is not a message.
 */

import { describe, expect, it } from "vitest";
import type { LiveMessage, LiveReadOutput } from "./format.js";
import { longPollStrategy, pollStrategy, readLiveQuery, streamStrategy, type LiveCaller, type LiveReader } from "./reader.js";
import { liveAnswer, liveSession, memoryLiveSource } from "./source.js";

const PATH = ["test", "live"];
const SNAPSHOT: LiveMessage = { type: "snapshot", position: 1, rows: [{ id: "a", version: 1, values: {} }] };
const CAUGHT_UP: LiveMessage = { type: "caught-up", position: 1 };

/** This function gives a caller with the given reads and streams. A call of the other kind fails the test. */
function callerOf(parts: { readonly call?: () => Promise<unknown>; readonly stream?: () => AsyncIterable<unknown> }): LiveCaller {
  const absent = (): never => {
    throw new Error("The strategy used the wrong method of the caller");
  };
  return { call: (parts.call ?? absent) as LiveCaller["call"], stream: (parts.stream ?? absent) as LiveCaller["stream"] };
}

async function* messagesOf(...messages: readonly unknown[]): AsyncGenerator<unknown> {
  yield* messages;
}

/** This function gives the messages of a transport that sends none and does not stop at the abort. `ended` is its `return`. */
function silent(ended: () => Promise<IteratorResult<LiveMessage>> = () => Promise.resolve({ done: true, value: undefined })): AsyncIterable<LiveMessage> {
  return { [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => undefined), return: ended }) };
}

describe("the strategies of a live query", () => {
  it("throws for data that is not a message, from a stream and from a read", async () => {
    const stream = streamStrategy(callerOf({ stream: () => messagesOf({ type: "ping" }) }), PATH);
    const read = longPollStrategy(callerOf({ call: async () => ({ messages: [{ type: "ping" }] }) }), PATH);
    for (const strategy of [stream, read]) {
      await expect(strategy.open(undefined, new AbortController().signal)[Symbol.asyncIterator]().next()).rejects.toThrow(TypeError);
    }
  });

  it("gives no message of a stream after the abort", async () => {
    const session = new AbortController();
    const types: string[] = [];
    for await (const message of streamStrategy(callerOf({ stream: () => messagesOf(SNAPSHOT, CAUGHT_UP) }), PATH).open(undefined, session.signal)) {
      types.push(message.type);
      session.abort();
    }
    expect(types).toEqual(["snapshot"]);
  });

  it("gives no message of an answer that comes after the abort", async () => {
    const session = new AbortController();
    const caller = callerOf({
      call: async (): Promise<LiveReadOutput> => {
        session.abort();
        return { messages: [SNAPSHOT] };
      },
    });
    const messages: LiveMessage[] = [];
    for await (const message of longPollStrategy(caller, PATH).open(undefined, session.signal)) messages.push(message);
    expect(messages).toEqual([]);
  });

  it("reads from the position of the last caught-up, and waits only from a position", async () => {
    const session = new AbortController();
    const inputs: unknown[] = [];
    const caller: LiveCaller = {
      ...callerOf({}),
      call: (async (_method: unknown, input: unknown) => {
        inputs.push(input);
        if (inputs.length === 2) session.abort();
        return { messages: [SNAPSHOT, CAUGHT_UP] };
      }) as LiveCaller["call"],
    };
    for await (const message of longPollStrategy(caller, PATH, 300).open(undefined, session.signal)) void message;
    expect(inputs).toEqual([{}, { since: 1, waitMs: 300 }]);
  });

  it("does not wait for the next poll after the abort", async () => {
    const session = new AbortController();
    let calls = 0;
    const caller = callerOf({
      call: async (): Promise<LiveReadOutput> => {
        calls++;
        return { messages: [SNAPSHOT] };
      },
    });
    // The wait between two polls is longer than the time limit of the test.
    for await (const message of pollStrategy(caller, PATH, 3_600_000).open(undefined, session.signal)) {
      expect(message).toEqual(SNAPSHOT);
      session.abort();
    }
    expect(calls).toBe(1);
  });
});

describe("the reader of a live query", () => {
  it("opens a new session after a session with no message for the idle time", async () => {
    let opened = 0;
    async function* second(): AsyncGenerator<LiveMessage> {
      yield SNAPSHOT;
      yield* silent();
    }
    const reader = readLiveQuery({ name: "test", open: () => (++opened === 1 ? silent() : second()) }, { idleMs: 5, retryMs: 1 });
    await reader.ready;
    reader.close();
    expect(reader.sessions).toBe(2);
    expect(reader.rows()).toEqual([{ id: "a", version: 1, values: {} }]);
  });

  it("opens a new session from its position at once after a gap", async () => {
    const starts: Array<number | undefined> = [];
    let again: () => void = () => {};
    const second = new Promise<void>((resolve) => (again = resolve));
    const reader = readLiveQuery(
      {
        name: "test",
        open: (since) => {
          starts.push(since);
          if (starts.length === 1) return messagesOf(SNAPSHOT, { type: "beat", position: 3 }) as AsyncIterable<LiveMessage>;
          again();
          return silent();
        },
      },
      // The wait after an error is longer than the time limit of the test.
      { retryMs: 3_600_000 },
    );
    await second;
    reader.close();
    expect(starts).toEqual([undefined, 1]);
  });

  it("keeps one session when a write does not change the query", async () => {
    const source = memoryLiveSource({ admits: (values) => values["status"] === "open" });
    source.write({ type: "set", id: "a", values: { status: "open" } });
    let opened = 0;
    // A reader that does not get past the write opens its sessions with no wait between them. The limit ends that loop.
    const reader = readLiveQuery({ name: "test", open: (since, signal, log) => (++opened > 5 ? silent() : liveSession(source, { since, log, signal, beatMs: 5 })) });
    await reader.ready;
    source.write({ type: "set", id: "b", values: { status: "done" } });
    // The reader gets some beats after the write.
    await new Promise((resolve) => setTimeout(resolve, 60));
    reader.close();
    expect([reader.sessions, reader.state.position]).toEqual([1, 2]);
  });

  it("gives the log of its snapshot with its position, in each strategy", async () => {
    const source = memoryLiveSource({ log: "one" });
    const inputs: unknown[] = [];
    const session = new AbortController();
    const caller: LiveCaller = {
      call: (async (_method: unknown, input: { since?: number; log?: string }) => {
        inputs.push(input);
        if (inputs.length === 2) session.abort();
        return { messages: await liveAnswer(source, input.since, 0, undefined, input.log) };
      }) as LiveCaller["call"],
      stream: ((_method: unknown, input: unknown) => {
        inputs.push(input);
        return messagesOf(CAUGHT_UP);
      }) as LiveCaller["stream"],
    };
    for await (const message of longPollStrategy(caller, PATH, 300).open(undefined, session.signal)) void message;
    for await (const message of streamStrategy(caller, PATH).open(4, new AbortController().signal, "one")) void message;
    expect(inputs).toEqual([{}, { since: 0, log: "one", waitMs: 300 }, { since: 4, log: "one" }]);
  });

  it("ends a transport that opens while the reader closes", async () => {
    let reader: LiveReader | undefined;
    let ended: () => void = () => {};
    const returned = new Promise<void>((resolve) => (ended = resolve));
    let opened = 0;
    reader = readLiveQuery(
      {
        name: "test",
        open: () => {
          // The first session ends at once. The reader closes in the open of the second one.
          if (++opened === 1) return messagesOf() as AsyncIterable<LiveMessage>;
          reader!.close();
          return silent(async () => {
            ended();
            return { done: true, value: undefined };
          });
        },
      },
      { retryMs: 1 },
    );
    await returned;
    expect(reader.sessions).toBe(2);
  });

  it("drops the failure of a transport that rejects its end", async () => {
    let ends = 0;
    let started: () => void = () => {};
    const open = new Promise<void>((resolve) => (started = resolve));
    const reader = readLiveQuery({
      name: "test",
      open: () => {
        started();
        return silent(() => {
          ends++;
          return Promise.reject(new Error("The transport does not end"));
        });
      },
    });
    await open;
    reader.close();
    // A rejection with no handler fails the run of vitest.
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(ends).toBe(1);
  });
});
