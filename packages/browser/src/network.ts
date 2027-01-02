/**
 * The wait for a quiet network of a page that keeps a stream open.
 *
 * The state `networkidle` of Playwright counts each open request. A page that follows the changes of its server keeps one
 * request open, so it does not get to `networkidle` at any time. A script then waits its whole time limit for each page. This
 * wait leaves out the streams that the caller names.
 */

import { realClock, unrefClock, type Cancel, type Clock } from "@mark1russell7/algebra/clock";

/** The time with no open request after which a network is quiet, in milliseconds. It is the time of `networkidle` in Playwright. */
export const QUIET_MS = 500;

/** The part of a request of Playwright that the wait reads. */
export interface QuietRequest {
  /** The full address of the request. */
  url(): string;
}

/** The part of a page of Playwright that the wait reads. */
export interface QuietPage {
  /** This function adds a listener for the start or the end of a request. */
  on(event: "request" | "requestfinished" | "requestfailed", listener: (request: QuietRequest) => void): unknown;
  /** This function removes a listener. A page of Playwright has it. `NetworkWatch.close` uses it. */
  off?(event: "request" | "requestfinished" | "requestfailed", listener: (request: QuietRequest) => void): unknown;
}

/** The rule that tells the streams of a site. A stream does not count as an open request. */
export type StreamRule = (url: URL) => boolean;

/** The options of `watchNetwork`. */
export interface WatchNetworkOptions {
  /** This function tells if a request is a stream that stays open. With no rule, each request counts. */
  readonly isStream?: StreamRule | undefined;
  /** The time with no open request, in milliseconds. The default is `QUIET_MS`. */
  readonly quietMs?: number | undefined;
  /** The clock of the wait. The default is the real clock. Its timers do not keep the process alive. */
  readonly clock?: Clock | undefined;
}

/** The watch of the network of one page. */
export interface NetworkWatch {
  /**
   * This function waits until the network is quiet. It gives `false` when `limitMs` ends first. When `isStream` threw for a
   * request, the wait fails with that error, because the watch does not know if the request is a stream.
   */
  quiet(limitMs: number): Promise<boolean>;
  /** This function gives the addresses of the open requests, with no stream. */
  open(): string[];
  /**
   * This function ends the watch: it removes the listeners from the page, and `open` then gives no address. A page with no `off`
   * keeps the listeners, and they do nothing. A wait of `quiet` that is open then ends after the quiet time.
   */
  close(): void;
}

/**
 * This function starts to watch the requests of a page. Call it before the page loads, so that it sees each request.
 *
 * @example
 * ```ts
 * const network = watchNetwork(page, { isStream: ({ pathname }) => pathname === "/events" });
 * await page.goto("http://127.0.0.1:8080/");
 * await network.quiet(6_000);
 * ```
 */
export function watchNetwork(page: QuietPage, options: WatchNetworkOptions = {}): NetworkWatch {
  const { isStream, quietMs = QUIET_MS, clock = unrefClock(realClock) } = options;
  let closed = false;
  // The first error of the rule. It must not go into the event of the page, where it ends the process of the host.
  let fault: { readonly error: unknown } | undefined;
  const open = new Set<QuietRequest>();
  const changed = new Set<() => void>();
  const tell = (): void => {
    for (const listener of [...changed]) listener();
  };
  const started = (request: QuietRequest): void => {
    if (closed) return;
    try {
      if (isStream?.(new URL(request.url())) === true) return;
    } catch (error) {
      fault ??= { error };
    }
    open.add(request);
    tell();
  };
  const ended = (request: QuietRequest): void => {
    if (open.delete(request)) tell();
  };
  const listeners = [["request", started], ["requestfinished", ended], ["requestfailed", ended]] as const;
  for (const [event, listener] of listeners) page.on(event, listener);
  return {
    open: () => [...open].map((request) => request.url()),
    quiet: (limitMs) =>
      new Promise((resolve, reject) => {
        let calm: Cancel | undefined;
        const end = (value: boolean): void => {
          calm?.();
          limit();
          changed.delete(look);
          if (fault === undefined) resolve(value);
          else reject(fault.error);
        };
        const look = (): void => {
          if (fault !== undefined) return end(false);
          calm?.();
          calm = open.size === 0 ? clock.after(quietMs, () => end(true)) : undefined;
        };
        const limit = clock.after(limitMs, () => end(false));
        changed.add(look);
        look();
      }),
    close: () => {
      if (closed) return;
      closed = true;
      for (const [event, listener] of listeners) page.off?.(event, listener);
      open.clear();
      tell();
    },
  };
}
