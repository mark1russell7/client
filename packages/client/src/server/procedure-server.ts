/**
 * Procedure Server
 *
 * The server engine (`server-engine.ts`) with two more parts: the publisher of the remote events
 * from its options, and the procedures of a collection. An import of this module loads the two
 * parts. A bundle that uses neither imports `ServerEngine`.
 */

import { realClock } from "../clock.js";
import { EventPublisher, type EventPublisherOptions } from "../events/publisher.js";
import { createCollectionProcedures, type CollectionProceduresOptions } from "../procedures/collection/procedures.js";
import { ServerEngine, type ServerEngineOptions } from "./server-engine.js";

/**
 * Options for ProcedureServer: the options of the engine, where `events` also takes the options of
 * a publisher.
 */
export interface ProcedureServerOptions extends Omit<ServerEngineOptions, "events"> {
  /**
   * The remote events of the server (`documentation/EVENTS.md`): a bus and its topic rule, or an
   * `EventPublisher`. The server pins the procedure `events.subscribe`, outside its registry, so a
   * peer can subscribe to the topics. The procedures of the server get this bus as `ctx.bus`.
   * `stop()` ends each subscription first, with `UNAVAILABLE`. A publisher that the server makes
   * from the options gets the clock of the server, unless the options give a clock (CLI-44).
   */
  events?: EventPublisherOptions | EventPublisher | undefined;
}

/**
 * This function gives the options of the engine. Options of a publisher become a publisher, which
 * gets the clock of the server for its re-checks (CLI-44). All other options stay the same object.
 */
function engineOptions(options: ProcedureServerOptions): ServerEngineOptions {
  const { events } = options;
  if (!events || events instanceof EventPublisher) return options as ServerEngineOptions;
  return { ...options, events: new EventPublisher({ ...events, clock: events.clock ?? options.clock ?? realClock }) };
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
