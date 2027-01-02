/**
 * A browser in memory for the tests of the tabs: its lock manager, its broadcast channels and its IndexedDB. A test can
 * hold the locks, lose a message and kill a tab. It can also do what the browser itself does to a page: take the lock
 * away (`steal`), stop the page for some time (`suspend`) and close the connections of IndexedDB (`closeConnections`).
 */

import { forceCloseDatabase, IDBFactory } from "fake-indexeddb";
import type { TabChannelFactory, TabChannelLike, TabLockManagerLike } from "../src/storage/tab-coordinator.js";

/** A lock request of a tab that waits for the lock or holds it. */
interface LockRequest {
  readonly tab: FakeTab;
  readonly callback: (lock: unknown) => Promise<void>;
  readonly resolve: (value: unknown) => void;
  readonly reject: (error: unknown) => void;
}

/**
 * A browser in memory: the exclusive locks of the Web Locks API, the broadcast channels, and one
 * IndexedDB for all its tabs. A channel delivers each message to the other channels of its name in
 * a later task, as a structured clone, in the order of the messages.
 */
export class FakeBrowser {
  readonly indexedDB = new IDBFactory();
  /** Each message that a tab sent, in its order, and the name of its channel at the same index */
  readonly sent: Array<{
    type?: string;
    from?: string;
    to?: string;
    seq?: number;
    collection?: string;
    request?: number;
    part?: number;
    parts?: number;
    entries?: unknown[];
  }> = [];
  readonly via: string[] = [];
  /** A message for which this function gives true goes to no tab: a lost message, or a tab that ignores it */
  drop: ((message: FakeBrowser["sent"][number]) => boolean) | undefined;
  /** The messages on their way while a test holds them. `deliverHeld()` gives them in their order. */
  held: (() => void)[] | undefined;
  /** True: the lock manager grants no lock until `resume()` */
  paused = false;
  /** The tabs that opened in this browser */
  readonly tabs: FakeTab[] = [];
  private readonly channels = new Map<string, Set<FakeChannel>>();
  private readonly holders = new Map<string, LockRequest>();
  private readonly queues = new Map<string, LockRequest[]>();

  join(channel: FakeChannel): void {
    const members = this.channels.get(channel.name) ?? new Set<FakeChannel>();
    members.add(channel);
    this.channels.set(channel.name, members);
  }

  leave(channel: FakeChannel): void {
    this.channels.get(channel.name)?.delete(channel);
  }

  deliver(sender: FakeChannel, message: unknown): void {
    const data = structuredClone(message);
    this.sent.push(data as FakeBrowser["sent"][number]);
    this.via.push(sender.name);
    if (this.drop?.(data as FakeBrowser["sent"][number])) return;
    for (const other of this.channels.get(sender.name) ?? []) {
      if (other === sender) continue;
      const give = (): void => other.receive(structuredClone(data));
      if (this.held) this.held.push(give);
      else setTimeout(give, 0);
    }
  }

  /** This method delivers each message that waits, in the order of the messages. Then the channels work as before. */
  deliverHeld(): void {
    for (const give of (this.held ?? []).splice(0)) give();
    this.held = undefined;
  }

  request(tab: FakeTab, name: string, options: { readonly signal?: unknown }, callback: (lock: unknown) => Promise<void>): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const signal = options.signal as AbortSignal | undefined;
      if (signal?.aborted) {
        reject(new DOMException("The request was aborted", "AbortError"));
        return;
      }
      const request: LockRequest = { tab, callback, resolve, reject };
      const queue = this.queues.get(name) ?? [];
      this.queues.set(name, queue);
      queue.push(request);
      signal?.addEventListener("abort", () => {
        const at = queue.indexOf(request);
        // A lock that the tab holds stays: an abort after the grant does nothing
        if (at < 0) return;
        queue.splice(at, 1);
        reject(new DOMException("The request was aborted", "AbortError"));
      });
      queueMicrotask(() => this.grant(name));
    });
  }

  /** This method grants the lock again after `paused`. */
  resume(): void {
    this.paused = false;
    for (const name of this.queues.keys()) this.grant(name);
  }

  /** The tab that holds the lock of a name. */
  holder(name: string): FakeTab | undefined {
    return this.holders.get(name)?.tab;
  }

  /**
   * The browser takes the lock of a name from its holder, as the option `steal` of the Web Locks API does: the request of
   * the holder rejects with an `AbortError`, and the next request gets the lock. The code of the old holder runs on.
   */
  steal(name: string): void {
    const request = this.holders.get(name);
    if (!request) throw new Error(`No tab holds the lock ${name}`);
    request.reject(new DOMException("The lock was stolen", "AbortError"));
    this.release(name, request);
  }

  /**
   * The browser closes the connections of IndexedDB, as at a delete of the data of the site: each connection gets the
   * event `close`. Only the connections that the tabs opened through `FakeTab.indexedDB` close.
   */
  closeConnections(): void {
    for (const tab of this.tabs) {
      for (const connection of tab.connections.splice(0)) forceCloseDatabase(connection as never);
    }
  }

  /**
   * A tab dies: the browser releases its lock and drops its requests, and its channels get and send nothing. Its
   * connections of `FakeTab.indexedDB` close.
   */
  kill(tab: FakeTab): void {
    for (const connection of tab.connections.splice(0)) connection.close();
    for (const [name, holder] of [...this.holders]) if (holder.tab === tab) this.release(name, holder);
    for (const queue of this.queues.values()) {
      for (let at = queue.length - 1; at >= 0; at--) if (queue[at]!.tab === tab) queue.splice(at, 1);
    }
    for (const channel of tab.channels) this.leave(channel);
  }

  private grant(name: string): void {
    if (this.paused || this.holders.has(name)) return;
    const request = this.queues.get(name)?.shift();
    if (!request) return;
    this.holders.set(name, request);
    void Promise.resolve()
      .then(() => request.callback({ name }))
      .then(request.resolve, request.reject)
      .finally(() => this.release(name, request));
  }

  private release(name: string, request: LockRequest): void {
    if (this.holders.get(name) !== request) return;
    this.holders.delete(name);
    this.grant(name);
  }
}

/** An open of a database. */
interface OpenRequest {
  readonly result: { close(): void };
  addEventListener(type: "success", listener: (event: { stopImmediatePropagation(): void }) => void): void;
}

/** A tab of the browser: its lock manager, its channel factory and its IndexedDB. */
export class FakeTab {
  readonly browser: FakeBrowser;

  dead = false;
  /** True: the browser stopped the page. Its channels get no message until `wake()`. */
  suspended = false;
  /** The number of the lock requests of the tab */
  requests = 0;
  readonly channels: FakeChannel[] = [];
  /** The open connections of `indexedDB` */
  readonly connections: { close(): void }[] = [];
  readonly locks: TabLockManagerLike;
  readonly channel: TabChannelFactory;
  /** The IndexedDB of the browser for this tab. After the death of the tab, an open never answers. */
  readonly indexedDB: InstanceType<typeof IDBFactory>;
  /** The messages for a tab that is suspended */
  private waiting: (() => void)[] = [];

  constructor(browser: FakeBrowser) {
    this.browser = browser;
    browser.tabs.push(this);
    this.indexedDB = new Proxy(browser.indexedDB, {
      get: (factory, property) => {
        const value: unknown = Reflect.get(factory, property, factory);
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          // A request without an answer
          if (this.dead) return new EventTarget();
          const request: unknown = (value as (...a: unknown[]) => unknown).apply(factory, args);
          if (property === "open") this.keep(request as OpenRequest);
          return request;
        };
      },
    });
    this.locks = {
      request: (name, options, callback) => {
        this.requests++;
        return this.browser.request(this, name, options, callback);
      },
    };
    this.channel = (name) => {
      const channel = new FakeChannel(name, this);
      this.channels.push(channel);
      return channel;
    };
  }

  kill(): void {
    this.dead = true;
    this.waiting = [];
    this.browser.kill(this);
  }

  /** The browser stops the page, and the tab keeps its locks. The messages wait. The timers of the test run on. */
  suspend(): void {
    this.suspended = true;
  }

  /** The page runs again and gets each message that waited, in the order of the messages. */
  wake(): void {
    this.suspended = false;
    for (const give of this.waiting.splice(0)) give();
  }

  /** This method gives a message to the code of the tab: now, after `wake()`, or never to a dead tab. */
  run(give: () => void): void {
    if (this.dead) return;
    if (this.suspended) this.waiting.push(give);
    else give();
  }

  /**
   * An object of the tab, for example its view of the server. After the death of the tab, a call never starts, and an
   * answer never comes. `target` gives the object for each call.
   */
  whileAlive<S extends object>(target: () => S): S {
    const never = new Promise<never>(() => undefined);
    return new Proxy(target(), {
      get: (_, property) => {
        const object = target();
        const value: unknown = Reflect.get(object, property, object);
        if (typeof value !== "function") return value;
        return (...args: unknown[]) => {
          if (this.dead) return never;
          const result = (value as (...a: unknown[]) => unknown).apply(object, args);
          if (!(result instanceof Promise)) return result;
          return result.then(
            (answer: unknown) => (this.dead ? never : answer),
            (error: unknown) => (this.dead ? never : Promise.reject(error as Error)),
          );
        };
      },
    });
  }

  /** This method keeps the connection of an open, so the browser can close it. */
  private keep(request: OpenRequest): void {
    request.addEventListener("success", (event) => {
      if (!this.dead) {
        this.connections.push(request.result);
        return;
      }
      request.result.close();
      event.stopImmediatePropagation();
    });
  }
}

export class FakeChannel implements TabChannelLike {
  readonly name: string;
  readonly tab: FakeTab;

  onmessage: ((event: { data: unknown }) => void) | null = null;
  closed = false;

  constructor(
    name: string,
    tab: FakeTab,
  ) {
    this.name = name;
    this.tab = tab;
    tab.browser.join(this);
  }

  postMessage(message: unknown): void {
    // A closed BroadcastChannel throws InvalidStateError
    if (this.closed) throw new Error("The channel is closed");
    if (!this.tab.dead) this.tab.browser.deliver(this, message);
  }

  receive(data: unknown): void {
    this.tab.run(() => {
      if (!this.closed) this.onmessage?.({ data });
    });
  }

  close(): void {
    this.closed = true;
    this.tab.browser.leave(this);
  }
}
