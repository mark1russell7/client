/**
 * A fake browser for the tests of the session and of the screenshot: a transport that answers the
 * messages of the Chrome DevTools Protocol, as Chrome does.
 */

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BrowserLauncher, CdpTransport } from "../src/cdp.js";

export interface Sent {
  readonly id: number;
  readonly method: string;
  readonly params: Record<string, unknown>;
  readonly sessionId?: string;
}

export const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

/** The behavior of the fake browser. */
export interface FakeSettings {
  /** The content of each PDF file, from the address of its page. */
  pdf?: (url: string) => string;
  /** The methods that get no answer. */
  hang?: ReadonlySet<string>;
  /** The methods that get an error. */
  refuse?: ReadonlySet<string>;
  /** The error text of each navigation, from the address. */
  navigationError?: (url: string) => string | undefined;
  /** When true, a navigation with an error text loads the error page, as Chrome does. */
  errorPage?: boolean;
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
  /** The answer of each script of a page: the result of `Runtime.evaluate`, or the message of an error of the protocol. `null` gives no answer. */
  script?: (expression: string, url: string) => Record<string, unknown> | string | null;
}

/** A fake browser: a transport that answers the messages of the protocol, as Chrome does. */
export class FakeBrowser implements CdpTransport {
  readonly sent: Sent[] = [];
  readonly targets = new Set<string>();
  readonly closedTargets: string[] = [];
  readonly urls: string[] = [];
  readonly pages: string[] = [];
  closedWith: number | undefined;
  #message: (message: string) => void = () => {};
  #close: (reason: Error) => void = () => {};
  #next = 0;
  #urlOf = new Map<string, string>();
  #targetOf = new Map<string, string>();
  #streams = new Map<string, Buffer>();
  #stopped = false;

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
    this.stop("The browser stopped (exit code 0)");
  }

  /** This function acts as a crash of the browser. */
  stop(reason: string): void {
    if (this.#stopped) return;
    this.#stopped = true;
    this.#close(new Error(reason));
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
        return this.stop("The browser stopped (exit code 0)");
      case "Target.createTarget": {
        const targetId = `target-${n}`;
        this.targets.add(targetId);
        return this.#reply(id, { targetId });
      }
      case "Target.attachToTarget": {
        const session = `session-${n}`;
        this.#targetOf.set(session, String(params["targetId"]));
        return this.#reply(id, { sessionId: session });
      }
      case "Target.closeTarget": {
        const targetId = String(params["targetId"]);
        if (!this.targets.delete(targetId)) {
          this.#message(JSON.stringify({ id, error: { code: -32602, message: "No target with given id found" } }));
          return;
        }
        this.closedTargets.push(targetId);
        for (const [session, target] of this.#targetOf) if (target === targetId) this.#emit("Target.detachedFromTarget", { sessionId: session, targetId });
        return this.#reply(id, { success: true });
      }
      case "Page.navigate": {
        const url = String(params["url"]);
        this.urls.push(url);
        if (url.startsWith("file:") && existsSync(fileURLToPath(url))) this.pages.push(readFileSync(fileURLToPath(url), "utf8"));
        const error = this.settings.navigationError?.(url);
        if (error !== undefined && this.settings.errorPage !== true) return this.#reply(id, { frameId: "frame", errorText: error }, sessionId);
        this.#urlOf.set(sessionId!, url);
        const loaderId = `loader-${n}`;
        // The initial page of the target also loads: a load with another loader is not the load of this page
        this.#emit("Page.lifecycleEvent", { frameId: "frame", loaderId: "loader-blank", name: "load" }, sessionId);
        // An event of another kind, and the load of another target, are not the load of this page
        this.#emit("Page.lifecycleEvent", { frameId: "frame", loaderId, name: "init" }, sessionId);
        this.#emit("Page.lifecycleEvent", { frameId: "frame", loaderId, name: "load" }, "session-other");
        this.#emit("Target.detachedFromTarget", { sessionId: "session-other", targetId: "target-other" });
        const load = (): void => {
          if (this.settings.noLoad !== true) this.#emit("Page.lifecycleEvent", { frameId: "frame", loaderId, name: "load" }, sessionId);
        };
        if (this.settings.loadFirst === true) load();
        this.#reply(id, { frameId: "frame", loaderId, ...(error === undefined ? {} : { errorText: error }) }, sessionId);
        if (this.settings.loadFirst !== true) setImmediate(load);
        return;
      }
      case "Page.printToPDF": {
        const url = this.#urlOf.get(sessionId!) ?? "";
        const handle = `stream-${n}`;
        this.#streams.set(handle, Buffer.from(this.settings.pdf?.(url) ?? `%PDF-1.7\n% ${url}\n%%EOF\n`, "latin1"));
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
      case "Runtime.evaluate": {
        const answer = this.settings.script === undefined ? undefined : this.settings.script(String(params["expression"]), this.#urlOf.get(sessionId!) ?? "");
        if (answer === null) return;
        if (answer === undefined) return this.#reply(id, { result: { type: "undefined" } }, sessionId);
        if (typeof answer === "string") return this.#message(JSON.stringify({ id, error: { code: -32000, message: answer }, sessionId }));
        return this.#reply(id, answer, sessionId);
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
