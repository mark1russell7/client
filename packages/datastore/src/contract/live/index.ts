/**
 * The live queries of the entry `@procedures/datastore/contract`: the format `live-query/1` and the apply rule by id and
 * version. The server half and the reader half have five transport strategies. The function
 * `fallbackStrategy` selects the first one that works.
 * `liveQueryRemote` gives a live query as the remote of a saved copy.
 */

export * from "./format.js";
export * from "./apply.js";
export * from "./source.js";
export * from "./read-source.js";
export * from "./procedures.js";
export * from "./reader.js";
export * from "./fallback.js";
export * from "./remote.js";
