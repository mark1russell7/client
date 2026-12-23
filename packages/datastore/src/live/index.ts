/**
 * The entry `@procedures/datastore/live`: the apply rule of a live query, for a page that has its own transport.
 *
 * The entry `./contract` has the same rule with the schemas, the server half and the readers. It loads zod and the
 * client. This entry imports no package, so a page can load it with its first script. The types come from `./contract`.
 *
 * 1. `emptyLiveState` gives the state of one watch.
 * 2. `applyLiveMessage` applies each message of the format `live-query/1`. It tells if the rows changed, and if the
 *    reader misses changes.
 * 3. `liveRows` gives the rows. `liveSince` gives the position for the next session.
 *
 * This entry does not check a message. A page that does not trust its server uses `readLiveMessage` of `./contract`.
 */

export * from "../contract/live/apply.js";
export type { LiveBeat, LiveCaughtUp, LiveChanges, LiveMessage, LiveMessageType, LiveOut, LiveReset, LiveResetReason, LiveRow, LiveSnapshot } from "../contract/live/format.js";
