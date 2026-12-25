/**
 * The failure of a procedure output, for an interceptor.
 *
 * `next()` of an interceptor gives the output of a stream before its first item. A step that fails
 * later does not pass through `next()`. Thus an interceptor with only a `catch` around `next()` sees
 * no failure of a stream.
 */

import type { ProcedureOutput } from "./invoke.js";

/** This function gives a stream with the same items. The reader gets each error too. */
function watchedItems<T>(source: AsyncGenerator<T, void, undefined>, failed: (error: unknown) => void): AsyncGenerator<T, void, undefined> {
  const watch = async (step: Promise<IteratorResult<T, void>>): Promise<IteratorResult<T, void>> => {
    try {
      return await step;
    } catch (error) {
      failed(error);
      throw error;
    }
  };
  // The close goes to the source itself. A stream that its reader closes before the first item then still releases its call.
  const items: AsyncGenerator<T, void, undefined> = {
    next: () => watch(source.next()),
    throw: (error: unknown) => watch(source.throw(error)),
    return: (value) => source.return(value),
    [Symbol.asyncIterator]: () => items,
    [Symbol.asyncDispose]: async () => {
      await source.return();
    },
  };
  return items;
}

/**
 * This function runs the rest of a call and gives its output: `watchFailure(next, failed)` in an
 * interceptor. `failed` gets the error of the call, or the error of a step of its stream. In an
 * interceptor inside `tracingInterceptor`, `failed` runs before the span of the call ends, so it can
 * write to that span.
 */
export async function watchFailure<T>(run: () => Promise<ProcedureOutput<T>>, failed: (error: unknown) => void): Promise<ProcedureOutput<T>> {
  try {
    const output = await run();
    return output.kind === "stream" ? { ...output, items: watchedItems(output.items, failed) } : output;
  } catch (error) {
    failed(error);
    throw error;
  }
}
