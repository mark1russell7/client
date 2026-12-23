/**
 * A browser in memory for the tests of the tabs: its lock manager, its broadcast channels and its IndexedDB. A test can
 * hold the locks, lose a message and kill a tab.
 */

import { IDBFactory } from "fake-indexeddb";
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

  /** A tab dies: the browser releases its lock and drops its requests, and its channels get and send nothing. */
  kill(tab: FakeTab): void {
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

/** A tab of the browser: its lock manager and its channel factory. */
export class FakeTab {
  readonly browser: FakeBrowser;

  dead = false;
  /** The number of the lock requests of the tab */
  requests = 0;
  readonly channels: FakeChannel[] = [];
  readonly locks: TabLockManagerLike;
  readonly channel: TabChannelFactory;

  constructor(browser: FakeBrowser) {
    this.browser = browser;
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
    this.browser.kill(this);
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
    if (!this.closed && !this.tab.dead) this.onmessage?.({ data });
  }

  close(): void {
    this.closed = true;
    this.tab.browser.leave(this);
  }
}
