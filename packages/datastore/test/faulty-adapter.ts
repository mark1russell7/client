/**
 * An adapter behind the faults of a plan of rigor-chaos. The plan is data, and each call to the store is one connection
 * of it: the call 0 is the connection 0.
 *
 * - The direction `up` is the request. A fault there comes before the work of the store.
 * - The direction `down` is the answer. A fault there comes after the work, so a write is in the store.
 * - `delay` holds the call for `ms`. `cut` and `reset` end it with the error of a socket.
 */

import { checkFaultPlan, faultsOf, type Direction, type FaultPlan } from "@mark1russell7/rigor-chaos";
import type { StoreAdapter } from "../src/contract/index.js";

/** A text of the store that no message, span, point or record has. */
export const STORE_SECRET = "postgres://garden:secret-9c1e@store";

const wait = (ms: number): Promise<void> => new Promise((resolve) => void setTimeout(resolve, ms));

/** An adapter with faults, with the name of each call to the store in order. */
export interface FaultyAdapter extends StoreAdapter {
  readonly calls: string[];
}

/** This function does one call behind the faults of a plan. */
export type BehindFaults = <T>(run: () => Promise<T>) => Promise<T>;

/**
 * This function gives the function that puts each call behind the faults of a plan. A kind with no meaning for a call is an error
 * of the test.
 */
export function behindFaults(plan: FaultPlan): BehindFaults {
  const problems = checkFaultPlan(plan);
  if (problems.length > 0) throw new RangeError(problems.join("; "));
  let count = 0;
  const apply = async (call: number, direction: Direction): Promise<void> => {
    for (const fault of faultsOf(plan, call)) {
      if (fault.direction !== direction) continue;
      if (fault.kind === "delay") await wait(fault.ms);
      else if (fault.kind === "cut") throw Object.assign(new Error(`write EPIPE ${STORE_SECRET}`), { code: "EPIPE" });
      else if (fault.kind === "reset") throw Object.assign(new Error(`read ECONNRESET ${STORE_SECRET}`), { code: "ECONNRESET", syscall: "read" });
      else throw new RangeError(`a call to a store has no fault of the kind ${fault.kind}`);
    }
  };
  return async (run) => {
    const call = count++;
    await apply(call, "up");
    const answer = await run();
    await apply(call, "down");
    return answer;
  };
}

/** This function gives an adapter behind the faults of a plan, or behind a function that does each call. */
export function faultyAdapter(adapter: StoreAdapter, plan: FaultPlan | BehindFaults): FaultyAdapter {
  const behindPlan = typeof plan === "function" ? plan : behindFaults(plan);
  const calls: string[] = [];
  /** This function puts each method of an object behind the faults. */
  const behind = <T extends object>(target: T, name: (method: string) => string): T =>
    new Proxy(target, {
      get: (own, key) => {
        const method = Reflect.get(own, key) as unknown;
        if (typeof method !== "function" || typeof key !== "string") return method;
        return (...input: unknown[]) => {
          calls.push(name(key));
          return behindPlan(async () => (await Reflect.apply(method, own, input)) as unknown);
        };
      },
    });
  const own = behind(adapter, (method) => method);
  return {
    ...adapter,
    calls,
    collection: (stored) => behind(adapter.collection(stored), (method) => `${method} ${stored}`),
    write: own.write,
    ...(adapter.run && { run: own.run! }),
    ...(adapter.reshape && { reshape: own.reshape! }),
    ...(adapter.definitions && { definitions: own.definitions! }),
    ...(adapter.native && { native: behind(adapter.native, (method) => `native.${method}`) }),
    ...(adapter.keySpace && { keySpace: (container) => behind(adapter.keySpace!(container), (method) => `key.${method}`) }),
    ...(adapter.bucket && { bucket: (container) => behind(adapter.bucket!(container), (method) => `file.${method}`) }),
  };
}
