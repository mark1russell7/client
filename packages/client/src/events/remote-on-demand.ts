/**
 * The remote events of a client, with the subscriber (`remote.ts`) loaded on its first use
 * (`documentation/EVENTS.md`). A page that never subscribes loads no subscriber.
 *
 * The first call of `events.subscribe` does not wait for the load. It starts at once, and its
 * transport holds the items until the subscriber reads them. Thus the load loses no event, and the
 * publisher sees the subscription as early as without the load. After the load, each function calls
 * the subscriber directly.
 */

import type { ResponseItem } from "../client/types.js";
import type {
  EventItem,
  EventTransport,
  RemoteEvent,
  RemoteEventHandler,
  RemoteEventsOptions,
  StartedHooks,
  SubscribeInput,
  SubscribeOptions,
  Subscription,
} from "./remote.js";
import { SUBSCRIBE_METHOD, SubscriptionError, checkSubscribeOptions, nextSubscriptionId, topicList } from "./subscribe-options.js";

type Subscriber = typeof import("./remote.js");

let subscriber: Subscriber | undefined;
let loading: Promise<Subscriber> | undefined;

/** This function loads the subscriber one time. After a failed load, the next use tries again. */
function load(): Promise<Subscriber> {
  return (loading ??= import("./remote.js").then(
    (module) => (subscriber = module),
    (cause: unknown) => {
      loading = undefined;
      throw Object.assign(new SubscriptionError("UNAVAILABLE", "The code of the remote events did not load", true), { cause });
    },
  ));
}

/** A call of `events.subscribe` that started before the subscriber loaded. */
class StartedCall {
  readonly key: string | undefined;
  readonly clock: RemoteEventsOptions["clock"];
  /** The subscriptions that wait for the load with this call. */
  users = 0;
  private readonly stop = new AbortController();
  private readonly items: AsyncGenerator<ResponseItem<EventItem>, void, undefined>;
  private first: Promise<IteratorResult<ResponseItem<EventItem>, void>> | undefined;
  private claimed = false;

  constructor(transport: EventTransport, topics: readonly string[], options: RemoteEventsOptions, id: string, key: string | undefined) {
    this.key = key;
    this.clock = options.clock;
    const { signal } = this.stop;
    // In a generator, an error of `send()` itself is a failure of the first item too
    this.items = (async function* () {
      yield* transport.send<SubscribeInput, EventItem>({
        id: `${id}.1`,
        method: SUBSCRIBE_METHOD,
        payload: { topics: [...topics] },
        metadata: { ...options.metadata },
        signal,
      });
    })();
    this.first = this.items.next();
    // The subscriber reads the failure later: until then, it is not an unhandled rejection
    this.first.catch(() => undefined);
  }

  /** This function gives the items to the first shared subscription that asks. Its signal then stops the call. */
  claim(stop: AbortSignal): AsyncIterable<ResponseItem<EventItem>> | undefined {
    if (this.claimed) return undefined;
    this.claimed = true;
    stop.addEventListener("abort", () => this.stop.abort(), { once: true });
    return {
      [Symbol.asyncIterator]: () => ({
        next: () => {
          const next = this.first ?? this.items.next();
          this.first = undefined;
          return next;
        },
        return: () => this.items.return(),
      }),
    };
  }

  /** This function ends the wait of one subscription. After the last one, a call that no subscription claimed stops. */
  release(): void {
    if (--this.users > 0 || this.claimed) return;
    this.claimed = true;
    this.stop.abort();
    void this.items.return().catch(() => undefined);
  }
}

/** The calls that started and wait for the subscriber, for each transport. */
const waiting = new WeakMap<EventTransport, Set<StartedCall>>();

/** The key of a started call: subscriptions with the same key share it, as they share it after the load. */
function keyOf(topics: readonly string[], { metadata, resubscribe, maxAttempts, backoff }: RemoteEventsOptions): string | undefined {
  try {
    return JSON.stringify([[...new Set(topics)].sort(), metadata ?? {}, resubscribe !== false, String(maxAttempts), backoff]);
  } catch {
    // Metadata that is not JSON: the subscription is not shared
    return undefined;
  }
}

/** The wait of one subscription for the subscriber. */
interface Wait {
  /** The hooks that give the subscriber the started call. */
  readonly hooks: StartedHooks;
  /** This function ends the wait. It runs after each subscription with the same call joined or failed. */
  end(): void;
}

/** This function starts the call of a subscription, or joins a started call with the same key. */
function startCall(transport: EventTransport, topics: readonly string[], options: RemoteEventsOptions, id: string): Wait {
  // The subscriber gives an aborted subscription its end, with no call
  if (options.signal?.aborted) return { hooks: { id }, end: () => undefined };
  let calls = waiting.get(transport);
  if (!calls) waiting.set(transport, (calls = new Set()));
  const key = keyOf(topics, options);
  let call = key === undefined ? undefined : [...calls].find((started) => started.key === key && started.clock === options.clock);
  if (!call) calls.add((call = new StartedCall(transport, topics, options, id, key)));
  const started = call;
  started.users++;
  return {
    hooks: { id, claim: (stop) => started.claim(stop) },
    end: () => {
      calls.delete(started);
      started.release();
    },
  };
}

/**
 * The subscriber, when a subscription can use it at once. While other subscriptions of the transport
 * wait for the load, a new one waits behind them. Thus it joins their call, and it does not replace it.
 */
function ready(transport: EventTransport): Subscriber | undefined {
  return waiting.get(transport)?.size ? undefined : subscriber;
}

/** This function does the work of `subscribeRemote()`, and loads the subscriber on the first use. */
export function subscribeOnDemand<T>(transport: EventTransport, topics: string | readonly string[], handler: RemoteEventHandler<T>, options: SubscribeOptions): Subscription {
  const loaded = ready(transport);
  if (loaded) return loaded.subscribeRemote<T>(transport, topics, handler, options);
  const list = topicList(topics);
  checkSubscribeOptions(options);
  const id = nextSubscriptionId();
  const wait = startCall(transport, list, options, id);
  let subscription: Subscription | undefined;
  let ended = false;
  const confirmed = load().then(
    (module) => {
      const joined = module.subscribeRemote<T>(transport, list, handler, options, wait.hooks);
      // An unsubscribe of the wait runs after the other subscriptions joined, so it does not end their call
      queueMicrotask(() => {
        subscription = joined;
        if (ended) joined();
        wait.end();
      });
      return joined.ready;
    },
    (error: SubscriptionError) => {
      wait.end();
      if (!ended) options.onError?.(error);
      throw error;
    },
  );
  // A caller that does not wait for `ready` gets no unhandled rejection
  confirmed.catch(() => undefined);
  const leave = (): void => {
    ended = true;
    subscription?.();
  };
  return Object.assign(leave, { ready: confirmed, id });
}

/** This function does the work of `remoteEvents()`, and loads the subscriber on the first use. */
export function eventsOnDemand<T>(transport: EventTransport, topics: string | readonly string[], options: RemoteEventsOptions): AsyncIterable<RemoteEvent<T>> {
  const loaded = ready(transport);
  if (loaded) return loaded.remoteEvents<T>(transport, topics, options);
  const list = topicList(topics);
  checkSubscribeOptions(options);
  return {
    [Symbol.asyncIterator]: (): AsyncIterableIterator<RemoteEvent<T>> => {
      type Item = Promise<IteratorResult<RemoteEvent<T>>>;
      // The iterator of the subscriber, with the result of its first `next()`
      let source: Promise<{ readonly events: AsyncIterator<RemoteEvent<T>>; readonly first: Item }> | undefined;
      let stopped = false;
      const open = async (): Item => {
        const id = nextSubscriptionId();
        const wait = startCall(transport, list, options, id);
        source = load().then(
          (module) => {
            const events = module.remoteEvents<T>(transport, list, options, wait.hooks)[Symbol.asyncIterator]();
            // The first `next()` joins here, as `subscribeOnDemand()` does, before a wait ends
            const first = events.next();
            queueMicrotask(wait.end);
            return { events, first };
          },
          (error: unknown) => {
            wait.end();
            stopped = true;
            source = undefined;
            throw error;
          },
        );
        return (await source).first;
      };
      const stop = async (): Promise<void> => {
        stopped = true;
        await source?.then(({ events }) => events.return?.(), () => undefined);
      };
      const iterator: AsyncIterableIterator<RemoteEvent<T>> = {
        async next() {
          if (source) return (await source).events.next();
          return stopped ? { value: undefined, done: true } : open();
        },
        async return() {
          await stop();
          return { value: undefined, done: true };
        },
        async throw(error?: unknown) {
          await stop();
          throw error;
        },
        [Symbol.asyncIterator]: () => iterator,
      };
      return iterator;
    },
  };
}
