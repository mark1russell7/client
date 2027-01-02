/**
 * The load of one page of a browser session, over the Chrome DevTools Protocol. The page can go to
 * another address before its load event, open a dialog, or hold a stream open. Each of them has an end here,
 * so one page does not hold the session until its time limit.
 *
 * - The load is complete when the newest document of the main frame has its load event, stopped its load and goes to no other address.
 * - A dialog gets an answer at once: `alert` closes, `confirm` gives `false` and `prompt` gives `null`.
 * - The time budget ends for a page with an open stream, and for a page that goes to another address inside it.
 */

import { setTimeout as sleep } from "node:timers/promises";
import type { CdpConnection } from "./cdp.js";

/**
 * The number of tasks that can run with no step of the virtual time. Then the time goes on, so a page
 * that always has a task also gets to the end of its budget. The headless mode of Chromium has the same value.
 */
const STARVATION_COUNT = 9_999;

/** The most documents of one page. A page that loads itself again and again gives an error after them. */
const MAX_DOCUMENTS = 20;

/** The time with no open request but a stream, in milliseconds. After it, the budget does not wait for the stream. */
const STREAM_QUIET_MS = 250;

/**
 * The longest wait for the end of the load after the load event, in milliseconds. The browser tells of a refresh with no
 * delay between these two events.
 */
const STOPPED_MS = 250;

/** The types of a navigation that makes a new document. The others stay in the document, for example a link to a part of it. */
const NEW_DOCUMENT = new Set(["differentDocument", "historyDifferentDocument", "reload", "reloadBypassingCache", "restore", "restoreWithPost"]);

/** The newest document of the main frame. */
interface PageDocument {
  readonly loaderId: string;
  /** The address that did not load, when this document is the error page of the browser. */
  readonly failed: string | undefined;
  /** True after the load event. A document that the browser stopped before its load event also counts. */
  ended: boolean;
}

/** One wait for a state of the page. */
interface Waiter {
  readonly ready: () => boolean;
  readonly done: () => void;
  readonly fail: (error: Error) => void;
}

/** What a `PageWatch` needs of its session. */
export interface PageWatchOptions {
  readonly connection: CdpConnection;
  readonly sessionId: string;
  /** This function gets the address of each document of the main frame. */
  readonly onDocument?: ((url: string) => void) | undefined;
}

/** This function gives a text with content, or undefined. */
const text = (value: unknown): string | undefined => (typeof value === "string" && value.length > 0 ? value : undefined);

/** The watch of one page: it follows the documents of the main frame, and answers each dialog until `close()`. */
export class PageWatch {
  readonly #options: PageWatchOptions;
  readonly #off: (() => void)[] = [];
  /** The requests without an end, by id. The value is true for a stream of server-sent events. */
  readonly #requests = new Map<string, boolean>();
  #frame: string | undefined;
  #document: PageDocument | undefined;
  #documents = 0;
  /** True while the main frame goes to another document: the browser asked for it, and no document came yet. */
  #leaving = false;
  /** True while the page has a refresh with no delay that did not start yet. */
  #refreshing = false;
  #expired = false;
  /** The budgets that did not end yet. A budget that the page left with an old document can end late, or not at all. */
  #budgets = 0;
  #error: Error | undefined;
  #waiter: Waiter | undefined;
  /** The timer of the longest wait after the load event. */
  #stopped: NodeJS.Timeout | undefined;

  constructor(options: PageWatchOptions) {
    this.#options = options;
    const { connection, sessionId, onDocument } = options;
    const on = (method: string, listener: (params: Record<string, unknown>) => void): void => {
      this.#off.push(
        connection.on(method, (params, from) => {
          if (from !== sessionId) return;
          listener(params);
          this.#changed();
        }),
      );
    };
    const onMain = (method: string, listener: (params: Record<string, unknown>) => void): void =>
      on(method, (params) => {
        if (this.#frame !== undefined && params["frameId"] === this.#frame) listener(params);
      });
    on("Page.frameNavigated", (params) => {
      const frame = params["frame"] as Readonly<Record<string, unknown>>;
      if (frame["parentId"] !== undefined) return;
      const loaderId = String(frame["loaderId"]);
      this.#frame = text(frame["id"]);
      this.#document = { loaderId, failed: text(frame["unreachableUrl"]), ended: false };
      clearTimeout(this.#stopped);
      this.#documents += 1;
      this.#leaving = false;
      this.#refreshing = false;
      this.#requests.clear();
      onDocument?.(String(frame["url"]));
    });
    on("Page.lifecycleEvent", (params) => {
      const document = this.#document;
      if (params["name"] !== "load" || document === undefined || document.loaderId !== String(params["loaderId"])) return;
      clearTimeout(this.#stopped);
      this.#stopped = setTimeout(() => {
        document.ended = true;
        this.#changed();
      }, STOPPED_MS);
    });
    onMain("Page.frameRequestedNavigation", (params) => {
      if (params["disposition"] !== undefined && params["disposition"] !== "currentTab") return;
      this.#leaving = true;
      this.#refreshing = false;
    });
    onMain("Page.frameStartedNavigating", (params) => {
      if (NEW_DOCUMENT.has(String(params["navigationType"]))) this.#leaving = true;
    });
    // An address with no document (a download, a 204 answer) ends the navigation, and the old document stays
    onMain("Page.frameStoppedLoading", () => {
      this.#leaving = false;
      if (this.#document) this.#document.ended = true;
    });
    onMain("Page.frameScheduledNavigation", (params) => {
      if (Number(params["delay"]) === 0) this.#refreshing = true;
    });
    onMain("Page.navigatedWithinDocument", () => {
      this.#leaving = false;
      this.#refreshing = false;
    });
    on("Page.javascriptDialogOpening", (params) => {
      // The page can leave its address: only the question of `beforeunload` gets a yes
      const accept = params["type"] === "beforeunload";
      this.#send("Page.handleJavaScriptDialog", { accept }).catch(() => {});
    });
    on("Network.requestWillBeSent", (params) => void this.#requests.set(String(params["requestId"]), false));
    on("Network.responseReceived", (params) => {
      const id = String(params["requestId"]);
      const response = params["response"] as { mimeType?: unknown } | undefined;
      if (this.#requests.has(id) && response?.mimeType === "text/event-stream") this.#requests.set(id, true);
    });
    for (const end of ["Network.loadingFinished", "Network.loadingFailed"]) on(end, (params) => void this.#requests.delete(String(params["requestId"])));
    on("Emulation.virtualTimeBudgetExpired", () => {
      this.#expired = true;
      this.#budgets -= 1;
    });
    // A crash of the browser, or a closed target, ends each wait at once
    this.#off.push(
      connection.onClosed((error) => this.#fail(error)),
      connection.on("Target.detachedFromTarget", (params) => {
        if (params["sessionId"] === sessionId) this.#fail(new Error("The page closed before the end of its load"));
      }),
    );
  }

  #send(method: string, params: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.#options.connection.send(method, params, this.#options.sessionId);
  }

  #fail(error: Error): void {
    this.#error ??= error;
    this.#changed();
  }

  #changed(): void {
    const waiter = this.#waiter;
    if (waiter === undefined) return;
    if (this.#error !== undefined) waiter.fail(this.#error);
    else if (this.#documents > MAX_DOCUMENTS) waiter.fail(new Error(`The page opened more than ${MAX_DOCUMENTS} documents, one after the other`));
    else if (waiter.ready()) waiter.done();
  }

  /** This function waits until `ready` is true. After `limit` milliseconds, it stops the wait and gives false. */
  async #until(ready: () => boolean, limit?: number): Promise<boolean> {
    const { promise, resolve: end, reject: fail } = Promise.withResolvers<boolean>();
    this.#waiter = { ready, done: () => end(true), fail };
    const timer = limit === undefined ? undefined : setTimeout(() => end(false), limit);
    this.#changed();
    try {
      return await promise;
    } finally {
      clearTimeout(timer);
      this.#waiter = undefined;
    }
  }

  /** True when the newest document has its end, and the page goes to no other document. */
  #settled(): boolean {
    return this.#document?.ended === true && !this.#leaving && !this.#refreshing;
  }

  /** True when each open request is a stream of server-sent events, and there is at least one. */
  #onlyStreams(): boolean {
    return this.#requests.size > 0 && [...this.#requests.values()].every(Boolean);
  }

  /** The text of the error of the newest document, or undefined for a document that loaded. */
  get #failure(): string | undefined {
    const failed = this.#document?.failed;
    return failed === undefined ? undefined : `the browser did not get ${failed}`;
  }

  /**
   * This function opens the page at `url`, and waits for the end of its load. A page that does not load
   * gives an error. With `errorPage`, the function waits for the error page, and gives the error text. An
   * address with no document (a download, a 204 answer) has no error page, so it always gives an error.
   */
  async load(url: string, errorPage: boolean): Promise<string | undefined> {
    await this.#send("Page.enable", {});
    await this.#send("Page.setLifecycleEventsEnabled", { enabled: true });
    const navigated = await this.#send("Page.navigate", { url });
    const refused = text(navigated["errorText"]);
    if (refused !== undefined && (!errorPage || refused === "net::ERR_ABORTED" || text(navigated["loaderId"]) === undefined)) {
      throw new Error(`The page ${url} did not load: ${refused}`);
    }
    await this.#until(() => this.#settled());
    const failure = refused ?? this.#failure;
    if (failure !== undefined && !errorPage) throw new Error(`The page ${url} did not load: ${failure}`);
    return failure;
  }

  /**
   * This function gives the page `budget` milliseconds of virtual time, and waits for the end of that time. The time
   * stands still while the page waits for a request, for `limit` milliseconds of real time at most. The function gives the error text of
   * a later document that did not load.
   *
   * - A stream of server-sent events does not hold the time. Each other request does, until the limit.
   * - The browser stops the time when the page goes to another document. Then that document gets the budget.
   */
  async spend(budget: number, limit: number): Promise<string | undefined> {
    this.#expired = false;
    // The documents before this one: each newer document needs a new budget
    const first = this.#documents;
    let seen = first;
    let waits = true;
    const moved = (): boolean => this.#documents > seen && this.#settled();
    const give = (policy: "pauseIfNetworkFetchesPending" | "advance"): Promise<unknown> => {
      this.#budgets += 1;
      return this.#send("Emulation.setVirtualTimePolicy", { policy, budget, maxVirtualTimeTaskStarvationCount: STARVATION_COUNT });
    };
    await give("pauseIfNetworkFetchesPending");
    for (;;) {
      const inTime = await this.#until(() => this.#expired || moved() || (waits && this.#onlyStreams()), waits ? limit : undefined);
      if (this.#expired && this.#settled()) {
        this.#expired = false;
        // This can be the end of the budget of an earlier document. Then the budget of the newest one still runs
        if (this.#budgets > 0 && (await this.#until(() => this.#expired || !this.#settled(), STOPPED_MS))) continue;
        return this.#documents > first ? this.#failure : undefined;
      }
      if (inTime && !this.#expired && !moved()) {
        // Another request can start at the end of one: only a quiet page has no more to wait for
        await sleep(STREAM_QUIET_MS);
        if (!this.#onlyStreams() || this.#expired || moved()) continue;
      }
      // The time can also end while the page goes to another document. Then the time goes on until that document has its end
      waits = false;
      this.#expired = false;
      seen = this.#documents;
      await give("advance");
    }
  }

  /** This function prepares the count of the open requests, which `spend()` reads. */
  async countRequests(): Promise<void> {
    await this.#send("Network.enable", {});
  }

  /** This function ends the watch. A dialog after it gets no answer. */
  close(): void {
    clearTimeout(this.#stopped);
    for (const off of this.#off.splice(0)) off();
  }
}
