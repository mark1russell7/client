/** The wait for the messages of one session. The reader and the fallback strategy use it. It is not in the entry of the package. */

import type { LiveMessage, LiveSignal } from "./format.js";

/**
 * This function gives the messages of a session until its abort. A transport that does not stop at the abort does not keep
 * the reader: the reader stops its wait, and the iterator gets `return`.
 */
export async function* untilAbort(messages: AsyncIterable<LiveMessage>, signal: LiveSignal): AsyncGenerator<LiveMessage> {
  const iterator = messages[Symbol.asyncIterator]();
  let stop!: () => void;
  const aborted = new Promise<undefined>((resolve) => (stop = () => resolve(undefined)));
  signal.addEventListener("abort", stop, { once: true });
  if (signal.aborted) stop();
  try {
    while (true) {
      const next = await Promise.race([iterator.next(), aborted]);
      if (next === undefined || next.done === true) return;
      yield next.value;
    }
  } finally {
    signal.removeEventListener("abort", stop);
    // The end of a transport that does not stop can reject: the session is over, so the reader drops it.
    void Promise.resolve(iterator.return?.()).catch(() => undefined);
  }
}
