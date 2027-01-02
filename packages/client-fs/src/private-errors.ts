/**
 * The errors of the file procedures have a private message (`withPrivateMessage` of `@procedures/client`).
 *
 * The message of an error of the system has the path, and the message of a JSON error has a part of the content. The
 * caller gets that message. The spans and the log records get the code of the error, for example `ENOENT`.
 */

import { withPrivateMessage, type AnyProcedure } from "@procedures/client";

type Handler = NonNullable<AnyProcedure["handler"]>;

/** This function throws `error` with a private message. */
function rethrow(error: unknown): never {
  throw withPrivateMessage(error);
}

/** This function gives the stream `source` as a generator, as the handler did. An error of a step has a private message. */
function privateStream(source: AsyncIterable<unknown>): AsyncGenerator<unknown, unknown, unknown> {
  const steps = source[Symbol.asyncIterator]();
  const stream: AsyncGenerator<unknown, unknown, unknown> = {
    next: (value) => steps.next(value).catch(rethrow),
    return: async (value) => (steps.return === undefined ? { done: true, value: await value } : steps.return(value).catch(rethrow)),
    throw: async (error) => (steps.throw === undefined ? rethrow(error) : steps.throw(error).catch(rethrow)),
    [Symbol.asyncIterator]: () => stream,
    [Symbol.asyncDispose]: async () => {
      await stream.return(undefined);
    },
  };
  return stream;
}

/** This function gives the handler `handler`. Each of its errors has a private message: a throw, a rejection and an error of its stream. */
export function withPrivateErrors(handler: Handler): Handler {
  const run = handler as (...args: unknown[]) => unknown;
  const wrapped = (...args: unknown[]): unknown => {
    let result: unknown;
    try {
      result = run(...args);
    } catch (error) {
      return rethrow(error);
    }
    if (result instanceof Promise) return result.catch(rethrow);
    return typeof result === "object" && result !== null && Symbol.asyncIterator in result ? privateStream(result as AsyncIterable<unknown>) : result;
  };
  return wrapped as Handler;
}
