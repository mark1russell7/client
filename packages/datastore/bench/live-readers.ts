/**
 * The process of the readers of the live bench. `live-arm.ts` starts it with an IPC channel, and it sends the strategy, the
 * port and the count of queries. The process answers when each query has its rows, then it gives the delay of each write.
 */

import { openQueries, type OpenQueries } from "./live-rig.js";
import type { LiveStrategyName } from "../src/contract/live/reader.js";

/** A message from the server process. */
export type ToReaders =
  | { readonly type: "open"; readonly strategy: LiveStrategyName; readonly port: number; readonly count: number; readonly slowMs: number }
  | { readonly type: "delays"; readonly writtenAt: readonly number[] };

/** A message to the server process. */
export type FromReaders = { readonly type: "ready" } | { readonly type: "delays"; readonly delays: readonly (number | null)[]; readonly sessions: number };

const answer = (message: FromReaders): void => void process.send!(message);
let queries: OpenQueries | undefined;
process.on("message", (message: ToReaders) => {
  if (message.type === "delays") return answer({ type: "delays", delays: queries!.delays(message.writtenAt), sessions: queries!.sessions() });
  queries = openQueries(message.strategy, { port: message.port }, message.count, message.slowMs);
  void queries.ready.then(() => answer({ type: "ready" }));
});
process.on("disconnect", () => process.exit(0));
