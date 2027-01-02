/**
 * One page of a session: its calls, its listeners and its end, and the load of an address in it. The owner calls `leave` at the
 * end of the work, and the connection then has no listener of the page.
 */

import type { Clock } from "@mark1russell7/algebra/clock";
import { CdpError, type CdpConnection, type CdpListener } from "./cdp.js";
import { addressText, BrowserError } from "./errors.js";
import type { PageFacts } from "./run.js";

/** The most page errors that a result has. */
const MAX_PAGE_ERRORS = 20;

/** The longest text of one page error, in characters. */
const PAGE_ERROR_CHARS = 300;

/** The time between two reads of `waitFor`, in milliseconds. */
const WAIT_FOR_STEP_MS = 100;

/**
 * The time that a redirect of the page gets after the load event, in milliseconds. A redirect to a download does not give a new
 * page. Then the result has the page as it is, with the mark `incomplete`.
 */
export const FOLLOW_MS = 10_000;

/** A refresh of the page that waits this time or longer is no redirect, in seconds. The render then shows the page before it. */
const REDIRECT_SECONDS = 1;

/** The most redirects of one page that the load follows. A page that loads itself again and again then gives the mark `incomplete`. */
const MAX_REDIRECTS = 20;

/** The settings of the load of a page. */
export interface PageSettings {
  /**
   * With `ok`, a web page whose status is not from 200 to 299 gives an error with the code `BAD_STATUS`. With no value, the render
   * shows each answer, also an error page, and the result has the status.
   */
  readonly answer?: "ok" | undefined;
  /**
   * The time for the load event after the first answer of the page, in milliseconds. After it, the render shows the page as it is,
   * and the result has the mark `incomplete`. Without it, a request that does not end holds the page until its time limit.
   */
  readonly loadMs?: number | undefined;
  /**
   * An expression of JavaScript that tells if the page is ready, for example `document.fonts.status === "loaded"`. The render waits
   * after the load event until its value is true. A promise gives its value. An error of the expression means that the page is not
   * ready, and a syntax error ends the render. The time limit of the page ends the wait.
   */
  readonly waitFor?: string | undefined;
}

/** The mark of a target that closed before the end of the work. */
const DETACHED = new BrowserError("CLOSED", "The page closed");

/** The calls and the listeners of one target. */
export class PageTab {
  readonly #connection: CdpConnection;
  readonly #sessionId: string;
  readonly #clock: Clock;
  readonly #offs: (() => void)[] = [];
  readonly #end = Promise.withResolvers<never>();
  readonly #errors: string[] = [];
  /** The timers of the waits that did not end. `leave` stops them, because an open timer keeps the process alive. */
  readonly #timers = new Set<() => void>();
  #left = false;

  constructor(connection: CdpConnection, sessionId: string, clock: Clock) {
    this.#connection = connection;
    this.#sessionId = sessionId;
    this.#clock = clock;
    // A wait reads the error. This handler only keeps an early error from being unhandled
    this.#end.promise.catch(() => undefined);
    // A crash of the browser, or a closed target, ends each wait at once
    this.#offs.push(connection.onClosed((reason) => this.#end.reject(reason)));
    this.#offs.push(
      connection.on("Target.detachedFromTarget", (params) => {
        if (params["sessionId"] === sessionId) this.#end.reject(DETACHED);
      }),
    );
  }

  /** This function sends a call to the page. */
  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return this.#connection.send(method, params, this.#sessionId);
  }

  /** This function adds a listener of the events of this page only. `leave` removes it. */
  on(method: string, listener: (params: Record<string, unknown>) => void): void {
    const own: CdpListener = (params, from) => {
      if (from === this.#sessionId) listener(params);
    };
    this.#offs.push(this.#connection.on(method, own));
  }

  /** This function waits for `work`, and throws when the page ends before. `text` is the text of that error. */
  async wait<T>(work: Promise<T>, text: string): Promise<T> {
    try {
      return await Promise.race([work, this.#end.promise]);
    } catch (error) {
      throw error === DETACHED ? new BrowserError("CLOSED", text) : error;
    }
  }

  /** This function removes each listener of the page, and stops each timer. A wait that starts later gets no timer. */
  leave(): void {
    this.#left = true;
    for (const stop of [...this.#timers]) stop();
    for (const off of this.#offs.splice(0)) off();
  }

  /**
   * This function starts the events that the load needs. It also answers each dialog of the page, because a dialog stops the scripts,
   * the print and the picture. An alert and the question before an unload get a yes. A confirm and a prompt get a no.
   */
  async open(): Promise<void> {
    this.on("Page.javascriptDialogOpening", ({ type }) => {
      // A dialog that closed in the meantime gives an error, and it needs no answer
      void this.send("Page.handleJavaScriptDialog", { accept: type === "alert" || type === "beforeunload" }).catch(() => undefined);
    });
    this.on("Runtime.exceptionThrown", ({ exceptionDetails }) => {
      const details = (exceptionDetails ?? {}) as { text?: string; exception?: { description?: string } };
      const line = (details.exception?.description ?? details.text ?? "unknown error").split("\n")[0]!;
      if (this.#errors.length < MAX_PAGE_ERRORS) this.#errors.push(line.slice(0, PAGE_ERROR_CHARS));
    });
    await Promise.all([this.send("Page.enable"), this.send("Runtime.enable"), this.send("Network.enable")]);
    await this.send("Page.setLifecycleEventsEnabled", { enabled: true });
  }

  /**
   * This function loads the page at `url`, and waits for the load event of its last document. A script redirect and a meta refresh
   * of 0 seconds start a new document, so the wait goes on for the load event of that document. A page that does not load gives an
   * error. With `errorPage`, the function waits for the load of the error page of the browser.
   */
  async load(url: string, { answer, loadMs, waitFor }: PageSettings, errorPage: boolean): Promise<PageFacts> {
    const address = addressText(url);
    const documents = this.#watchDocuments();
    const navigated = await this.send("Page.navigate", { url });
    const failure = navigated["errorText"];
    // A download and an answer with no content give ERR_ABORTED, and the browser then loads no error page
    const hasErrorPage = errorPage && typeof navigated["loaderId"] === "string" && failure !== "net::ERR_ABORTED";
    if (typeof failure === "string" && failure.length > 0 && !hasErrorPage) {
      throw new BrowserError("NOT_LOADED", `The page ${address} did not load: ${failure}`, { address: url });
    }
    documents.opened(String(navigated["frameId"]), String(navigated["loaderId"]));
    const loaded = (): Promise<boolean> => this.wait(documents.complete(loadMs), `The page ${address} closed before its load event`);
    let complete = await loaded();
    const checked = (): number | undefined => {
      const status = documents.status();
      if (answer === "ok" && /^https?:/i.test(url) && !(status !== undefined && status >= 200 && status <= 299)) {
        throw new BrowserError("BAD_STATUS", `The page ${address} gave the status ${status ?? "none"}`, { address: url });
      }
      return status;
    };
    let status = checked();
    while (waitFor !== undefined) {
      const shown = documents.current();
      await this.#ready(waitFor, address);
      if (documents.current() === shown) break;
      // The page opened a different document during the wait, and the file shows that document. So its load and its status count
      complete = await loaded();
      status = checked();
    }
    return { ...(status === undefined ? {} : { status }), ...(complete ? {} : { incomplete: true }) };
  }

  /** This function gives the errors of the scripts of the page up to the call. */
  facts(): PageFacts {
    return this.#errors.length === 0 ? {} : { pageErrors: [...this.#errors] };
  }

  /**
   * This function reads the expression again and again until its value is true. An error of the expression, and a navigation that
   * ends the read, mean that the page is not ready. Only the compiler tells that the text is not an expression. The run of a correct
   * expression can also throw a `SyntaxError`, for example from `JSON.parse`.
   */
  async #ready(text: string, address: string): Promise<void> {
    const closed = `The page ${address} closed before waitFor was true`;
    const expression = `(async () => Boolean(await (${text}\n)))()`;
    const call = async (method: string, params: Record<string, unknown>) =>
      (await this.wait(this.send(method, params), closed)) as { result?: { value?: unknown }; exceptionDetails?: { exception?: { description?: string } } };
    const { exceptionDetails: fault } = await call("Runtime.compileScript", { expression, sourceURL: "", persistScript: false });
    if (fault !== undefined) throw new Error(`The option waitFor is not an expression: ${fault.exception?.description ?? "SyntaxError"}`);
    for (;;) {
      const read = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }).catch((error: unknown) => {
        if (error instanceof CdpError) return undefined;
        throw error;
      });
      if (read !== undefined && read.exceptionDetails === undefined && read.result?.value === true) return;
      await this.wait(this.#pause(WAIT_FOR_STEP_MS).ended, closed);
    }
  }

  /** This function starts a wait on the clock. `stop` ends its timer, and the promise then stays open. */
  #pause(ms: number): { readonly ended: Promise<void>; stop(): void } {
    const { promise, resolve } = Promise.withResolvers<void>();
    if (this.#left) return { ended: promise, stop: () => undefined };
    const cancel = this.#clock.after(ms, () => {
      this.#timers.delete(stop);
      resolve();
    });
    const stop = (): void => {
      this.#timers.delete(stop);
      cancel();
    };
    this.#timers.add(stop);
    return { ended: promise, stop };
  }

  /** This function watches the documents of the main frame, their load events and their redirects. Call it before the navigation. */
  #watchDocuments(): {
    opened(frameId: string, loaderId: string): void;
    complete(loadMs: number | undefined): Promise<boolean>;
    status(): number | undefined;
    /** This function gives the loader of the document that the page shows. */
    current(): string | undefined;
  } {
    const loaded = new Set<string>();
    const statuses = new Map<string, number>();
    // The documents of the main frame in order. The event of the first one can come before or after the answer of Page.navigate
    const order: string[] = [];
    let frame: string | undefined;
    let wanted: string | undefined;
    // A redirect of the page: "asked" from its schedule to the start of its request, then "started" until its new document
    let redirect: "asked" | "started" | undefined;
    const current = (): string | undefined => (wanted !== undefined && order.includes(wanted) ? order.at(-1) : wanted);
    const isLoaded = (): boolean => loaded.has(current() ?? "");
    const waiters = new Set<() => void>();
    const changed = (): void => {
      for (const look of [...waiters]) look();
    };
    const until = (test: () => boolean): Promise<void> =>
      new Promise((resolve) => {
        const look = (): void => {
          if (!test()) return;
          waiters.delete(look);
          resolve();
        };
        waiters.add(look);
        look();
      });
    /** This function listens to an event of the main frame. Before the answer of Page.navigate, the frame has no name yet. */
    const onMain = (method: string, listener: (params: Record<string, unknown>) => void): void => {
      this.on(method, (params) => {
        if (frame !== undefined && params["frameId"] !== frame) return;
        listener(params);
        changed();
      });
    };
    onMain("Network.responseReceived", ({ type, loaderId, response }) => {
      const status = (response as { status?: unknown } | undefined)?.status;
      if (type === "Document" && typeof status === "number") statuses.set(String(loaderId), status);
    });
    onMain("Page.lifecycleEvent", ({ name, loaderId }) => {
      if (name === "load") loaded.add(String(loaderId));
    });
    this.on("Page.frameNavigated", (params) => {
      const { parentId, loaderId } = (params["frame"] ?? {}) as { parentId?: string; loaderId?: string };
      if (parentId !== undefined || loaderId === undefined) return;
      order.push(loaderId);
      redirect = undefined;
      changed();
    });
    onMain("Page.frameScheduledNavigation", ({ delay }) => {
      if (Number(delay) < REDIRECT_SECONDS) redirect ??= "asked";
    });
    // The page can stop its refresh, for example with `window.stop()`. The event also comes after the start of the refresh
    onMain("Page.frameClearedScheduledNavigation", () => {
      if (redirect === "asked") redirect = undefined;
    });
    onMain("Page.frameRequestedNavigation", ({ disposition }) => {
      if (disposition === undefined || disposition === "currentTab") redirect = "started";
    });
    // The frame stops with no new document when the address of a redirect is a download or a part of the page, or gives no content
    for (const method of ["Page.frameStoppedLoading", "Page.navigatedWithinDocument"]) {
      onMain(method, () => {
        if (redirect === "started") redirect = undefined;
      });
    }
    const follow = async (): Promise<boolean> => {
      for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
        await until(isLoaded);
        const shown = current();
        // The browser schedules a meta refresh just after the load event. The answer of this call comes after that event
        await this.send("Runtime.evaluate", { expression: "0" }).catch(() => undefined);
        if (redirect === undefined && current() === shown) return true;
        const limit = this.#pause(FOLLOW_MS);
        const next = until(() => redirect === undefined || current() !== shown).then(() => "next");
        const end = await Promise.race([next, limit.ended]);
        limit.stop();
        if (end === undefined) return false;
      }
      return false;
    };
    return {
      opened: (frameId, loaderId) => {
        frame = frameId;
        wanted = loaderId;
        changed();
      },
      complete: async (loadMs) => {
        if (loadMs === undefined || loadMs === 0 || loadMs === Infinity) return follow();
        const limit = this.#pause(loadMs);
        try {
          return (await Promise.race([follow(), limit.ended])) === true;
        } finally {
          limit.stop();
        }
      },
      status: () => statuses.get(current() ?? ""),
      current,
    };
  }
}
