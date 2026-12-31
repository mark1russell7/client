/**
 * A step that waits for its code. A module that few callers use loads at its first use, so a browser
 * worker does not pay for it at the start.
 */

import { context as otelContext } from "@opentelemetry/api";

/**
 * This function runs `use` with the module after its load, in the trace context of the caller. A
 * browser has no context across an `await`, so the function carries it. A failed load is the
 * rejection, and `use` does not run.
 */
export function afterLoad<TModule, TResult>(load: Promise<TModule>, use: (module: TModule) => TResult | PromiseLike<TResult>): Promise<TResult> {
  const caller = otelContext.active();
  return load.then((module) => otelContext.with(caller, use, undefined, module));
}
