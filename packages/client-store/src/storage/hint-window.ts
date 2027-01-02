/**
 * A push feed with at most one hint in each window of time.
 *
 * Each hint without values makes a `HybridStorage` pull. A collection that changes many times each
 * second, for example the cursors of the users of a page, thus makes many pulls. `joinHints()`
 * joins the hints of a window into one hint, so the pulls have a fixed highest rate.
 *
 * The file imports no module of Node, so it runs in a browser.
 */

import { realClock, toMs, type Clock, type Duration } from "@procedures/client/browser";
import type { RemoteChangeFeed, RemoteChangeHint } from "./feed.js";

/** The options of `joinHints()`. */
export interface JoinHintsOptions {
  /** The shortest time between two hints, for example `ms(120)`. A window of 0 gives the feed back. */
  readonly window: Duration;
  /**
   * The clock of the window. A test gives `fakeClock` of `@mark1russell7/service/testing`.
   * @default the clock of the platform (`realClock` of `@procedures/client`)
   */
  readonly clock?: Clock | undefined;
}

/**
 * This function gives one hint for two hints in sequence.
 *
 * - The ids of both hints are in the result. The later hint decides for an id that is in both.
 * - `since` comes from the first hint and `version` from the second hint. When the second hint does
 *   not start at the version of the first hint, a hint between them is lost. Then the result has no
 *   `since`, so the listener reads the changes and loses no change.
 * - The result has `reset` when one of the hints has it, and an `origin` when both have the same one.
 * - `extra` comes from the later hint that has it.
 *
 * @param first - The earlier hint
 * @param second - The later hint
 */
export function joinedHint(first: RemoteChangeHint, second: RemoteChangeHint): RemoteChangeHint {
  const changed = new Set(first.changed);
  const deleted = new Set(first.deleted);
  for (const id of second.deleted) {
    changed.delete(id);
    deleted.add(id);
  }
  for (const id of second.changed) {
    deleted.delete(id);
    changed.add(id);
  }
  const versions = new Map<string, string>();
  for (const { id, version } of [...(first.versions ?? []), ...(second.versions ?? [])]) versions.set(id, version);
  // A later change without a version makes the earlier version of the id old
  const later = new Set(second.versions?.map(({ id }) => id));
  for (const id of second.changed) if (!later.has(id)) versions.delete(id);
  const known = [...versions].filter(([id]) => changed.has(id)).map(([id, version]) => ({ id, version }));
  const follows = first.version !== undefined && first.version === second.since;
  const extra = second.extra ?? first.extra;
  return {
    ...(follows && first.since !== undefined && { since: first.since }),
    ...(second.version !== undefined && { version: second.version }),
    changed: [...changed],
    deleted: [...deleted],
    ...(first.origin !== undefined && first.origin === second.origin && { origin: first.origin }),
    ...(known.length > 0 && { versions: known }),
    ...((first.reset === true || second.reset === true) && { reset: true }),
    ...(extra !== undefined && { extra }),
  };
}

/**
 * This function gives a feed with at most one hint in each window. The first hint goes at once. The
 * hints of the window join into one hint, and that hint goes at the end of the window.
 *
 * - A delta with values first gives the joined hint, so the order of the changes stays. That hint comes before the end
 *   of its window, and it starts a new window.
 * - A gap drops the joined hint, because the listener then reads all the changes.
 * - An error first gives the joined hint, because no later event of the feed repeats it.
 * - A listener without `onHint` gets the feed with no window.
 *
 * @param feed - The feed that gives the hints
 * @param options - The window and its clock
 *
 * @example
 * ```typescript
 * const cursors = new HybridStorage(new ApiStorage(client, { collection: "cursors" }), {
 *   feed: joinHints(new EventsChangeFeed(client, { collection: "cursors" }), { window: ms(120) }),
 * });
 * ```
 */
export function joinHints<T>(feed: RemoteChangeFeed<T>, options: JoinHintsOptions): RemoteChangeFeed<T> {
  const window = toMs(options.window, "window");
  if (window === 0) return feed;
  const clock = options.clock ?? realClock;
  return {
    subscribe(listener) {
      const send = listener.onHint?.bind(listener);
      if (send === undefined) return feed.subscribe(listener);
      let cancel: (() => void) | undefined;
      let pending: RemoteChangeHint | undefined;
      /** Takes the joined hint and stops the window. */
      const take = (): RemoteChangeHint | undefined => {
        cancel?.();
        cancel = undefined;
        const hint = pending;
        pending = undefined;
        return hint;
      };
      /** Starts a window with a hint. */
      const start = (hint: RemoteChangeHint): void => {
        cancel = clock.after(window, () => {
          const next = take();
          if (next !== undefined) start(next);
        });
        send(hint);
      };
      /** This function gives the joined hint before a delta. Without one, the window goes on. */
      const flush = (): void => {
        if (pending === undefined) return;
        const hint = take();
        if (hint !== undefined) start(hint);
      };
      const stop = feed.subscribe({
        onChanges: (changes) => {
          flush();
          listener.onChanges(changes);
        },
        onHint: (hint) => {
          if (cancel === undefined) start(hint);
          else pending = pending === undefined ? hint : joinedHint(pending, hint);
        },
        onGap: () => {
          take();
          listener.onGap();
        },
        onError: (error) => {
          const hint = take();
          if (hint !== undefined) send(hint);
          listener.onError?.(error);
        },
      });
      return () => {
        take();
        stop();
      };
    },
  };
}
