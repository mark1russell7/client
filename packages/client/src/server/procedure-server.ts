/**
 * Procedure Server
 *
 * The server engine (`server-engine.ts`) with three more parts: the publisher of the remote
 * events and the limits of the calls from its options, and the procedures of a collection. An
 * import of this module loads the three parts. A bundle that uses none of them imports `ServerEngine`.
 */

import type { LimiterStore } from "@mark1russell7/service/limiter";
import { errorMessage } from "@mark1russell7/text";
import { realClock } from "../clock.js";
import { EventPublisher, type EventPublisherOptions } from "../events/publisher.js";
import { createCollectionProcedures, type CollectionProceduresOptions } from "../procedures/collection/procedures.js";
import { writeLog } from "../logger.js";
import { serverLimits, type CallLimit } from "./limits.js";
import { ServerEngine, type ServerEngineOptions } from "./server-engine.js";

/**
 * Options for ProcedureServer: the options of the engine, where `events` also takes the options of
 * a publisher and `limits` takes the declarations of the limits.
 */
export interface ProcedureServerOptions extends Omit<ServerEngineOptions, "events" | "limits"> {
  /**
   * The remote events of the server (`documentation/EVENTS.md`): a bus and its topic rule, or an
   * `EventPublisher`. The server pins the procedure `events.subscribe`, outside its registry, so a
   * peer can subscribe to the topics. The procedures of the server get this bus as `ctx.bus`.
   * `stop()` ends each subscription first, with `UNAVAILABLE`. A publisher that the server makes
   * from the options gets the clock of the server, unless the options give a clock (CLI-44).
   */
  events?: EventPublisherOptions | EventPublisher | undefined;

  /**
   * The limits of the calls (CLI-40). Each limit is a keyed limiter of
   * `@mark1russell7/service/limiter` on the clock of the server. The server takes one unit of each
   * limit that covers a call, after the authentication and before the run, for each face. A
   * refusal is `RATE_LIMITED` with the wait in `retry-after`: HTTP 429 with `Retry-After`. Without
   * this option, the server limits nothing.
   *
   * The server takes the units in the sequence of the limits, and the first refusal stops the call.
   * A limit before the refusal keeps its unit: the server does not give it back.
   */
  limits?: readonly CallLimit[] | undefined;

  /** The stores that the replicas share, by the name of their dependency, for each limit with a shared store. */
  limitStores?: Readonly<Record<string, LimiterStore>> | undefined;
}

/**
 * This function gives the options of the engine. Options of a publisher become a publisher, and the
 * declarations of the limits become limiters. Both get the clock of the server (CLI-40, CLI-44).
 * Without the two, the options stay the same object.
 */
function engineOptions(options: ProcedureServerOptions): ServerEngineOptions {
  const { events, limits, limitStores, ...rest } = options;
  if (!limits && (!events || events instanceof EventPublisher)) return options as ServerEngineOptions;
  const clock = options.clock ?? realClock;
  return {
    ...rest,
    events: !events || events instanceof EventPublisher ? events : new EventPublisher({ ...events, clock: events.clock ?? clock }),
    limits: limits && limits.length > 0 ? serverLimits(limits, { clock, stores: limitStores, onReleaseFailure: releaseFailureLog(options) }) : undefined,
  };
}

/**
 * This function gives the receiver of the failed releases of the in-flight bounds. Each one goes to
 * the logger of the server, because its units count until their lease ends (CLI-132).
 */
function releaseFailureLog({ logger }: ProcedureServerOptions): (limit: string, error: unknown) => void {
  return (limit, error) => {
    const message = `The limit ${limit} cannot release the units of a call: ${errorMessage(error)}. The units count until their lease ends.`;
    writeLog(logger, "warn", message, { limit }, `[ProcedureServer] ${message}`);
  };
}

/**
 * Server with procedure auto-registration and repository pattern.
 *
 * Features:
 * - Auto-registers handlers from procedure definitions
 * - Repository pattern for storage backend injection
 * - Collection storage configuration per-collection
 * - Integrates with ProcedureRegistry
 *
 * @example
 * ```typescript
 * const server = new ProcedureServer({
 *   collections: {
 *     users: new ApiStorage(remoteClient, { service: 'users' }),
 *     cache: new InMemoryStorage(),
 *   }
 * });
 *
 * // Register collection procedures
 * server.registerCollectionProcedures('users');
 *
 * // Or auto-register all from registry
 * server.registerFromRegistry();
 *
 * await server.start();
 * ```
 */
export class ProcedureServer extends ServerEngine {
  /** The publisher of the remote events, from the option `events`, or undefined. */
  declare readonly publisher: EventPublisher | undefined;

  constructor(options: ProcedureServerOptions = {}) {
    super(engineOptions(options));
  }

  /**
   * Register collection procedures for a specific collection.
   * Creates standard CRUD procedures using the configured storage.
   *
   * The expose rule of the server applies to these procedures (CLI-47). A rule that does not
   * match `collections.<name>.*` hides them, and an `exclude` of the host policy hides one of them.
   *
   * @param collectionName - Collection name
   * @param options - The query policy of `find`. `$regex` is off unless the policy permits it.
   */
  registerCollectionProcedures(collectionName: string, options?: CollectionProceduresOptions): void {
    // Uses a top-level import; require() is not available in this ESM package and
    // previously threw "Cannot find module" on every call. See BUGS-2026-07 H13.
    const procedures = createCollectionProcedures(collectionName, options);

    // Register with the procedure registry first
    this.getRegistry().registerAll(procedures);

    // Then register as server handlers
    this.registerProcedures(procedures);
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a procedure server with common configuration.
 *
 * @param options - Server options
 * @returns Configured ProcedureServer
 */
export function createProcedureServer(
  options: ProcedureServerOptions = {}
): ProcedureServer {
  return new ProcedureServer(options);
}
