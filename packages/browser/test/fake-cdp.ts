/**
 * A fake browser for the tests of the session and of the screenshot: a transport that answers the
 * messages of the Chrome DevTools Protocol, as Chrome does.
 */

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BrowserLauncher, CdpTransport } from "../src/cdp.js";
import { BrowserExitError } from "../src/errors.js";

export interface Sent {
  readonly id: number;
  readonly method: string;
  readonly params: Record<string, unknown>;
  readonly sessionId?: string;
}

export const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

/** A navigation that a page starts by itself after its load event. */
export interface FakeRedirect {
  /** The address of the next page. */
  readonly to: string;
  /** The seconds of a meta refresh. Without it, a script starts the navigation. */
  readonly refresh?: number;
  /** When true, the address gives a download, so the browser makes no new document. */
  readonly download?: boolean;
  /** When true, the next page does not come. */
  readonly stuck?: boolean;
  /** When true, the page stops its refresh before the refresh starts. */
  readonly cleared?: boolean;
}

/** The behavior of the fake browser. */
export interface FakeSettings {
  /** The content of each PDF file, from the address of its page. */
  pdf?: (url: string, loads: readonly string[]) => string;
  /** The methods that get no answer. */
  hang?: ReadonlySet<string>;
  /** The methods that get an error. */
  refuse?: ReadonlySet<string>;
  /**
   * The error text of each navigation, from the address. As Chrome does, the browser then loads its error page with a loader of its own.
   * For `net::ERR_ABORTED` (a download, or an answer with no content) it loads no page.
   */
  navigationError?: (url: string) => string | undefined;
  /** The HTTP status of each address (default: 200). */
  status?: (url: string) => number;
  /** The navigation that the page of an address starts by itself. */
  redirect?: (url: string) => FakeRedirect | undefined;
  /** The dialog that each page opens before its load event. The load event then waits for the answer. */
  dialog?: "alert" | "confirm" | "prompt" | "beforeunload";
  /** The errors of the scripts of each page. */
  exceptions?: readonly string[];
  /**
   * The result of each read of an expression: a value, or the class of an error. The argument counts the reads.
   * With `opens`, the page opens that address before the answer, and its load event comes 250 ms later, after the next read.
   */
  evaluate?: (read: number, expression: string) => { readonly value: unknown; readonly opens?: string } | { readonly error: string } | { readonly refused: string };
  /** The text of the syntax error that the compiler of the browser gives for each expression. */
  badSyntax?: string;
  /** When true, the virtual time of the page does not end. */
  noBudgetEnd?: boolean;
  /** When true, the load event comes before the answer of Page.navigate. */
  loadFirst?: boolean;
  /** The size of each part of a stream, in bytes. */
  part?: number;
  /** When true, the page does not fire its load event. */
  noLoad?: boolean;
  /** The time before the answer of each method, in milliseconds. */
  delay?: ReadonlyMap<string, number>;
  /** When true, the stream gives text, not base64, and its last part has no data. */
  plain?: boolean;
  /** When true, the screenshot has no data. */
  noShotData?: boolean;
}

/** A fake browser: a transport that answers the messages of the protocol, as Chrome does. */
export class FakeBrowser implements CdpTransport {
  readonly sent: Sent[] = [];
  readonly targets = new Set<string>();
  readonly closedTargets: string[] = [];
  /** The targets and their browser contexts. A target of the shared profile has no context. */
  readonly contextOf = new Map<string, string | undefined>();
  readonly contexts = new Set<string>();
  /** The answers to the dialogs, in order. */
  readonly dialogs: unknown[] = [];
  readonly urls: string[] = [];
  /** The address of each page whose load event came, in order. */
  readonly loads: string[] = [];
  readonly pages: string[] = [];
  closedWith: number | undefined;
  #message: (message: string) => void = () => {};
  #close: (reason: Error) => void = () => {};
  #next = 0;
  #urlOf = new Map<string, string>();
  #targetOf = new Map<string, string>();
  #streams = new Map<string, Buffer>();
  #stopped = false;
  #reads = 0;
  #afterDialog: (() => void) | undefined;

  readonly settings: FakeSettings;

  constructor(settings: FakeSettings = {}) {
    this.settings = settings;
  }

  send(text: string): void {
    const message = JSON.parse(text) as Sent;
    this.sent.push(message);
    const delay = this.settings.delay?.get(message.method);
    if (delay === undefined) setImmediate(() => this.#answer(message));
    else setTimeout(() => this.#answer(message), delay);
  }

  onMessage(listener: (message: string) => void): void {
    this.#message = listener;
  }

  onClose(listener: (reason: Error) => void): void {
    this.#close = listener;
  }

  async close(grace: number): Promise<void> {
    this.closedWith = grace;
    this.stop("The browser stopped (exit code 0)", 0);
  }

  /** This function acts as the end of the browser process, with the error of `pipeLauncher`. Without an exit code, it is a crash. */
  stop(reason: string, exitCode: number | null = null): void {
    if (this.#stopped) return;
    this.#stopped = true;
    this.#close(new BrowserExitError(reason, exitCode));
  }

  #closeTarget(targetId: string): void {
    this.targets.delete(targetId);
    this.closedTargets.push(targetId);
    for (const [session, target] of this.#targetOf) if (target === targetId) this.#emit("Target.detachedFromTarget", { sessionId: session, targetId });
  }

  #refuse(id: number, message: string): void {
    this.#message(JSON.stringify({ id, error: { code: -32602, message } }));
  }

  /** This function loads one document: its answer, its frame, its scripts, its load event, and then its redirect. */
  #load(url: string, loaderId: string, sessionId: string, isFirst: boolean): () => void {
    this.#urlOf.set(sessionId, url);
    if (/^https?:/.test(url)) {
      const response = { url, status: this.settings.status?.(url) ?? 200 };
      // The answer for an inner frame, and for a picture, are not the answer of the page
      this.#emit("Network.responseReceived", { type: "Document", frameId: "frame-inner", loaderId: "loader-inner", response: { url, status: 500 } }, sessionId);
      this.#emit("Network.responseReceived", { type: "Image", frameId: "frame", loaderId, response: { url, status: 404 } }, sessionId);
      this.#emit("Network.responseReceived", { type: "Document", frameId: "frame", loaderId, response }, sessionId);
    }
    this.#emit("Page.frameNavigated", { frame: { id: "frame", loaderId, url } }, sessionId);
    this.#emit("Page.frameNavigated", { frame: { id: "frame-inner", parentId: "frame", loaderId: "loader-inner", url } }, sessionId);
    for (const text of this.settings.exceptions ?? []) this.#emit("Runtime.exceptionThrown", { exceptionDetails: { text: "Uncaught", exception: { description: text } } }, sessionId);
    const loaded = (): void => {
      if (this.settings.noLoad === true) return;
      this.loads.push(url);
      this.#emit("Page.lifecycleEvent", { frameId: "frame", loaderId, name: "load" }, sessionId);
      const redirect = isFirst ? this.settings.redirect?.(url) : undefined;
      if (redirect !== undefined) this.#redirect(redirect, sessionId);
    };
    return () => {
      if (this.settings.dialog === undefined) return loaded();
      this.#afterDialog = loaded;
      this.#emit("Page.javascriptDialogOpening", { type: this.settings.dialog, message: "Hello", url }, sessionId);
    };
  }

  #redirect({ to, refresh, download, stuck, cleared }: FakeRedirect, sessionId: string): void {
    if (refresh !== undefined) this.#emit("Page.frameScheduledNavigation", { frameId: "frame", delay: refresh, reason: "metaTagRefresh", url: to }, sessionId);
    if (refresh !== undefined && refresh > 0) return;
    const clear = (): void => this.#emit("Page.frameClearedScheduledNavigation", { frameId: "frame" }, sessionId);
    if (cleared === true) return void setTimeout(clear, 20);
    // A script starts its navigation in its own task. The browser starts a refresh later
    const start = (): void => {
      this.#emit("Page.frameRequestedNavigation", { frameId: "frame", reason: refresh === undefined ? "scriptInitiated" : "metaTagRefresh", url: to, disposition: "currentTab" }, sessionId);
      if (refresh !== undefined) clear();
      setTimeout(() => {
        if (stuck === true) return;
        if (download === true) return this.#emit("Page.frameStoppedLoading", { frameId: "frame" }, sessionId);
        this.urls.push(to);
        setImmediate(this.#load(to, `loader-${++this.#next}`, sessionId, false));
      }, 5);
    };
    if (refresh === undefined) start();
    else setTimeout(start, 0);
  }

  /** The methods that the session sent, in order. */
  methods(): string[] {
    return this.sent.map((each) => each.method);
  }

  #emit(method: string, params: Record<string, unknown>, sessionId?: string): void {
    if (!this.#stopped) this.#message(JSON.stringify(sessionId === undefined ? { method, params } : { method, params, sessionId }));
  }

  #reply(id: number, result: Record<string, unknown>, sessionId?: string): void {
    if (!this.#stopped) this.#message(JSON.stringify({ id, result, ...(sessionId === undefined ? {} : { sessionId }) }));
  }

  #answer({ id, method, params, sessionId }: Sent): void {
    if (this.#stopped || this.settings.hang?.has(method) === true) return;
    if (this.settings.refuse?.has(method) === true) {
      this.#message(JSON.stringify({ id, error: { code: -32000, message: `${method} failed` } }));
      return;
    }
    const n = ++this.#next;
    switch (method) {
      case "Browser.getVersion":
        return this.#reply(id, { product: "FakeChrome/1.0" });
      case "Browser.close":
        this.#reply(id, {});
        return this.stop("The browser stopped (exit code 0)", 0);
      case "Target.createBrowserContext": {
        const browserContextId = `context-${n}`;
        this.contexts.add(browserContextId);
        return this.#reply(id, { browserContextId });
      }
      case "Target.disposeBrowserContext": {
        const context = String(params["browserContextId"]);
        if (!this.contexts.delete(context)) return this.#refuse(id, `Failed to find context with id ${context}`);
        // The end of a context closes each of its targets
        for (const targetId of [...this.targets]) if (this.contextOf.get(targetId) === context) this.#closeTarget(targetId);
        return this.#reply(id, {});
      }
      case "Target.createTarget": {
        const context = params["browserContextId"] as string | undefined;
        if (context !== undefined && !this.contexts.has(context)) return this.#refuse(id, `Failed to find browser context with id ${context}`);
        const targetId = `target-${n}`;
        this.targets.add(targetId);
        this.contextOf.set(targetId, context);
        return this.#reply(id, { targetId });
      }
      case "Target.attachToTarget": {
        const session = `session-${n}`;
        this.#targetOf.set(session, String(params["targetId"]));
        return this.#reply(id, { sessionId: session });
      }
      case "Target.closeTarget": {
        const targetId = String(params["targetId"]);
        if (!this.targets.has(targetId)) return this.#refuse(id, "No target with given id found");
        this.#closeTarget(targetId);
        return this.#reply(id, { success: true });
      }
      case "Page.navigate": {
        const url = String(params["url"]);
        this.urls.push(url);
        if (url.startsWith("file:") && existsSync(fileURLToPath(url))) this.pages.push(readFileSync(fileURLToPath(url), "utf8"));
        const error = this.settings.navigationError?.(url);
        const loaderId = `loader-${n}`;
        // A download and an answer with no content: the browser stays on the page before, so no load event comes
        if (error === "net::ERR_ABORTED") return this.#reply(id, { frameId: "frame", loaderId, errorText: error }, sessionId);
        // The initial page of the target also loads: a load with another loader is not the load of this page
        this.#emit("Page.lifecycleEvent", { frameId: "frame", loaderId: "loader-blank", name: "load" }, sessionId);
        // An event of another kind, and the load of another target, are not the load of this page
        this.#emit("Page.lifecycleEvent", { frameId: "frame", loaderId, name: "init" }, sessionId);
        this.#emit("Page.lifecycleEvent", { frameId: "frame", loaderId, name: "load" }, "session-other");
        this.#emit("Target.detachedFromTarget", { sessionId: "session-other", targetId: "target-other" });
        // Chrome sends the events of the document before or after the answer of the call
        const reply = (): void => this.#reply(id, { frameId: "frame", loaderId, ...(error === undefined ? {} : { errorText: error }) }, sessionId);
        if (this.settings.loadFirst !== true) reply();
        const load = this.#load(error === undefined ? url : "chrome-error://chromewebdata/", loaderId, sessionId!, true);
        if (this.settings.loadFirst !== true) return void setImmediate(load);
        load();
        return reply();
      }
      case "Page.handleJavaScriptDialog": {
        this.dialogs.push(params["accept"]);
        this.#reply(id, {}, sessionId);
        const then = this.#afterDialog;
        this.#afterDialog = undefined;
        return then?.();
      }
      case "Runtime.compileScript": {
        const description = this.settings.badSyntax;
        return this.#reply(id, description === undefined ? {} : { exceptionDetails: { text: "Uncaught", exception: { className: "SyntaxError", description } } }, sessionId);
      }
      case "Runtime.evaluate": {
        const expression = String(params["expression"]);
        if (expression === "0") return this.#reply(id, { result: { type: "number", value: 0 } }, sessionId);
        const read = this.settings.evaluate?.(++this.#reads, expression) ?? { value: true };
        if ("refused" in read) return this.#refuse(id, read.refused);
        if ("opens" in read && read.opens !== undefined) setTimeout(this.#load(read.opens, `loader-${++this.#next}`, sessionId!, false), 250);
        if ("value" in read) return this.#reply(id, { result: { type: typeof read.value, value: read.value } }, sessionId);
        return this.#reply(id, { result: { type: "object", subtype: "error" }, exceptionDetails: { text: "Uncaught", exception: { className: read.error, description: `${read.error}: made up` } } }, sessionId);
      }
      case "Page.printToPDF": {
        const url = this.#urlOf.get(sessionId!) ?? "";
        const handle = `stream-${n}`;
        this.#streams.set(handle, Buffer.from(this.settings.pdf?.(url, this.loads) ?? `%PDF-1.7\n% ${url}\n%%EOF\n`, "latin1"));
        return this.#reply(id, { stream: handle }, sessionId);
      }
      case "IO.read": {
        const handle = String(params["handle"]);
        const rest = this.#streams.get(handle) ?? Buffer.alloc(0);
        const size = Math.min(this.settings.part ?? Number(params["size"]), Number(params["size"]));
        const part = rest.subarray(0, size);
        this.#streams.set(handle, rest.subarray(size));
        if (this.settings.plain === true) {
          return this.#reply(id, part.length === 0 ? { eof: true } : { base64Encoded: false, data: part.toString("utf8"), eof: false }, sessionId);
        }
        return this.#reply(id, { base64Encoded: true, data: part.toString("base64"), eof: rest.length <= size }, sessionId);
      }
      case "Emulation.setVirtualTimePolicy": {
        // The end of a short budget comes before the answer of the call. The end of another page is not the end of this page
        this.#emit("Emulation.virtualTimeBudgetExpired", {}, "session-other");
        if (this.settings.noBudgetEnd !== true) this.#emit("Emulation.virtualTimeBudgetExpired", {}, sessionId);
        return this.#reply(id, { virtualTimeTicksBase: 0 }, sessionId);
      }
      case "Page.captureScreenshot":
        return this.#reply(id, this.settings.noShotData === true ? {} : { data: PNG.toString("base64") }, sessionId);
      default:
        return this.#reply(id, {}, sessionId);
    }
  }
}

/** A launcher that gives one fake browser, and records each start. */
export function fakeLauncher(settings: FakeSettings = {}): { launcher: BrowserLauncher; browsers: FakeBrowser[]; argv: (readonly string[])[] } {
  const browsers: FakeBrowser[] = [];
  const argv: (readonly string[])[] = [];
  const launcher: BrowserLauncher = (_program, args) => {
    argv.push(args);
    const browser = new FakeBrowser(settings);
    browsers.push(browser);
    return browser;
  };
  return { launcher, browsers, argv };
}
