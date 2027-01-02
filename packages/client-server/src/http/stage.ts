/**
 * The stage of the mount of a wrapped face handler.
 *
 * A face handler can have a property `until`: the stage of the stop at which its mount ends. With none, the mount ends with the
 * intake. A wrapper is a new function with no properties. A wrapper that does not copy `until` ends the mount too early, and a
 * stop of the host then loses the answer of an elicitation that waits.
 */

import type { MountStage } from "@mark1russell7/service/http";

/** The stages in the order of the lifecycle. The type makes sure that each stage has its place. */
const STAGE_ORDER: Readonly<Record<MountStage, number>> = { "stop intake": 0, "close transports": 1 };

/**
 * This function gives the latest stage of some handlers in the order of the lifecycle, or `undefined` when no handler has one.
 * Thus a mount of more handlers stays until the last one of them ends.
 */
export function stageOf(handlers: readonly unknown[]): MountStage | undefined {
  let latest: MountStage | undefined;
  for (const handler of handlers) {
    const until = (handler as { readonly until?: MountStage } | null | undefined)?.until;
    if (until !== undefined && (latest === undefined || STAGE_ORDER[until] > STAGE_ORDER[latest])) latest = until;
  }
  return latest;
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
