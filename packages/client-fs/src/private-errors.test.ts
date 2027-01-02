/** The errors of a handler have a private message: an error that it throws, a rejection, and each error of its stream. */

import { describe, expect, it } from "vitest";
import { hasPrivateMessage, type AnyProcedure } from "@procedures/client";
import { withPrivateErrors } from "./private-errors.js";

type Handler = NonNullable<AnyProcedure["handler"]>;
type Stream = AsyncGenerator<unknown, unknown, unknown>;

/** This function calls a handler with private errors. */
const call = (handler: () => unknown): unknown => (withPrivateErrors(handler as unknown as Handler) as unknown as () => unknown)();

/** This function gives the error of a promise. */
const errorOf = (work: Promise<unknown>): Promise<unknown> => work.then(() => expect.unreachable("no error came"), (error: unknown) => error);

describe("withPrivateErrors", () => {
  it("marks an error that the handler throws, and an error of its promise", async () => {
    const thrown = new Error("/home/a/secret");
    expect(() => call(() => { throw thrown; })).toThrow(thrown);
    expect(hasPrivateMessage(thrown)).toBe(true);
    const rejected = new Error("/home/a/secret");
    expect(await errorOf(call(() => Promise.reject(rejected)) as Promise<unknown>)).toBe(rejected);
    expect(hasPrivateMessage(rejected)).toBe(true);
  });

  it("gives each other answer as it is", async () => {
    expect(call(() => null)).toBeNull();
    expect(call(() => "text")).toBe("text");
    expect(await call(() => Promise.resolve(3))).toBe(3);
  });

  it("gives the items of a stream, and ends the source when the reader stops", async () => {
    let ended = 0;
    async function* source(): AsyncGenerator<unknown, void> {
      try {
        yield 1;
        yield 2;
      } finally {
        ended += 1;
      }
    }
    const stream = call(source) as Stream;
    for await (const item of stream) {
      expect(item).toBe(1);
      break;
    }
    expect(ended).toBe(1);
    const second = call(source) as Stream;
    await second.next();
    await second[Symbol.asyncDispose]();
    expect(ended).toBe(2);
  });

  it.each<[string, (stream: Stream) => Promise<unknown>]>([
    ["next", (stream) => stream.next()],
    ["throw", (stream) => stream.throw(new Error("the reader stops"))],
    ["return", (stream) => stream.return("end")],
  ])("marks an error of the step %s of a stream", async (_step, step) => {
    // Each case has its own error, because the mark stays on an error
    const failed = new Error("/home/a/secret");
    async function* source(): AsyncGenerator<unknown, void> {
      try {
        yield 1;
      } finally {
        // The cleanup of the source fails, so each step gives this error
        await Promise.reject(failed);
      }
    }
    const stream = call(source) as Stream;
    expect(await stream.next()).toEqual({ done: false, value: 1 });
    expect(await errorOf(step(stream))).toBe(failed);
    expect(hasPrivateMessage(failed)).toBe(true);
  });

  it("takes a source that has only the function next", async () => {
    const source = { [Symbol.asyncIterator]: () => ({ next: () => Promise.resolve({ done: true, value: undefined }) }) };
    const stream = call(() => source) as Stream;
    expect(await stream.return("end")).toEqual({ done: true, value: "end" });
    const error = new Error("/home/a/secret");
    expect(await errorOf(stream.throw(error))).toBe(error);
    expect(hasPrivateMessage(error)).toBe(true);
  });
});
