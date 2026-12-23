/**
 * A store of apps that applies a fault plan of rigor-chaos. The plan is data, and each call of the store is one
 * connection of it: the call 0 is the connection 0.
 *
 * - The direction `up` is the request. A fault there comes before the work of the store.
 * - The direction `down` is the answer. A fault there comes after the work, so a write is in the store.
 * - `delay` and `stall` hold the call for `ms`. `cut` and `reset` end it with an error of the connection.
 */

import { checkFaultPlan, faultsOf, type Direction, type FaultPlan } from "@mark1russell7/rigor-chaos";
import type { AppStore } from "../src/engine/index.js";

/** A text of the store that no caller, span or record gets. */
export const STORE_SECRET = "postgres://garden:secret-7f3a91@store";

/** This function waits. The timer does not keep the process alive after a call that nobody waits for. */
const wait = (ms: number): Promise<void> => new Promise((resolve) => void setTimeout(resolve, ms).unref());

/** A store with faults, and the functions that it got, in the order of the calls. */
export interface FaultyAppStore extends AppStore {
  readonly calls: (keyof AppStore)[];
}

/** This function gives the store behind the faults of a plan. A kind with no meaning for a call is an error of the test. */
export function faultyAppStore(store: AppStore, plan: FaultPlan): FaultyAppStore {
  const problems = checkFaultPlan(plan);
  if (problems.length > 0) throw new RangeError(problems.join("; "));
  const calls: (keyof AppStore)[] = [];
  const apply = async (call: number, direction: Direction): Promise<void> => {
    for (const fault of faultsOf(plan, call)) {
      if (fault.direction !== direction) continue;
      if (fault.kind === "delay" || fault.kind === "stall") await wait(fault.ms);
      else if (fault.kind === "cut" || fault.kind === "reset") throw new TypeError(`the connection closed: ${STORE_SECRET}`);
      else throw new RangeError(`a call of a store has no fault of the kind ${fault.kind}`);
    }
  };
  const through = async <T>(operation: keyof AppStore, run: () => T | Promise<T>): Promise<T> => {
    const call = calls.push(operation) - 1;
    await apply(call, "up");
    const answer = await run();
    await apply(call, "down");
    return answer;
  };
  return {
    calls,
    app: (workspace, name) => through("app", () => store.app(workspace, name)),
    apps: (workspace) => through("apps", () => store.apps(workspace)),
    versions: (workspace, name) => through("versions", () => store.versions(workspace, name)),
    proposals: (workspace, name) => through("proposals", () => store.proposals(workspace, name)),
    commit: (write) => through("commit", () => store.commit(write)),
  };
}
