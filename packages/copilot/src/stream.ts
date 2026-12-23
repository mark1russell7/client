/**
 * The stream of an answer: a leave that works at once, and the read of the rest of an answer with no reader.
 */
import type { Leave } from "./talk.js";

/**
 * This function gives the stream of an answer, with a leave that works at once. A `return()` of a generator waits for its pending `next()`,
 * and that wait ends only with the next event of the engine. So the leave stops the engine first, and then the generator ends.
 * With `kept`, the leave stops nothing: the rest of the answer goes into the conversation of the person, with no reader of the stream.
 */
export function leaving<T>(stream: AsyncGenerator<T, void, undefined>, leave: Leave, kept: boolean, gone: () => void): AsyncIterable<T> {
  return {
    [Symbol.asyncIterator]: (): AsyncIterator<T, void, undefined> => ({
      next: () => stream.next(),
      throw: (error: unknown) => stream.throw(error),
      return: () => {
        if (kept) {
          gone();
          void drain(stream, () => undefined);
          return Promise.resolve({ done: true, value: undefined });
        }
        leave.left = true;
        leave.stop?.();
        return stream.return().finally(gone);
      },
    }),
  };
}

/** This function reads the rest of an answer that no reader waits for. An error ends it too. */
export async function drain<T>(events: AsyncIterator<T>, note: (event: T) => void): Promise<void> {
  try {
    for (let step = await events.next(); step.done !== true; step = await events.next()) note(step.value);
  } catch {
    // The session ended. The broker and the span of the answer have the cause.
  }
}
