/**
 * The entry `@procedures/datastore/migrate`: a change of the definitions of a live store as a plan, and the run of the plan.
 * The functions use an open store, and no product. Thus they operate in a browser too.
 */

export type { StepLoss, StepRows } from "./count.js";
export * from "./draft.js";
export * from "./locks.js";
export * from "./plan.js";
export * from "./run.js";
