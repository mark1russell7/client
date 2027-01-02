/**
 * `@procedures/peer/page-follow`: a page keeps an event stream open. After a cut, it opens the stream again from the last cursor.
 *
 * It takes each stream with items `change`, `caught-up` and `beat`, and it knows no transport. For the log of
 * `@procedures/eventlog`, use `followLog` of that package.
 *
 * - `start()` opens the stream. Each item `change` goes to `change` and moves the cursor. The item `caught-up` tells that the
 *   stream is live: `live(true)`. The page can then stop its poll.
 * - A stream that ends with no error opens again at once from its cursor, with the reason `renew`.
 * - A stream that fails calls `live(false)`, so the page polls again. After a wait, the stream opens again from its cursor, with
 *   the reason `drop`. The wait is 1 s, then twice the wait at each failure, to 30 s at most, with a random part. A live stream
 *   sets the wait back to 1 s. Each such open counts as one reconnect.
 * - A refusal (`refused`) stops the helper. The page then keeps its poll.
 * - The item `reset` tells that the server does not know the cursor. The helper drops its cursor, or takes the cursor of that item, and
 *   calls `reset`. The page then takes a new snapshot.
 * - Each item sets the time `heardAt`. A live stream with no item for `silentMs` counts as a cut: the helper closes it and opens it
 *   again. Thus a link that died with no error does not keep the page on old data. The server sends a beat in that time.
 * - `stop()` closes the stream. A later `start()` opens it again from its cursor.
 * - `state()` gives the count of the reconnects, the cursor and the lag of the last item. The page records them as its metrics.
 *
 * A page with no bundler can take the source of `createPageFollow` as text. Thus the function uses nothing from outside its body.
 */

/** The reason of an open of the stream. */
export type PageFollowReason = "first" | "renew" | "drop";

/** One item of the stream. `change`, `caught-up`, `beat` and `reset` are its kinds. A page gives a type with its own fields to `createPageFollow`. */
export interface PageFollowItem {
  readonly kind: string;
  readonly cursor?: string;
  readonly epoch?: string;
  readonly seq?: number;
  /** @deprecated It is a field of one application. Give a type of your own to `createPageFollow`. This field goes away in 0.79.0. */
  readonly artifact?: number;
  readonly at?: number;
}

/** A controller of one open stream: a page gives an `AbortController`. */
export interface PageFollowAbort {
  readonly signal: unknown;
  abort(): void;
}

/** The parts of the page that the helper uses. */
export interface PageFollowOptions<Item extends PageFollowItem = PageFollowItem> {
  /** This function opens one stream. It resolves when the stream ends, and rejects when it fails. */
  open(input: { readonly cursor?: string; readonly reason: PageFollowReason }, onItem: (item: unknown) => void, signal: unknown): Promise<void>;
  /** This function gets each item `change`. */
  change(item: Item): void;
  /** This function gets each item `reset`: the server does not know the cursor, so the page takes a new snapshot. */
  reset?(item: Item): void;
  /** This function gets the state of the stream: true after `caught-up`, false after a failure. */
  live(on: boolean): void;
  /** This function tells if an error is a refusal, which stops the helper. */
  refused(error: unknown): boolean;
  setTimeout(handler: () => void, ms: number): unknown;
  /** The wall time of the page, in ms from the epoch. */
  now(): number;
  /** A new controller for each open. */
  abort(): PageFollowAbort;
  /** A number from 0 to 1 for the random part of a wait. The default is `Math.random`. */
  random?(): number;
  /** The first wait after a failure, in ms. The default is 1000. */
  firstWaitMs?: number;
  /** The longest wait after a failure, in ms. The default is 30000. */
  maxWaitMs?: number;
  /** The longest time of a live stream with no line, in ms. The default is 15000: three beats of 5 seconds. */
  silentMs?: number;
}

/** The state of the helper. */
export interface PageFollowState {
  readonly live: boolean;
  readonly stopped: boolean;
  readonly refused: boolean;
  readonly cursor: string | undefined;
  readonly opens: number;
  readonly reconnects: number;
  readonly lagMs: number | null;
  /** The wall time of the last line of the stream, or null before the first line. */
  readonly heardAt: number | null;
}

/** The helper of one page. */
export interface PageFollow {
  start(): void;
  stop(): void;
  state(): PageFollowState;
}

/** This function makes the follow helper of one page. */
export function createPageFollow<Item extends PageFollowItem = PageFollowItem>(options: PageFollowOptions<Item>): PageFollow {
  const firstWait = options.firstWaitMs ?? 1000;
  const maxWait = options.maxWaitMs ?? 30000;
  const random = options.random ?? Math.random;
  const silentMs = options.silentMs ?? 15000;
  let heardAt: number | null = null;
  let cursor: string | undefined;
  let live = false;
  let running = false;
  let refused = false;
  let opens = 0;
  let reconnects = 0;
  let lagMs: number | null = null;
  let failures = 0;
  // Each open has a generation. A late item or end of an old open changes nothing.
  let generation = 0;
  let current: PageFollowAbort | null = null;
  let reason: "first" | "renew" | "drop" = "first";

  const setLive = (on: boolean): void => {
    if (live === on) return;
    live = on;
    // A live stream ends the count of a drop, so a later stop and start is a renew.
    if (on) reason = "renew";
    options.live(on);
  };

  // An `open` that throws directly is a stream that fails, so the helper waits and opens it again.
  const source: Pick<PageFollowOptions, "open"> = {
    open: (input, onItem, signal) => new Promise<void>((resolve) => resolve(options.open(input, onItem, signal))),
  };

  const take = (gen: number, raw: unknown): void => {
    if (gen !== generation || raw === null || typeof raw !== "object") return;
    const item = raw as Item;
    heardAt = options.now();
    if (item.kind === "reset") {
      cursor = typeof item.cursor === "string" ? item.cursor : undefined;
      options.reset?.(item);
      return;
    }
    if (typeof item.cursor === "string") cursor = item.cursor;
    if (item.kind === "caught-up") {
      failures = 0;
      setLive(true);
      return;
    }
    if (item.kind !== "change") return;
    if (typeof item.at === "number") lagMs = Math.max(0, options.now() - item.at);
    options.change(item);
  };

  const open = (): void => {
    if (!running || refused) return;
    generation += 1;
    const gen = generation;
    const control = options.abort();
    current = control;
    opens += 1;
    if (reason === "drop") reconnects += 1;
    let items = 0;
    // The watch of the silence of this open: a live stream with no line for `silentMs` is a cut.
    const watch = (): void => {
      if (gen !== generation || !running) return;
      if (live && heardAt !== null && options.now() - heardAt >= silentMs) {
        control.abort();
        failed(gen, null);
        return;
      }
      options.setTimeout(watch, silentMs / 3);
    };
    options.setTimeout(watch, silentMs / 3);
    const input = cursor === undefined ? { reason } : { cursor, reason };
    source
      .open(input, (raw) => {
        items += 1;
        take(gen, raw);
      }, control.signal)
      .then(
        () => {
          if (gen !== generation || !running) return;
          // An end with no item is a fault of the server, not a renew: wait as after a failure, so the page makes no loop of opens.
          if (items === 0) return failed(gen, null);
          reason = "renew";
          open();
        },
        (error: unknown) => failed(gen, error),
      );
  };

  // The open whose failure the helper took. A watch that closes a silent stream also gets the error of that close: it counts one time.
  let failedGen = 0;
  const failed = (gen: number, error: unknown): void => {
    if (gen !== generation || !running || gen === failedGen) return;
    failedGen = gen;
    current = null;
    setLive(false);
    if (error !== null && options.refused(error)) {
      refused = true;
      running = false;
      return;
    }
    const wait = Math.min(maxWait, firstWait * 2 ** failures) * (0.5 + random() / 2);
    failures += 1;
    reason = "drop";
    options.setTimeout(() => {
      if (gen === generation && running) open();
    }, wait);
  };

  return {
    start: () => {
      if (running || refused) return;
      running = true;
      if (opens > 0 && reason !== "drop") reason = "renew";
      open();
    },
    stop: () => {
      if (!running) return;
      running = false;
      generation += 1;
      const control = current;
      current = null;
      setLive(false);
      control?.abort();
    },
    state: () => ({ live, stopped: !running, refused, cursor, opens, reconnects, lagMs, heardAt }),
  };
}
