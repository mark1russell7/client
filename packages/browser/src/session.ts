/**
 * A browser session: one headless launch of the browser for many pages. Each page opens in a new
 * target (a tab) over the Chrome DevTools Protocol, and the target closes after its file. Thus a
 * print of 143 pages starts one browser, not 143 browsers.
 *
 * The session prints a PDF file with the settings of `renderPdf`. These settings are: no header
 * and no footer, the page size of the CSS, and the backgrounds. The session can also take a screenshot.
 * With `session.page`, a caller runs scripts in a page, waits for a state of the page and reads its text.
 */

import { copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { open } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { FindBrowserOptions } from "./browser.js";
import { CdpConnection, CdpError, pipeLauncher, type BrowserLauncher } from "./cdp.js";
import { isPdfFile } from "./pdf.js";
import { checkPageUrl, DEFAULT_TIMEOUT_MS, pageAddress, removeFolder, requireBrowser, type PageSource, type RenderResult } from "./run.js";
import type { RenderScreenshotResult } from "./screenshot.js";
import { checkScreenshotBudget, isImageFile, screenshotFormatOf, screenshotSizeOf, type ScreenshotFormat, type ScreenshotSize } from "./screenshot-format.js";

/** The time that the browser gets to stop after `Browser.close`, in milliseconds. Then its process tree stops. */
const CLOSE_GRACE_MS = 5_000;

/** The time that the browser gets to stop after a cancel or an error, in milliseconds. */
const KILL_GRACE_MS = 1_000;

/** The size of each read of the stream of a PDF file, in bytes. */
const READ_BYTES = 1024 * 1024;

/**
 * The number of tasks that can run with no step of the virtual time. Then the time goes on, so a page
 * that always has a task also gets to the end of its budget. The headless mode of Chromium has the same value.
 */
const STARVATION_COUNT = 9_999;

/** The options of `openBrowserSession`. */
export interface BrowserSessionOptions extends FindBrowserOptions {
  /** More flags for the browser, after the default flags. */
  readonly args?: readonly string[] | undefined;
  /** The time limit of each page, in milliseconds (default: 60000). The start of the browser has the same limit. */
  readonly timeout?: number | undefined;
  /** When the signal aborts, the session closes. Each pending page gets an error. */
  readonly signal?: AbortSignal | undefined;
  /** The folder that gets the temporary folder of the profile. The default is the temporary folder of the system. */
  readonly folder?: string | undefined;
  /** The function that starts the browser (default: a start with `--remote-debugging-pipe`). The tests give their own. */
  readonly launcher?: BrowserLauncher | undefined;
}

/** The options of one page of a session. */
export interface SessionPageOptions {
  /** The time limit of this page, in milliseconds. The default is the `timeout` of the session. */
  readonly timeout?: number | undefined;
  /** When the signal aborts, the work on this page stops, and the target closes. */
  readonly signal?: AbortSignal | undefined;
}

/** The options of a screenshot of a session. */
export interface SessionScreenshotOptions extends SessionPageOptions {
  /** The format. The default is the format of the extension of the output file. */
  readonly format?: ScreenshotFormat | undefined;
  /** The size of the window (default: 1280 by 800). */
  readonly size?: ScreenshotSize | undefined;
  /**
   * The virtual time that the scripts and the timers of the page get after the load event, in
   * milliseconds. Without it, the picture follows the load event.
   */
  readonly budget?: number | undefined;
  /**
   * When true, a page that does not load gives a picture of the error page of the browser. The
   * default is false: such a page gives an error.
   */
  readonly errorPage?: boolean | undefined;
}

/** The options of `session.page`. */
export interface SessionUseOptions extends SessionPageOptions {
  /** The size of the window (default: 1280 by 800). */
  readonly size?: ScreenshotSize | undefined;
  /** When true, a page that does not load gives the error page of the browser to `use`. The default is false: it gives an error. */
  readonly errorPage?: boolean | undefined;
}

/** The options of `page.waitFor`. */
export interface PageWaitOptions {
  /** The time limit of the wait, in milliseconds. Without it, the time limit of the page ends the wait. */
  readonly timeout?: number | undefined;
  /** The time between two reads, in milliseconds (default: 50). */
  readonly every?: number | undefined;
}

/** A loaded page of a session. It works only until the function that got it ends. */
export interface SessionPage {
  /** This function sends one call of the Chrome DevTools Protocol to the tab of the page, for example `Input.insertText`. */
  send(method: string, params?: Readonly<Record<string, unknown>>): Promise<Record<string, unknown>>;
  /**
   * This function runs a script in the page, and gives its value as JSON data. When the value is a promise, the function
   * waits for it. An error of the script gives an error with its text. The type `T` is the word of the caller: nothing checks it.
   */
  evaluate<T = unknown>(expression: string): Promise<T>;
  /**
   * This function runs a script again and again until its value is true, and gives that value. A navigation of the page
   * during the wait does not stop the wait. An error of the script stops it.
   */
  waitFor<T = unknown>(expression: string, options?: PageWaitOptions): Promise<T>;
  /** This function gives the text of the page as a reader sees it, with no text of hidden parts. */
  text(): Promise<string>;
}

/** One headless browser that prints many pages. */
export interface BrowserSession {
  /** The browser program. */
  readonly browser: string;
  /** The number of browser processes that the session started. A session starts one browser. */
  readonly launches: number;
  /**
   * This function prints a page to a PDF file at `output`, in a new target. It gives the path and
   * the size of the file. An existing output file changes only after the check of the new file.
   */
  printPdf(source: PageSource, output: string, options?: SessionPageOptions): Promise<RenderResult>;
  /** This function takes a screenshot of a page in a new target, and writes it to `output`. */
  screenshot(source: PageSource, output: string, options?: SessionScreenshotOptions): Promise<RenderScreenshotResult>;
  /**
   * This function loads a page in a new target, gives the page to `use`, and closes the target, also when `use` throws.
   * It gives the value of `use`. The time limit of the page holds for the load and for `use`.
   */
  page<T>(source: PageSource, use: (page: SessionPage) => Promise<T>, options?: SessionUseOptions): Promise<T>;
  /** This function stops the browser and its process tree, and removes the temporary profile. A second call does nothing. */
  close(): Promise<void>;
}

/**
 * This function gives the argv of the browser of a session. The argv has the headless flags, the
 * pipe of the protocol, the profile folder and the extra flags. The first page is `about:blank`.
 */
export function sessionArgs(profile: string, extra: readonly string[] = []): string[] {
  return [
    "--headless",
    "--disable-gpu",
    "--remote-debugging-pipe",
    "--no-first-run",
    "--no-default-browser-check",
    "--hide-scrollbars",
    "--mute-audio",
    // A separate profile keeps the session apart from a browser that the user has open
    `--user-data-dir=${profile}`,
    ...extra,
    "about:blank",
  ];
}

const CANCELLED = "The render was cancelled";

/**
 * This function starts `start`, gives its value, and throws at the time limit or when the signal
 * aborts. When the signal aborted before, `start` does not start.
 */
function deadline<T>(start: () => Promise<T>, timeout: number, signal: AbortSignal | undefined, late: string): Promise<T> {
  return new Promise<T>((resolvePromise, reject) => {
    if (signal?.aborted === true) {
      reject(new Error(CANCELLED));
      return;
    }
    const finish = (settle: () => void): void => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      settle();
    };
    const onAbort = (): void => finish(() => reject(new Error(CANCELLED)));
    const timer = setTimeout(() => finish(() => reject(new Error(late))), timeout);
    signal?.addEventListener("abort", onAbort, { once: true });
    start().then(
      (value) => finish(() => resolvePromise(value)),
      (error: unknown) => finish(() => reject(error)),
    );
  });
}

/** This function gives the page of a source, and throws when the source is not exactly one of `file`, `html` and `url`. */
function checkSource(source: PageSource, caller: string): PageSource {
  const record = source as Partial<Record<"file" | "html" | "url", unknown>>;
  const given = (["file", "html", "url"] as const).filter((key) => record[key] !== undefined);
  if (given.length !== 1 || typeof record[given[0]!] !== "string") throw new Error(`${caller} needs one of file, html and url`);
  if ("url" in source) checkPageUrl(source.url, caller);
  return source;
}

/** This function removes a temporary file. A file that Windows holds stays in the session folder, and goes with it. */
function removeFile(path: string): void {
  try {
    rmSync(path, { force: true });
  } catch {
    // The file goes with the folder of the session
  }
}

/** The time between two reads of `page.waitFor`, in milliseconds. */
const WAIT_EVERY_MS = 50;

/** The script of `page.text`. A page with no body, for example an SVG picture, gives the text of its root. */
const TEXT_SCRIPT = "document.body?.innerText ?? document.documentElement?.textContent ?? \"\"";

/** The messages of the protocol for a script whose page went away: the page navigated during the script. */
const PAGE_WENT = /Execution context was destroyed|Cannot find (?:default execution )?context|Inspected target navigated or closed/;

/** This function gives the error text of a script from the exception of the protocol. */
function scriptError(details: unknown): string {
  const { text, exception } = details as { text?: unknown; exception?: { description?: unknown; value?: unknown } };
  if (typeof exception?.description === "string") return exception.description;
  // A script can throw a value that is not an error, for example a text
  if (exception?.value !== undefined) return typeof exception.value === "string" ? exception.value : JSON.stringify(exception.value);
  return typeof text === "string" ? text : "no text";
}

/** The flag that sets the number of pixels of the picture for each CSS pixel. */
const SCALE_FLAG = "--force-device-scale-factor=";

/** This function gives the scale of the flag `--force-device-scale-factor` in the flags of the browser. The default is 1. */
function deviceScale(args: readonly string[]): number {
  const value = Number(args.findLast((arg) => arg.startsWith(SCALE_FLAG))?.slice(SCALE_FLAG.length));
  return Number.isFinite(value) && value > 0 ? value : 1;
}

class Session implements BrowserSession {
  readonly browser: string;
  #launches = 0;
  #pages = 0;
  #closing: Promise<void> | undefined;
  readonly #work: string;
  readonly #timeout: number;
  readonly #scale: number;
  readonly #connection: CdpConnection;
  readonly #signal: AbortSignal | undefined;
  readonly #onAbort = (): void => {
    this.#connection.fail(new Error(CANCELLED));
    void this.close();
  };

  constructor(browser: string, work: string, options: BrowserSessionOptions) {
    this.browser = browser;
    this.#work = work;
    this.#timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
    this.#scale = deviceScale(options.args ?? []);
    this.#signal = options.signal;
    const launch = options.launcher ?? pipeLauncher;
    const transport = launch(browser, sessionArgs(join(work, "profile"), options.args ?? []));
    this.#launches += 1;
    this.#connection = new CdpConnection(transport);
    this.#signal?.addEventListener("abort", this.#onAbort, { once: true });
  }

  get launches(): number {
    return this.#launches;
  }

  /** This function waits until the browser answers. It throws when the browser did not start. */
  async start(): Promise<void> {
    await deadline(() => this.#connection.send("Browser.getVersion"), this.#timeout, this.#signal, `The browser did not start in ${this.#timeout} ms`);
  }

  #checkOpen(): void {
    if (this.#closing !== undefined) throw new Error(this.#signal?.aborted === true ? CANCELLED : "The browser session is closed");
    const closed = this.#connection.closed;
    if (closed !== undefined) throw closed;
  }

  #send(method: string, params: Record<string, unknown>, sessionId?: string): Promise<Record<string, unknown>> {
    return this.#connection.send(method, params, sessionId);
  }

  /** This function closes a target. It does not throw, and it waits at most `CLOSE_GRACE_MS`. */
  async #closeTarget(targetId: string): Promise<void> {
    if (this.#connection.closed !== undefined) return;
    await deadline(() => this.#send("Target.closeTarget", { targetId }), CLOSE_GRACE_MS, undefined, "").catch(() => {});
  }

  /**
   * This function opens a new target, gives its session to `work`, and closes the target, also
   * after an error. At the time limit or after a cancel, the target closes at once.
   */
  async #page<T>(options: SessionPageOptions, work: (sessionId: string) => Promise<T>): Promise<T> {
    this.#checkOpen();
    const timeout = options.timeout ?? this.#timeout;
    let targetId: string | undefined;
    let abandoned = false;
    const task = async (): Promise<T> => {
      const created = await this.#send("Target.createTarget", { url: "about:blank" });
      targetId = String(created["targetId"]);
      try {
        // A target that came after the time limit closes at once, with no work
        if (abandoned) throw new Error("The page was abandoned");
        const attached = await this.#send("Target.attachToTarget", { targetId, flatten: true });
        return await work(String(attached["sessionId"]));
      } finally {
        await this.#closeTarget(targetId);
      }
    };
    const started = (): Promise<T> => {
      const running = task();
      // After the time limit, the task ends with the error of the closed target. Nobody reads that error
      running.catch(() => {});
      return running;
    };
    try {
      return await deadline(started, timeout, options.signal, `The page did not finish in ${timeout} ms`);
    } catch (error) {
      abandoned = true;
      if (targetId !== undefined) await this.#closeTarget(targetId);
      throw error;
    }
  }

  /**
   * This function loads the page at `url` in the target of `sessionId`, and waits for its load event. A
   * page that does not load gives an error. With `errorPage`, it waits for the load of the error page.
   */
  async #load(sessionId: string, url: string, errorPage = false): Promise<void> {
    const loaded = new Set<string>();
    let wanted: string | undefined;
    const { promise: fired, resolve: done, reject: fail } = Promise.withResolvers<void>();
    // The await below reads the error. This handler only keeps an early error from being unhandled
    fired.catch(() => {});
    // The load event can come before the answer of Page.navigate, so the listener records each load
    const offLoad = this.#connection.on("Page.lifecycleEvent", (params, from) => {
      if (from !== sessionId || params["name"] !== "load") return;
      loaded.add(String(params["loaderId"]));
      if (wanted !== undefined && loaded.has(wanted)) done();
    });
    // A crash of the browser, or a closed target, ends the wait at once
    const offClosed = this.#connection.onClosed(fail);
    const offDetached = this.#connection.on("Target.detachedFromTarget", (params) => {
      if (params["sessionId"] === sessionId) fail(new Error(`The page ${url} closed before its load event`));
    });
    const off = (): void => {
      offLoad();
      offClosed();
      offDetached();
    };
    try {
      await this.#send("Page.enable", {}, sessionId);
      await this.#send("Page.setLifecycleEventsEnabled", { enabled: true }, sessionId);
      const navigated = await this.#send("Page.navigate", { url }, sessionId);
      const failure = navigated["errorText"];
      if (typeof failure === "string" && failure.length > 0 && !(errorPage && typeof navigated["loaderId"] === "string")) throw new Error(`The page ${url} did not load: ${failure}`);
      wanted = String(navigated["loaderId"]);
      if (loaded.has(wanted)) done();
      await fired;
    } finally {
      off();
    }
  }

  /** This function gives the page `budget` milliseconds of virtual time, and waits for the end of that time. */
  async #spend(sessionId: string, budget: number): Promise<void> {
    const { promise: spent, resolve: done, reject: fail } = Promise.withResolvers<void>();
    // The await below reads the error. This handler only keeps an early error from being unhandled
    spent.catch(() => {});
    // The end of a short budget can come before the answer of the call, so the listener comes first
    const offSpent = this.#connection.on("Emulation.virtualTimeBudgetExpired", (_params, from) => {
      if (from === sessionId) done();
    });
    const offClosed = this.#connection.onClosed(fail);
    const offDetached = this.#connection.on("Target.detachedFromTarget", (params) => {
      if (params["sessionId"] === sessionId) fail(new Error("The page closed before the end of its time budget"));
    });
    try {
      await this.#send("Emulation.setVirtualTimePolicy", { policy: "pauseIfNetworkFetchesPending", budget, maxVirtualTimeTaskStarvationCount: STARVATION_COUNT }, sessionId);
      await spent;
    } finally {
      offSpent();
      offClosed();
      offDetached();
    }
  }

  /** This function gives the paths of the temporary page and file of the next page. */
  #nextFiles(extension: string): { html: string; written: string } {
    this.#pages += 1;
    return { html: join(this.#work, `page-${this.#pages}.html`), written: join(this.#work, `page-${this.#pages}${extension}`) };
  }

  /** This function checks the temporary file, copies it to `output`, and removes the temporary files. */
  #finish(files: { html: string; written: string }, output: string, noun: string, isValid: (path: string) => boolean): RenderResult {
    // The work of each page writes the file, also an empty file
    const bytes = statSync(files.written).size;
    if (bytes === 0) throw new Error(`The browser made no ${noun}`);
    if (!isValid(files.written)) throw new Error(`The file ${output} is not a ${noun}`);
    mkdirSync(dirname(output), { recursive: true });
    copyFileSync(files.written, output);
    return { path: output, bytes, browser: this.browser };
  }

  async printPdf(source: PageSource, output: string, options: SessionPageOptions = {}): Promise<RenderResult> {
    checkSource(source, "printPdf");
    this.#checkOpen();
    const target = resolve(output);
    const files = this.#nextFiles(".pdf");
    try {
      const url = pageAddress(source, files.html);
      await this.#page(options, async (sessionId) => {
        await this.#load(sessionId, url);
        const printed = await this.#send(
          "Page.printToPDF",
          { displayHeaderFooter: false, preferCSSPageSize: true, printBackground: true, transferMode: "ReturnAsStream" },
          sessionId,
        );
        await this.#readStream(sessionId, String(printed["stream"]), files.written);
      });
      return this.#finish(files, target, "PDF file", isPdfFile);
    } finally {
      removeFile(files.html);
      removeFile(files.written);
    }
  }

  /** This function reads a stream of the protocol to a file, part by part, and closes the stream. */
  async #readStream(sessionId: string, handle: string, path: string): Promise<void> {
    const file = await open(path, "w");
    try {
      for (;;) {
        const part = await this.#send("IO.read", { handle, size: READ_BYTES }, sessionId);
        const data = typeof part["data"] === "string" ? part["data"] : "";
        if (data.length > 0) await file.write(Buffer.from(data, part["base64Encoded"] === true ? "base64" : "utf8"));
        if (part["eof"] === true) break;
      }
    } finally {
      await file.close();
      await this.#send("IO.close", { handle }, sessionId).catch(() => {});
    }
  }

  /** This function runs a script in the target of `sessionId`, and gives its value as JSON data. */
  async #evaluate(sessionId: string, expression: string): Promise<unknown> {
    const answer = await this.#send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (answer["exceptionDetails"] !== undefined) throw new Error(`The script of the page failed: ${scriptError(answer["exceptionDetails"])}`);
    return (answer["result"] as { value?: unknown } | undefined)?.value;
  }

  /** This function runs a script until its value is true. A closed tab and a stopped browser give an error to the next read. */
  async #waitFor(sessionId: string, expression: string, options: PageWaitOptions): Promise<unknown> {
    const { timeout, every = WAIT_EVERY_MS } = options;
    const end = timeout === undefined ? Number.POSITIVE_INFINITY : performance.now() + timeout;
    const late = `The page did not get to the state in ${timeout} ms: ${expression}`;
    const read = (): Promise<unknown> => this.#evaluate(sessionId, expression);
    for (;;) {
      let value: unknown;
      try {
        // A promise of the page that does not settle also stops here. A read near the limit, and with a limit of 0, has a short time to answer
        value = await (timeout === undefined ? read() : deadline(read, Math.max(WAIT_EVERY_MS, end - performance.now()), undefined, late));
      } catch (error) {
        // The next page answers the next read
        if (!(error instanceof CdpError && PAGE_WENT.test(error.message))) throw error;
      }
      if (value) return value;
      if (performance.now() >= end) throw new Error(late);
      await new Promise((next) => setTimeout(next, every));
    }
  }

  async page<T>(source: PageSource, use: (page: SessionPage) => Promise<T>, options: SessionUseOptions = {}): Promise<T> {
    checkSource(source, "page");
    const size = screenshotSizeOf(options.size);
    this.#checkOpen();
    const files = this.#nextFiles(".txt");
    try {
      const url = pageAddress(source, files.html);
      return await this.#page(options, async (sessionId) => {
        await this.#send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: this.#scale, mobile: false }, sessionId);
        await this.#load(sessionId, url, options.errorPage);
        return use({
          send: (method, params = {}) => this.#send(method, params, sessionId),
          evaluate: <V>(expression: string) => this.#evaluate(sessionId, expression) as Promise<V>,
          waitFor: <V>(expression: string, wait: PageWaitOptions = {}) => this.#waitFor(sessionId, expression, wait) as Promise<V>,
          text: async () => String(await this.#evaluate(sessionId, TEXT_SCRIPT)),
        });
      });
    } finally {
      removeFile(files.html);
    }
  }

  async screenshot(source: PageSource, output: string, options: SessionScreenshotOptions = {}): Promise<RenderScreenshotResult> {
    checkSource(source, "screenshot");
    const format = screenshotFormatOf(output, options.format);
    const size = screenshotSizeOf(options.size);
    const { budget, errorPage } = options;
    checkScreenshotBudget(budget);
    this.#checkOpen();
    const target = resolve(output);
    const files = this.#nextFiles(`.${format}`);
    try {
      const url = pageAddress(source, files.html);
      await this.#page(options, async (sessionId) => {
        await this.#send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: this.#scale, mobile: false }, sessionId);
        await this.#load(sessionId, url, errorPage);
        if (budget !== undefined) await this.#spend(sessionId, budget);
        const shot = await this.#send("Page.captureScreenshot", { format }, sessionId);
        const file = await open(files.written, "w");
        try {
          await file.write(Buffer.from(typeof shot["data"] === "string" ? shot["data"] : "", "base64"));
        } finally {
          await file.close();
        }
      });
      return { ...this.#finish(files, target, `${format.toUpperCase()} file`, (path) => isImageFile(path, format)), format };
    } finally {
      removeFile(files.html);
      removeFile(files.written);
    }
  }

  close(): Promise<void> {
    this.#closing ??= (async () => {
      this.#signal?.removeEventListener("abort", this.#onAbort);
      let answered = false;
      if (this.#connection.closed === undefined) {
        answered = await deadline(() => this.#connection.send("Browser.close"), CLOSE_GRACE_MS, undefined, "").then(
          () => true,
          () => false,
        );
      }
      this.#connection.fail(new Error("The browser session is closed"));
      // A browser that answered Browser.close stops by itself. After a cancel or an error, the process tree stops sooner
      await this.#connection.transport.close(answered ? CLOSE_GRACE_MS : KILL_GRACE_MS);
      removeFolder(this.#work);
    })();
    return this.#closing;
  }
}

/**
 * This function starts one headless browser for many pages, and waits until it answers. It throws
 * when it finds no browser, when the browser does not start in the time limit, and after a cancel.
 * Close the session with `close()`, or use `withBrowserSession`.
 */
export async function openBrowserSession(options: BrowserSessionOptions = {}): Promise<BrowserSession> {
  const browser = requireBrowser(options);
  if (options.signal?.aborted === true) throw new Error(CANCELLED);
  const work = mkdtempSync(join(options.folder ?? tmpdir(), "procedures-session-"));
  let session: Session;
  try {
    session = new Session(browser, work, options);
  } catch (error) {
    removeFolder(work);
    throw error;
  }
  try {
    await session.start();
  } catch (error) {
    await session.close();
    throw error;
  }
  return session;
}

/**
 * This function opens a browser session, gives it to `use`, and closes the session, also when
 * `use` throws. It gives the value of `use`.
 */
export async function withBrowserSession<T>(options: BrowserSessionOptions, use: (session: BrowserSession) => Promise<T>): Promise<T> {
  const session = await openBrowserSession(options);
  try {
    return await use(session);
  } finally {
    await session.close();
  }
}
