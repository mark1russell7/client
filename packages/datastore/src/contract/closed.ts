/** The error of a call to a closed datastore or a closed collection. */

/** The parts that a person can close. */
export type ClosedPart = "datastore" | "collection";

/** The context of a `DatastoreClosedError`. It has no name that a person gave. */
export interface ClosedContext {
  /** The kind of the store, for example `sqlite`. */
  readonly system: string;
  /** The id of the table of a closed collection. */
  readonly table?: string;
}

/** The error of a call after `close`. The call changed nothing, and a retry on the same object fails again. */
export class DatastoreClosedError extends Error {
  override readonly name = "DatastoreClosedError";
  readonly code = "DATASTORE_CLOSED";
  readonly retryable = false;
  /** The part that is closed. */
  readonly part: ClosedPart;
  readonly context: ClosedContext;

  constructor(part: ClosedPart, context: ClosedContext) {
    super(`The ${part} is closed`);
    this.part = part;
    this.context = context;
  }
}
