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
  /** This function waits until the network is quiet. It gives `false` when `limitMs` ends first. */
  quiet(limitMs: number): Promise<boolean>;
  /** This function gives the addresses of the open requests, with no stream. */
  open(): string[];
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
  const open = new Set<QuietRequest>();
  const changed = new Set<() => void>();
  const tell = (): void => {
    for (const listener of [...changed]) listener();
  };
  page.on("request", (request) => {
    if (isStream?.(new URL(request.url())) === true) return;
    open.add(request);
    tell();
  });
  const ended = (request: QuietRequest): void => {
    if (open.delete(request)) tell();
  };
  page.on("requestfinished", ended);
  page.on("requestfailed", ended);
  return {
    open: () => [...open].map((request) => request.url()),
    quiet: (limitMs) =>
      new Promise((resolve) => {
        let calm: Cancel | undefined;
        const end = (value: boolean): void => {
          calm?.();
          limit();
          changed.delete(look);
          resolve(value);
        };
        const look = (): void => {
          calm?.();
          calm = open.size === 0 ? clock.after(quietMs, () => end(true)) : undefined;
        };
        const limit = clock.after(limitMs, () => end(false));
        changed.add(look);
        look();
      }),
  };
}
