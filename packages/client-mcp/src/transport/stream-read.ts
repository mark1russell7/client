/**
 * The read of a stream into one answer (roadmap R15). A tool result of MCP is one message, so the
 * face reads the whole stream. A stream that can run without an end stops at the first limit.
 *
 * The time limit holds also while the stream is silent: the read does not wait for the next item.
 * It holds also while `onItem` waits, for example for a connection that takes no message. A stream
 * that gives its items with no pause lets no timer run, so the read also looks at the clock.
 */

/** The limits of a stream that can run without an end. */
export interface StreamReadLimits {
  /** The largest number of items. */
  readonly items: number;
  /** The time of the whole read, in milliseconds. */
  readonly timeMs: number;
}

/** The largest delay of a timer of the runtime. A larger one fires at once. */
const MAX_TIMER_MS = 2 ** 31 - 1;

/**
 * This function reads a stream and gives each item to `onItem`, one at a time. It gives the limit
 * that stopped the read, or undefined for the end of the stream. Without `limits`, it reads to the
 * end.
 *
 * At a limit it ends the iterator. At the time limit it does not wait for that end, because an
 * iterator that waits for its next item ends only after that item. Then it also calls `onTimeUp`,
 * so the caller can abort the work behind the stream. An iterator that does not end at the item
 * limit gets the same call when the time ends.
 */
export async function readStream(
  stream: AsyncIterable<unknown>,
  limits: StreamReadLimits | undefined,
  onItem: (item: unknown) => void | Promise<void>,
  onTimeUp: () => void = () => undefined
): Promise<"items" | "time" | undefined> {
  const iterator = stream[Symbol.asyncIterator]();
  let timeUp = false;
  let wake: () => void = () => undefined;
  const timer = limits
    ? setTimeout(() => {
        timeUp = true;
        wake();
      }, Math.min(limits.timeMs, MAX_TIMER_MS))
    : undefined;
  const deadline = limits ? performance.now() + limits.timeMs : Number.POSITIVE_INFINITY;
  /** The result of `work`, or undefined when the time ends first. */
  const beforeTimeUp = <T>(work: Promise<T>): Promise<T | undefined> =>
    new Promise((resolve, reject) => {
      wake = () => resolve(undefined);
      if (timeUp) wake();
      work.then(resolve, reject);
    });
  const end = async (): Promise<void> => {
    await iterator.return?.();
  };
  try {
    for (let count = 0; ; count++) {
      if (performance.now() >= deadline) timeUp = true;
      const next = timeUp ? undefined : await beforeTimeUp(iterator.next());
      if (next === undefined) {
        void end().catch(() => undefined);
        onTimeUp();
        return "time";
      }
      if (next.done === true) return undefined;
      if (limits && count >= limits.items) {
        await beforeTimeUp(end());
        if (timeUp) onTimeUp();
        return "items";
      }
      try {
        await beforeTimeUp((async () => onItem(next.value))());
      } catch (error) {
        void end().catch(() => undefined);
        throw error;
      }
    }
  } finally {
    clearTimeout(timer);
  }
}
