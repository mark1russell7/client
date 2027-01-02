/**
 * A browser session: one headless launch of the browser for many pages. Each page opens in a new
 * target (a tab) over the Chrome DevTools Protocol, and the target closes after its file. Thus a
 * print of 143 pages starts one browser, not 143 browsers.
 *
 * With `sharedStorage: false`, each page has its own cookies, storage and cache, in a browser context of its own.
 *
 * The session prints a PDF file with no header and no footer, with the page size of the CSS and with the backgrounds. Options
 * change these settings. The session can also take a screenshot.
 */

import { open, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { realClock, type Clock } from "@mark1russell7/algebra/clock";
import { timeLimitFault } from "@procedures/shell/command";
import type { FindBrowserOptions } from "./browser.js";
import { CdpConnection, pipeLauncher, type BrowserLauncher } from "./cdp.js";
import { checkTimeout, withDeadline } from "./deadline.js";
import { BrowserError, cancelledError } from "./errors.js";
import { placeFile, removeFolder, temporaryFolder, writtenSize } from "./files.js";
import { HEADLESS_FLAGS } from "./flags.js";
import { PageTab, type PageSettings } from "./page-tab.js";
import { hasPdfHeader } from "./pdf-pages.js";
import { checkPolicyOptions, openPolicyGate, type HostPolicyOptions, type PolicyGate } from "./policy.js";
import { DEFAULT_TIMEOUT_MS, requireBrowser, type PageFacts, type RenderResult } from "./run.js";
import type { RenderScreenshotResult } from "./screenshot.js";
import { checkScreenshotBudget, hasImageSignature, SCREENSHOT_EXTENSIONS, screenshotFormatOf, screenshotSizeOf, type ScreenshotFormat, type ScreenshotSize } from "./screenshot-format.js";
import { measured, type RenderKind } from "./signals.js";
import { pageAddress, sourceOf, type PageSource } from "./source.js";

export type { PageSettings } from "./page-tab.js";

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
export interface BrowserSessionOptions extends FindBrowserOptions, HostPolicyOptions {
  /** More flags for the browser, after the default flags. */
  readonly args?: readonly string[] | undefined;
  /**
   * The time limit of each page, in milliseconds (default: 60000). 0 and `Infinity` mean no limit. The start of the browser has the
   * same limit.
   */
  readonly timeout?: number | undefined;
  /** When the signal aborts, the session closes. Each pending page gets an error, and the reason of the signal is its cause. */
  readonly signal?: AbortSignal | undefined;
  /** The clock of the time limits and of the waits (default: the real clock). A test gives a fake clock. */
  readonly clock?: Clock | undefined;
  /** The folder that gets the temporary folder of the profile. The default is the temporary folder of the system. */
  readonly folder?: string | undefined;
  /**
   * With `false`, each page has its own cookies and its own storage, in a browser context of its own. With `true`, all the pages use
   * the one profile of the session, so a page sees the login of an earlier page. The default is `true`. A later version with
   * a break changes it to `false`, so give the value that the work needs.
   */
  readonly sharedStorage?: boolean | undefined;
  /** The function that starts the browser (default: a start with `--remote-debugging-pipe`). The tests give their own. */
  readonly launcher?: BrowserLauncher | undefined;
}

/** The options of one page of a session. */
export interface SessionPageOptions extends PageSettings {
  /** The time limit of this page, in milliseconds. The default is the `timeout` of the session. 0 and `Infinity` mean no limit. */
  readonly timeout?: number | undefined;
  /** When the signal aborts, the work on this page stops, and the target closes. */
  readonly signal?: AbortSignal | undefined;
}

/** The size of a sheet of paper, in inches. A4 is 8.27 by 11.69, and US Letter is 8.5 by 11. */
export interface PaperSize {
  readonly width: number;
  readonly height: number;
}

/** The settings of a print. */
export interface PrintSettings extends PageSettings {
  /**
   * The HTML text of the header of each sheet. An element with the class `date`, `title`, `url`, `pageNumber` or `totalPages` gets
   * that value. Give a `font-size` in its style, because the default size is 0. The margin of the page must have space for it.
   */
  readonly header?: string | undefined;
  /** The HTML text of the footer of each sheet, with the rules of `header`. */
  readonly footer?: string | undefined;
  /** The size of the sheet. Without it, the `@page` rule of the CSS gives the size, else the size is US Letter. */
  readonly paper?: PaperSize | undefined;
}

/** The options of a print of a session. */
export interface SessionPrintOptions extends SessionPageOptions, PrintSettings {}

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

/** One headless browser that prints many pages. */
export interface BrowserSession {
  /** The browser program. */
  readonly browser: string;
  /**
   * The number of browser processes that the session started. The value is always 1.
   *
   * @deprecated A session starts one browser, so the value tells nothing. The version 1.0.0, or the first version after
   * 2027-12-31, removes it.
   */
  readonly launches: number;
  /**
   * This function prints a page to a PDF file at `output`, in a new target. It gives the path and
   * the size of the file. An existing output file changes only after the check of the new file.
   */
  printPdf(source: PageSource, output: string, options?: SessionPrintOptions): Promise<RenderResult>;
  /** This function takes a screenshot of a page in a new target, and writes it to `output`. */
  screenshot(source: PageSource, output: string, options?: SessionScreenshotOptions): Promise<RenderScreenshotResult>;
  /** This function stops the browser and its process tree, and removes the temporary profile. A second call does nothing. */
  close(): Promise<void>;
}

/**
 * This function gives the argv of the browser of a session. The argv has the headless flags, the
 * pipe of the protocol, the profile folder and the extra flags. The first page is `about:blank`.
 */
export function sessionArgs(profile: string, extra: readonly string[] = []): string[] {
  return [...HEADLESS_FLAGS, "--remote-debugging-pipe", `--user-data-dir=${profile}`, ...extra, "about:blank"];
}

/** This function removes a temporary file. A file that Windows holds stays in the session folder, and goes with it. */
async function removeFile(path: string): Promise<void> {
  await rm(path, { force: true }).catch(() => undefined);
}

/** The flag that sets the number of pixels of the picture for each CSS pixel. */
const SCALE_FLAG = "--force-device-scale-factor=";

/** This function gives the scale of the flag `--force-device-scale-factor` in the flags of the browser. The default is 1. */
function deviceScale(args: readonly string[]): number {
  const value = Number(args.findLast((arg) => arg.startsWith(SCALE_FLAG))?.slice(SCALE_FLAG.length));
  return Number.isFinite(value) && value > 0 ? value : 1;
}

/** This function throws for the limits of a page that are not limits. */
function checkPageOptions({ timeout, loadMs }: SessionPageOptions): void {
  checkTimeout(timeout);
  const fault = timeLimitFault("loadMs", loadMs);
  if (fault !== undefined) throw new RangeError(fault);
}

/** An empty header or footer. The browser prints its own one for an empty text. */
const NO_TEMPLATE = "<span></span>";

/** This function gives the parameters of `Page.printToPDF`, and throws for a paper with a side that is not a positive number. */
function printParams({ header, footer, paper }: PrintSettings): Record<string, unknown> {
  const isSide = (side: unknown): boolean => typeof side === "number" && side > 0 && side < Infinity;
  if (paper !== undefined && !(isSide(paper.width) && isSide(paper.height))) throw new RangeError("The width and the height of the paper are positive numbers of inches");
  const templates = header === undefined && footer === undefined ? {} : { headerTemplate: header || NO_TEMPLATE, footerTemplate: footer || NO_TEMPLATE };
  return {
    displayHeaderFooter: header !== undefined || footer !== undefined,
    ...templates,
    preferCSSPageSize: paper === undefined,
    ...(paper === undefined ? {} : { paperWidth: paper.width, paperHeight: paper.height }),
    printBackground: true,
    transferMode: "ReturnAsStream",
  };
}

/** The work of a page: the temporary file that it writes, the output and the kind of the file. */
interface PageWork extends RenderKind {
  readonly source: PageSource;
  readonly output: string;
  readonly extension: string;
  readonly noun: string;
  readonly options: SessionPageOptions;
  isValid(head: Buffer): boolean;
  /** This function does the work after the events of the page start: the load, then the file at `written`. */
  make(tab: PageTab, url: string, written: string): Promise<PageFacts>;
}

class Session implements BrowserSession {
  readonly browser: string;
  readonly launches = 1;
  #pages = 0;
  #closing: Promise<void> | undefined;
  readonly #work: string;
  readonly #timeout: number;
  readonly #scale: number;
  readonly #connection: CdpConnection;
  readonly #signal: AbortSignal | undefined;
  readonly #clock: Clock;
  readonly #gate: PolicyGate;
  readonly #sharedStorage: boolean;
  readonly #onAbort = (): void => {
    this.#connection.fail(cancelledError(this.#signal));
    void this.close();
  };

  constructor(browser: string, work: string, options: BrowserSessionOptions, gate: PolicyGate) {
    this.browser = browser;
    this.#work = work;
    this.#gate = gate;
    this.#timeout = options.timeout ?? DEFAULT_TIMEOUT_MS;
    this.#scale = deviceScale(options.args ?? []);
    this.#signal = options.signal;
    this.#clock = options.clock ?? realClock;
    this.#sharedStorage = options.sharedStorage ?? true;
    const launch = options.launcher ?? pipeLauncher;
    const transport = launch(browser, sessionArgs(join(work, "profile"), [...gate.args, ...(options.args ?? [])]));
    this.#connection = new CdpConnection(transport);
    this.#signal?.addEventListener("abort", this.#onAbort, { once: true });
  }

  /** This function waits until the browser answers. When the browser does not start, the function stops it and throws. */
  async start(): Promise<void> {
    const limits = { timeout: this.#timeout, signal: this.#signal, clock: this.#clock, late: `The browser did not start in ${this.#timeout} ms` };
    try {
      await withDeadline(limits, () => this.#connection.send("Browser.getVersion"));
    } catch (error) {
      // A browser that does not answer does not answer Browser.close too, so the close goes directly to the stop of the process tree
      this.#connection.fail(error as Error);
      await this.close();
      throw error;
    }
  }

  #checkOpen(): void {
    if (this.#closing !== undefined) throw this.#signal?.aborted === true ? cancelledError(this.#signal) : new BrowserError("CLOSED", "The browser session is closed");
    const closed = this.#connection.closed;
    if (closed !== undefined) throw closed;
  }

  /** This function sends a call that ends a page or the browser. It does not throw, and it waits at most `CLOSE_GRACE_MS`. It tells if the browser answered. */
  async #sendEnd(method: string, params: Record<string, unknown> = {}): Promise<boolean> {
    if (this.#connection.closed !== undefined) return false;
    return withDeadline({ timeout: CLOSE_GRACE_MS, clock: this.#clock, late: `${method} had no answer` }, () => this.#connection.send(method, params)).then(
      () => true,
      () => false,
    );
  }

  /**
   * This function opens a new target, gives its tab to `work`, and closes the target, also after an error. At the time limit or
   * after a cancel, the target closes at once.
   */
  async #page<T>(options: SessionPageOptions, work: (tab: PageTab) => Promise<T>): Promise<T> {
    const timeout = options.timeout ?? this.#timeout;
    let closePage: (() => Promise<unknown>) | undefined;
    let abandoned = false;
    const task = async (): Promise<T> => {
      let tab: PageTab | undefined;
      try {
        let browserContextId: unknown;
        if (!this.#sharedStorage) {
          ({ browserContextId } = await this.#connection.send("Target.createBrowserContext", { disposeOnDetach: true }));
          closePage = () => this.#sendEnd("Target.disposeBrowserContext", { browserContextId });
        }
        // A target that comes after the time limit closes at once, with no work
        const stop = (): void => {
          if (abandoned) throw new BrowserError("CLOSED", "The page was abandoned");
        };
        stop();
        const { targetId } = await this.#connection.send("Target.createTarget", { url: "about:blank", ...(this.#sharedStorage ? {} : { browserContextId }) });
        // The end of a browser context also closes its target
        if (this.#sharedStorage) closePage = () => this.#sendEnd("Target.closeTarget", { targetId });
        stop();
        const { sessionId } = await this.#connection.send("Target.attachToTarget", { targetId, flatten: true });
        tab = new PageTab(this.#connection, String(sessionId), this.#clock);
        return await work(tab);
      } finally {
        tab?.leave();
        await closePage?.();
      }
    };
    const started = (): Promise<T> => {
      const running = task();
      // After the time limit, the task ends with the error of the closed target. Nobody reads that error
      running.catch(() => undefined);
      return running;
    };
    try {
      return await withDeadline({ timeout, signal: options.signal, clock: this.#clock, late: `The page did not finish in ${timeout} ms` }, started);
    } catch (error) {
      abandoned = true;
      await closePage?.();
      throw error;
    }
  }

  /** This function does the work of one page in its span, checks the temporary file, puts it at `output`, and removes the temporary files. */
  async #render({ source, output, extension, noun, options, isValid, make, ...kind }: PageWork): Promise<RenderResult> {
    checkPageOptions(options);
    this.#checkOpen();
    const target = resolve(output);
    this.#pages += 1;
    const html = join(this.#work, `page-${this.#pages}.html`);
    const written = join(this.#work, `page-${this.#pages}${extension}`);
    return measured("page", kind, async () => {
      try {
        const url = await pageAddress(source, html);
        const facts = await this.#page(options, async (tab) => {
          await tab.open();
          return { ...(await make(tab, url, written)), ...tab.facts() };
        });
        this.#gate.check(url);
        const bytes = await writtenSize(written, noun);
        await placeFile({ written, output: target, noun, isValid });
        return { path: target, bytes, browser: this.browser, ...facts };
      } finally {
        await removeFile(html);
        await removeFile(written);
      }
    });
  }

  async printPdf(source: PageSource, output: string, options: SessionPrintOptions = {}): Promise<RenderResult> {
    const params = printParams(options);
    return this.#render({
      kind: "pdf",
      format: "pdf",
      source: sourceOf(source, "printPdf"),
      output,
      extension: ".pdf",
      noun: "PDF file",
      options,
      isValid: hasPdfHeader,
      make: async (tab, url, written) => {
        const facts = await tab.load(url, options, false);
        const printed = await tab.send("Page.printToPDF", params);
        await this.#readStream(tab, String(printed["stream"]), written);
        return facts;
      },
    });
  }

  /** This function reads a stream of the protocol to a file, part by part, and closes the stream. */
  async #readStream(tab: PageTab, handle: string, path: string): Promise<void> {
    const file = await open(path, "w");
    try {
      for (;;) {
        const part = await tab.send("IO.read", { handle, size: READ_BYTES });
        const data = typeof part["data"] === "string" ? part["data"] : "";
        if (data.length > 0) await file.write(Buffer.from(data, part["base64Encoded"] === true ? "base64" : "utf8"));
        if (part["eof"] === true) break;
      }
    } finally {
      await file.close();
      await tab.send("IO.close", { handle }).catch(() => undefined);
    }
  }

  /** This function gives the page `budget` milliseconds of virtual time, and waits for the end of that time. */
  async #spend(tab: PageTab, budget: number): Promise<void> {
    const spent = Promise.withResolvers<void>();
    // The end of a short budget can come before the answer of the call, so the listener comes first
    tab.on("Emulation.virtualTimeBudgetExpired", () => spent.resolve());
    await tab.send("Emulation.setVirtualTimePolicy", { policy: "pauseIfNetworkFetchesPending", budget, maxVirtualTimeTaskStarvationCount: STARVATION_COUNT });
    await tab.wait(spent.promise, "The page closed before the end of its time budget");
  }

  async screenshot(source: PageSource, output: string, options: SessionScreenshotOptions = {}): Promise<RenderScreenshotResult> {
    const format = screenshotFormatOf(output, options.format);
    const size = screenshotSizeOf(options.size);
    const { budget, errorPage = false } = options;
    checkScreenshotBudget(budget);
    const result = await this.#render({
      kind: "screenshot",
      format,
      source: sourceOf(source, "screenshot"),
      output,
      extension: SCREENSHOT_EXTENSIONS[format],
      noun: `${format.toUpperCase()} file`,
      options,
      isValid: (head) => hasImageSignature(head, format),
      make: async (tab, url, written) => {
        await tab.send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: this.#scale, mobile: false });
        const facts = await tab.load(url, options, errorPage);
        if (budget !== undefined) await this.#spend(tab, budget);
        const shot = await tab.send("Page.captureScreenshot", { format });
        await writeFile(written, Buffer.from(typeof shot["data"] === "string" ? shot["data"] : "", "base64"));
        return facts;
      },
    });
    return { ...result, format };
  }

  close(): Promise<void> {
    this.#closing ??= (async () => {
      this.#signal?.removeEventListener("abort", this.#onAbort);
      const answered = await this.#sendEnd("Browser.close");
      this.#connection.fail(new BrowserError("CLOSED", "The browser session is closed"));
      // A browser that answered Browser.close stops by itself. After a cancel or an error, the process tree stops sooner
      await this.#connection.transport.close(answered ? CLOSE_GRACE_MS : KILL_GRACE_MS);
      await this.#gate.close();
      await removeFolder(this.#work);
    })();
    return this.#closing;
  }
}

/**
 * This function starts one headless browser for many pages, and waits until it answers. It throws
 * when it finds no browser, when the browser does not start in the time limit, and after a cancel.
 * Close the session with `close()`, or use `withBrowserSession`.
 *
 * With the option `hostPolicy`, each request of each page goes through one policy proxy. The proxy stops with the session.
 */
export async function openBrowserSession(options: BrowserSessionOptions = {}): Promise<BrowserSession> {
  checkPolicyOptions(options);
  checkTimeout(options.timeout);
  const browser = requireBrowser(options);
  if (options.signal?.aborted === true) throw cancelledError(options.signal);
  const gate = await openPolicyGate(options);
  let session: Session;
  try {
    const work = await temporaryFolder("procedures-session-", options.folder);
    try {
      session = new Session(browser, work, options, gate);
    } catch (error) {
      await removeFolder(work);
      throw error;
    }
  } catch (error) {
    await gate.close();
    throw error;
  }
  await session.start();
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
