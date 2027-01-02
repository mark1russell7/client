/**
 * Procedure Storage Types
 *
 * Types for serializing and persisting procedure definitions.
 * Enables procedure registry to be backed by CollectionStorage.
 */

import type { ProcedurePath, ProcedureMetadata } from "@procedures/client";
import type { Clock, Duration } from "@procedures/client";

// =============================================================================
// Serialized Procedure
// =============================================================================

/**
 * Reference to a handler that can be loaded at runtime.
 * Handlers cannot be serialized directly, so we store a reference.
 *
 * @deprecated The next MINOR removes the synced registry of procedures. Use `ProgramStore`, with a program of
 * `procedure.define`. A code procedure lives in a package.
 */
export interface HandlerReference {
  /** Module name or path (e.g., "@procedures/cli-run") */
  module: string;

  /** Named export from the module (e.g., "libScanHandler") */
  export: string;
}

/**
 * Serialized procedure definition for storage.
 * Contains only JSON-serializable data.
 *
 * @deprecated The next MINOR removes the synced registry of procedures. Use `ProgramStore`, with a program of
 * `procedure.define`. A code procedure lives in a package.
 */
export interface SerializedProcedure {
  /** Procedure path (e.g., ['lib', 'scan']) */
  path: ProcedurePath;

  /** Procedure metadata */
  metadata: ProcedureMetadata;

  /** Whether this procedure supports streaming */
  streaming?: boolean | undefined;

  /** Reference to handler for runtime loading (optional) */
  handlerRef?: HandlerReference | undefined;

  /** Timestamp when stored */
  storedAt?: number | undefined;

  /** Version for conflict detection */
  version?: number | undefined;
}

// =============================================================================
// Handler Loader
// =============================================================================

/**
 * Function to load a handler from a reference.
 * Used to restore handlers when loading procedures from storage.
 *
 * @deprecated The next MINOR removes the synced registry of procedures. Use `ProgramStore`, with a program of
 * `procedure.define`. A code procedure lives in a package.
 */
export interface HandlerLoader {
  /**
   * Load a handler from a reference.
   *
   * @param ref - Handler reference with module and export name
   * @returns The handler function, or undefined if not found
   */
  load(ref: HandlerReference): Promise<unknown | undefined>;
}

// =============================================================================
// Sync Status
// =============================================================================

/**
 * Sync direction for registry operations.
 *
 * @deprecated The next MINOR removes the synced registry of procedures. Use `ProgramStore`, with a program of
 * `procedure.define`. A code procedure lives in a package.
 */
export type SyncDirection = "push" | "pull" | "both";

/**
 * Conflict resolution strategy.
 */
export type ConflictResolution = "local" | "remote" | "merge" | "error";

/**
 * Write strategy for persistence.
 */
export type WriteStrategy = "write-through" | "write-back";

/**
 * Status of a sync conflict.
 *
 * @deprecated The next MINOR removes the synced registry of procedures. Use `ProgramStore`, with a program of
 * `procedure.define`. A code procedure lives in a package.
 */
export interface SyncConflict {
  /** Procedure path that had conflict */
  path: ProcedurePath;

  /** How the conflict was resolved */
  resolution: ConflictResolution;

  /** Local version (if any) */
  local?: SerializedProcedure;

  /** Remote version (if any) */
  remote?: SerializedProcedure;
}

/**
 * Result of a sync operation.
 *
 * @deprecated The next MINOR removes the synced registry of procedures. Use `ProgramStore`, with a program of
 * `procedure.define`. A code procedure lives in a package.
 */
export interface SyncResult {
  /** Number of procedures pushed to storage */
  pushed: number;

  /** Number of procedures pulled from storage */
  pulled: number;

  /** Conflicts encountered during sync */
  conflicts: SyncConflict[];

  /** Timestamp of sync completion */
  timestamp: number;
}

/**
 * Current sync status of the registry.
 */
export interface SyncStatus {
  /** Whether connected to remote storage */
  connected: boolean;

  /** Remote endpoint URL (if connected) */
  endpoint?: string | undefined;

  /** Last successful sync timestamp */
  lastSync?: number | undefined;

  /** Number of pending local changes */
  pendingChanges: number;

  /** Whether currently syncing */
  syncing: boolean;

  /** The mode of a hybrid storage (roadmap R28), or undefined for a storage without modes */
  mode?: "local-only" | "write-through" | "write-back" | "remote-only" | "read-only" | undefined;

  /**
   * The newest failure of the sync that a later success of the same work did not clear (roadmap
   * CLI-13), or undefined. Before, the failures went to the console.
   */
  error?: SyncError | undefined;
}

/** A failure of a sync, for its status. */
export interface SyncError {
  /**
   * The work that failed: the load of the queue, a push of the queue or of the records, a pull, a
   * sync of both directions, or the queue store or the sync state store.
   */
  readonly operation: "load" | "push" | "pull" | "sync" | "store";
  /** The error of the work. */
  readonly error: unknown;
}

// =============================================================================
// Synced Registry Options
// =============================================================================

/**
 * Options for SyncedProcedureRegistry.
 *
 * @deprecated The next MINOR removes the synced registry of procedures. Use `ProgramStore`, with a program of
 * `procedure.define`. A code procedure lives in a package.
 */
export interface SyncedRegistryOptions {
  /** Write strategy: write-through (immediate) or write-back (queued) */
  writeStrategy: WriteStrategy;

  /** How to resolve conflicts when loading from storage */
  conflictResolution: ConflictResolution;

  /** Auto-sync interval, for example `minutes(1)` (0 to disable) */
  syncInterval?: Duration | undefined;

  /**
   * The clock of the auto-sync. A test gives `fakeClock` of `@mark1russell7/service/testing`. The
   * timer does not keep a Node process alive.
   * @default the clock of the platform (`realClock` of `@procedures/client`)
   */
  clock?: Clock | undefined;

  /** Handler loader for restoring handlers from references */
  handlerLoader?: HandlerLoader | undefined;

  /** Whether to sync on initialization */
  syncOnInit?: boolean | undefined;
}

/**
 * Configuration for creating a storage-backed registry.
 *
 * @deprecated The next MINOR removes the synced registry of procedures. Use `ProgramStore`, with a program of
 * `procedure.define`. A code procedure lives in a package.
 */
export interface ProcedureStorageConfig {
  /** Storage type to use */
  type: "memory" | "api" | "hybrid";

  /** The collection of the core collection procedures for API storage (default: "procedures") */
  collection?: string | undefined;

  /** The service of the calls, for a server with other paths (default: `collections.<collection>`) */
  service?: string | undefined;

  /** Options for the synced registry */
  options?: Partial<SyncedRegistryOptions> | undefined;
}
