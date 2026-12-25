/**
 * The stage of the mount of a wrapped face handler.
 *
 * A face handler can have a property `until`: the stage of the stop at which its mount ends. With none, the mount ends with the
 * intake. A wrapper is a new function with no properties. A wrapper that does not copy `until` ends the mount too early, and a
 * stop of the host then loses the answer of an elicitation that waits.
 */

import type { MountStage } from "@mark1russell7/service/http";

/** This function gives the first stage of some handlers, or `undefined` when no handler has one. */
export function stageOf(handlers: readonly unknown[]): MountStage | undefined {
  return handlers.map((handler) => (handler as { readonly until?: MountStage } | null | undefined)?.until).find((stage) => stage !== undefined);
}

/**
 * This function sets the stage of the wrapped handlers on their wrapper. It changes the wrapper and gives the same function. With
 * no stage in the handlers, the wrapper stays as it is.
 */
export function keepStage<T extends (...args: never[]) => unknown>(wrapper: T, ...inner: readonly unknown[]): T {
  const until = stageOf(inner);
  if (until !== undefined) Object.defineProperty(wrapper, "until", { value: until, enumerable: true, configurable: true });
  return wrapper;
}
