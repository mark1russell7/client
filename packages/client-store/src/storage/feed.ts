/**
 * The push feed of the remote changes of a `HybridStorage` (roadmap CLI-21, CLI-15).
 *
 * A `RemoteChangeFeed` pushes the deltas of the remote. When the `since` of a delta is the cursor
 * of the storage, the storage applies the delta without a read. A gap, a lost event or a new
 * subscription makes the storage read the changes since its cursor. Thus the feed replaces most
 * of the periodic pulls, and the pulls stay correct when the feed loses an event.
 *
 * `EventsChangeFeed` is the feed of the change events of the core collection procedures: the topic
 * `collections.<name>` of `events.subscribe` (`documentation/EVENTS.md`). By default, an event has
 * only the ids and the versions: the feed gives it as a hint, and the storage reads the values
 * with a pull, through the checks of a read. The file imports no module of Node, so it runs in a
 * browser.
 */

import type { StorageChanges } from "@procedures/collections";
import {
  collectionChangeTopic,
  subscribeRemote,
  type RemoteEvent,
  type SubscribeOptions,
  type Subscription,
  type SubscriptionError,
} from "@procedures/client/browser";
import type { EventTransport } from "@procedures/client/events";

/**
 * A delta of the remote that a feed pushes: the changes between two versions of the remote. The
 * changes have the form of `getChangesSince()`.
 */
export interface RemoteChanges<T> extends StorageChanges<T> {
  /**
   * The version of the remote before the changes. A storage applies the delta without a read only
   * when this version is its cursor. Without it, the storage reads the changes.
   */
  readonly since?: string | undefined;
  /** The origin of the writes of the delta, when one origin made all of them. */
  readonly origin?: string | undefined;
  /** The version of each changed item, when the publisher knows it (roadmap CLI-77). */
  readonly versions?: ReadonlyArray<{ readonly id: string; readonly version: string }> | undefined;
  /**
   * The other fields of the change event of the delta, for example a `traceparent`.
   * `RemoteChangeHint.extra` gives the rules.
   */
  readonly extra?: Readonly<Record<string, unknown>> | undefined;
}

/**
 * A hint of the remote (roadmap CLI-15): the ids that changed between two versions, without their
 * values. A value reaches a subscriber only through a read, with the checks of a read.
 */
export interface RemoteChangeHint {
  /** The version of the remote before the changes, or undefined when the chain of versions starts. */
  readonly since?: string | undefined;
  /** The version of the remote after the changes, or undefined for a remote without a change log. */
  readonly version?: string | undefined;
  /** The ids of the items that changed: the listener reads their values. */
  readonly changed: readonly string[];
  /** The ids that were deleted. A delete needs no value. */
  readonly deleted: readonly string[];
  /** The origin of the writes, when one origin made all of them. */
  readonly origin?: string | undefined;
  /** The version of each changed item, when the publisher knows it (roadmap CLI-77). */
  readonly versions?: ReadonlyArray<{ readonly id: string; readonly version: string }> | undefined;
  /**
   * True: the publisher cannot tell what changed (roadmap CLI-77). The listener reads the remote in
   * full: `HybridStorage` does a full pull.
   */
  readonly reset?: boolean | undefined;
  /**
   * The other fields of the change event, for example the `traceparent` of a trace.
   *
   * - It has each field that the feed does not read, with its value from the wire.
   * - The fields that the feed reads stay out: `since`, `version`, `changed`, `deleted`, `values`,
   *   `withheld`, `origin`, `versions` and `reset`. Thus a hint never has a value of an item.
   * - A field without a value stays out. An event without other fields gives no `extra`.
   */
  readonly extra?: Readonly<Record<string, unknown>> | undefined;
}

/** The functions that get the pushes of a feed. */
export interface RemoteChangeListener<T> {
  /** This function gets a delta of the remote with its values. The listener applies it, or reads the changes. */
  onChanges(changes: RemoteChanges<T>): void;
  /**
   * This function gets a hint without values. The listener reads the changes, or applies the
   * deletes when no value changed. Without it, a hint goes to `onGap()`.
   */
  onHint?(hint: RemoteChangeHint): void;
  /**
   * This function tells that the feed can have lost changes: a gap of the events, a lost event, or
   * a new subscription. The listener reads the changes since its cursor.
   */
  onGap(): void;
  /** This function gets the error that stops the feed. The listener then reads the changes only with its pulls. */
  onError?(error: unknown): void;
}

/** A push feed of the changes of a remote storage (roadmap CLI-21). */
export interface RemoteChangeFeed<T> {
  /**
   * This method starts to push the changes to a listener. Each new subscription calls `onGap()`
   * when it starts, so the listener reads the changes that came before it.
   *
   * @returns The function that stops the pushes. A second use of it does nothing.
   */
  subscribe(listener: RemoteChangeListener<T>): () => void;
}

/**
 * An object that subscribes to the topics of the event bus of a server: a `Client`, or a
 * `WebSocketTransport` of `@procedures/client`.
 */
export interface EventSubscriber {
  subscribe<E = unknown>(
    topics: string | readonly string[],
    handler: (data: E, event: RemoteEvent<E>) => void | Promise<void>,
    options?: SubscribeOptions,
  ): Subscription;
}

/** The source of the events of an `EventsChangeFeed`: an `EventSubscriber`, or a transport. */
export type ChangeEventSource = EventSubscriber | EventTransport;

/** The options of an `EventsChangeFeed`. */
export interface EventsChangeFeedOptions {
  /** The collection of the core collection procedures. The topic is `collections.<collection>`. */
  collection?: string | undefined;
  /** The topic of the change events, for example with a partition. It comes before `collection`. */
  topic?: string | undefined;
  /**
   * The options of the subscription: the resubscribe rules, the backoff, the clock and the
   * metadata of the call. The feed gives `onSubscribed` and `onError` itself.
   * @default `{ maxAttempts: Infinity }`: the feed resubscribes until it stops
   */
  subscription?: Omit<SubscribeOptions, "onSubscribed" | "onError"> | undefined;
  /** This function gets the error that ends the subscription, for example `TOPIC_NOT_FOUND`. */
  onError?: ((error: SubscriptionError) => void) | undefined;
}

/** True for a source with `subscribe()`: it subscribes itself. */
function isSubscriber(source: ChangeEventSource): source is EventSubscriber {
  return typeof (source as Partial<EventSubscriber>).subscribe === "function";
}

/** True for a string, or for no value. */
const optionalString = (value: unknown): value is string | undefined => value === undefined || typeof value === "string";

/** True for a list of ids. */
const isIds = (value: unknown): value is string[] => Array.isArray(value) && value.every((id) => typeof id === "string");

/** The fields of a change event that the feed reads. The other fields go to `extra`. */
const EVENT_FIELDS: ReadonlySet<string> = new Set(["since", "version", "changed", "deleted", "values", "withheld", "origin", "versions", "reset"]);

/** True for a list of `{ id, version }`, or for no value. */
const optionalVersions = (value: unknown): value is Array<{ id: string; version: string }> | undefined =>
  value === undefined || (Array.isArray(value) && value.every((entry: { id?: unknown; version?: unknown } | null) => typeof entry === "object" && entry !== null && typeof entry.id === "string" && typeof entry.version === "string"));

/**
 * The other fields of an event, or undefined for an event without them. A field without a value
 * stays out. `Object.fromEntries()` makes each field an own field, also a field `__proto__`. An
 * event without other fields makes no array.
 */
function extraOf(event: object): Readonly<Record<string, unknown>> | undefined {
  let fields: Array<[string, unknown]> | undefined;
  for (const key in event) {
    if (EVENT_FIELDS.has(key) || !Object.hasOwn(event, key)) continue;
    const value = (event as Record<string, unknown>)[key];
    if (value !== undefined) (fields ??= []).push([key, value]);
  }
  return fields && Object.fromEntries(fields);
}

/**
 * The delta or the hint of a change event of the collection procedures, or undefined for an
 * event of another form. The event comes over the wire: the function examines each field.
 *
 * - An event with `since`, `version` and a value for each changed id is a delta: `changes`.
 * - Each other event is a hint: an event without values, an event with withheld values (the
 *   filter of the host refused them), or a hint of a storage without a change log.
 * - The other fields of the event go to `extra` of the delta or of the hint.
 */
function eventOf<T>(data: unknown): { readonly changes: RemoteChanges<T> } | { readonly hint: RemoteChangeHint } | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const event = data as { since?: unknown; version?: unknown; changed?: unknown; deleted?: unknown; values?: unknown; withheld?: unknown; origin?: unknown; versions?: unknown; reset?: unknown };
  const { since, version, origin, versions, reset } = event;
  if (!optionalString(since) || !optionalString(version) || !optionalString(origin)) return undefined;
  if (!optionalVersions(versions) || (reset !== undefined && typeof reset !== "boolean")) return undefined;
  if (!isIds(event.changed) || !isIds(event.deleted) || (event.withheld !== undefined && !isIds(event.withheld))) return undefined;
  let values: Array<[string, T]> | undefined;
  if (event.values !== undefined) {
    if (!Array.isArray(event.values)) return undefined;
    values = [];
    for (const value of event.values as unknown[]) {
      const entry = value as { id?: unknown; value?: unknown } | null;
      if (typeof entry !== "object" || entry === null || typeof entry.id !== "string" || !("value" in entry)) return undefined;
      values.push([entry.id, entry.value as T]);
    }
  }
  const extra = extraOf(event);
  const others = { ...(origin !== undefined && { origin }), ...(versions !== undefined && { versions: versions.map(({ id, version }) => ({ id, version })) }), ...(extra !== undefined && { extra }) };
  const valued = new Set(values?.map(([id]) => id));
  const withheld = (event.withheld as string[] | undefined) ?? [];
  const complete = values !== undefined && withheld.length === 0 && (event.changed as string[]).every((id) => valued.has(id));
  // A reset is always a hint: the listener reads the remote in full
  if (since !== undefined && version !== undefined && complete && reset !== true) {
    return { changes: { since, version, full: false, changed: values!, deleted: event.deleted as string[], ...others } };
  }
  return {
    hint: {
      ...(since !== undefined && { since }),
      ...(version !== undefined && { version }),
      changed: event.changed as string[],
      deleted: event.deleted as string[],
      ...others,
      ...(reset === true && { reset: true }),
    },
  };
}

/**
 * The push feed of the change events of the core collection procedures (roadmap CLI-15). It
 * subscribes to the topic `collections.<name>` with `events.subscribe`. The delivery of the events
 * is at most once, so the feed treats them as hints:
 *
 * - An event without values (the default of the procedures) or with withheld values goes to
 *   `onHint()`. The storage reads the values with a pull, so each value passes the checks of a
 *   read. A hint with only deletes applies without a pull when `since` is the cursor.
 * - An event with the values of each changed id (the option `values` of the procedures) goes to
 *   `onChanges()`. The storage applies it without a read when `since` is its cursor.
 * - A gap of the numbers of the events, a lost event (`dropped`), an event of another form, and
 *   each confirmation of the subscription (the first one and each resubscribe) call `onGap()`.
 * - The error that ends the subscription goes to `onError` of the options and of the listener.
 * - The other fields of an event, for example a `traceparent`, go to `extra` of the hint or of the
 *   delta. `versions` goes to the field of the hint or of the delta.
 * - An event with `reset: true` is a hint with `reset`: `HybridStorage` does a full pull.
 *
 * @example
 * ```typescript
 * const users = new HybridStorage(new ApiStorage(client, { collection: "users" }), {
 *   versionOf: (user) => user.rev,
 *   feed: new EventsChangeFeed(client, { collection: "users" }),
 * });
 * ```
 */
export class EventsChangeFeed<T> implements RemoteChangeFeed<T> {
  /** The topic of the change events. */
  readonly topic: string;
  private readonly source: ChangeEventSource;
  private readonly subscription: Omit<SubscribeOptions, "onSubscribed" | "onError">;
  private readonly onError: ((error: SubscriptionError) => void) | undefined;

  /**
   * @param source - A `Client` or a `WebSocketTransport`, or another transport of the client
   * @param options - The collection or the topic, and the options of the subscription
   */
  constructor(source: ChangeEventSource, options: EventsChangeFeedOptions) {
    const topic = options.topic ?? (options.collection !== undefined ? collectionChangeTopic(options.collection) : undefined);
    if (topic === undefined || topic === "") throw new TypeError("EventsChangeFeed needs a collection or a topic");
    this.topic = topic;
    this.source = source;
    this.subscription = { maxAttempts: Number.POSITIVE_INFINITY, ...options.subscription };
    this.onError = options.onError;
  }

  subscribe(listener: RemoteChangeListener<T>): () => void {
    /** The number of the next event: a resubscribe starts again at 1 */
    let next = 1;
    let stopped = false;
    const handler = (data: unknown, event: RemoteEvent<unknown>): void => {
      if (stopped) return;
      const lost = event.dropped > 0 || event.seq !== next;
      next = event.seq + 1;
      if (lost) listener.onGap();
      const parsed = eventOf<T>(data);
      if (parsed === undefined) listener.onGap();
      else if ("changes" in parsed) listener.onChanges(parsed.changes);
      // A hint: the listener reads the values with a read of its own
      else if (listener.onHint) listener.onHint(parsed.hint);
      else listener.onGap();
    };
    const options: SubscribeOptions = {
      ...this.subscription,
      onSubscribed: () => {
        if (stopped) return;
        next = 1;
        listener.onGap();
      },
      onError: (error) => {
        if (stopped) return;
        // The storage first: an error of the function of the application does not hide the end of the feed from it
        try {
          listener.onError?.(error);
        } finally {
          this.onError?.(error);
        }
      },
    };
    const unsubscribe = isSubscriber(this.source)
      ? this.source.subscribe<unknown>(this.topic, handler, options)
      : subscribeRemote<unknown>(this.source, this.topic, handler, options);
    return () => {
      if (stopped) return;
      stopped = true;
      unsubscribe();
    };
  }
}
