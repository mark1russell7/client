/**
 * The load of a page (`PageWatch`) against a scripted page: the test sends the events of the protocol in the order
 * of Chrome. The integration test has the same cases with a real browser.
 */

import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, describe, expect, it } from "vitest";
import { CdpConnection } from "./cdp.js";
import { PageWatch } from "./page-load.js";

const SESSION = "session-1";

/** A page whose events come from the test. Each command gets an empty answer, and `Page.navigate` gives its loader. */
class ScriptedPage {
  readonly commands: [string, Record<string, unknown>][] = [];
  navigated: Record<string, unknown> = { frameId: "main", loaderId: "1" };
  readonly #connection: CdpConnection;
  #message: (message: string) => void = () => {};
  #close: (reason: Error) => void = () => {};
  readonly documents: string[] = [];
  readonly watch: PageWatch;

  constructor() {
    this.#connection = new CdpConnection({
      send: (message) => {
        const { id, method, params } = JSON.parse(message) as { id: number; method: string; params: Record<string, unknown> };
        this.commands.push([method, params]);
        setImmediate(() => this.#message(JSON.stringify({ id, result: method === "Page.navigate" ? this.navigated : {}, sessionId: SESSION })));
      },
      onMessage: (listener) => (this.#message = listener),
      onClose: (listener) => (this.#close = listener),
      close: async () => {},
    });
    this.watch = new PageWatch({ connection: this.#connection, sessionId: SESSION, onDocument: (url) => this.documents.push(url) });
  }

  emit(method: string, params: Record<string, unknown> = {}, sessionId: string = SESSION): void {
    this.#message(JSON.stringify({ method, params: { frameId: "main", ...params }, sessionId }));
  }

  /** A new document of the main frame. */
  document(loaderId: string, more: Record<string, unknown> = {}): void {
    this.emit("Page.frameNavigated", { frame: { id: "main", loaderId, url: `http://site/${loaderId}`, ...more } });
  }

  loaded(loaderId: string): void {
    this.emit("Page.lifecycleEvent", { name: "load", loaderId });
    this.emit("Page.frameStoppedLoading");
  }

  /** The browser goes to another document, as after `location.replace()`. */
  leaves(): void {
    this.emit("Page.frameRequestedNavigation", { reason: "scriptInitiated", disposition: "currentTab" });
    this.emit("Page.frameStartedNavigating", { navigationType: "differentDocument" });
  }

  crash(): void {
    this.#close(new Error("The browser stopped"));
  }

  budgets(): unknown[] {
    return this.commands.filter(([method]) => method === "Emulation.setVirtualTimePolicy").map(([, { policy }]) => policy);
  }
}

let watches: PageWatch[] = [];
afterEach(() => {
  for (const watch of watches.splice(0)) watch.close();
});

function scripted(): ScriptedPage {
  const page = new ScriptedPage();
  watches = [...watches, page.watch];
  return page;
}

/** This function tells if a promise has its end after the pending events. */
async function ended(promise: Promise<unknown>): Promise<boolean> {
  return await Promise.race([promise.then(() => true, () => true), sleep(30).then(() => false)]);
}

describe("PageWatch.load", () => {
  it("waits for the load event of the newest document, after a redirect before the load event", async () => {
    const page = scripted();
    const load = page.watch.load("http://site/1", false);
    page.document("1");
    // A child frame and another page do not count
    page.emit("Page.frameNavigated", { frame: { id: "child", parentId: "main", loaderId: "c", url: "http://child/" } });
    page.emit("Page.lifecycleEvent", { name: "load", loaderId: "1" }, "session-2");
    page.emit("Page.lifecycleEvent", { name: "init", loaderId: "1" });
    expect(await ended(load)).toBe(false);
    page.leaves();
    expect(await ended(load)).toBe(false);
    page.document("2");
    expect(await ended(load)).toBe(false);
    page.loaded("2");
    expect(await load).toBeUndefined();
    expect(page.documents).toEqual(["http://site/1", "http://site/2"]);
  });

  it("waits for a refresh with no delay, and not for a later one", async () => {
    const page = scripted();
    const load = page.watch.load("http://site/1", false);
    page.document("1");
    // This is the order of Chrome: it tells of the refresh after the load event
    page.emit("Page.lifecycleEvent", { name: "load", loaderId: "1" });
    expect(await ended(load)).toBe(false);
    page.emit("Page.frameScheduledNavigation", { reason: "metaTagRefresh", delay: 0 });
    page.emit("Page.frameStoppedLoading");
    expect(await ended(load)).toBe(false);
    page.leaves();
    page.document("2");
    page.emit("Page.frameScheduledNavigation", { reason: "metaTagRefresh", delay: 30 });
    page.loaded("2");
    expect(await ended(load)).toBe(true);
  });

  it("ends a short time after the load event when the browser does not tell of the end of the load", async () => {
    const page = scripted();
    const load = page.watch.load("http://site/1", false);
    page.document("1");
    page.emit("Page.lifecycleEvent", { name: "load", loaderId: "1" });
    page.emit("Page.lifecycleEvent", { name: "load", loaderId: "1" });
    expect(await ended(load)).toBe(false);
    expect(await load).toBeUndefined();
  });

  it("ends for a navigation with no new document: another tab, a part of the page, an address with a 204 answer", async () => {
    const inTab = scripted();
    const load = inTab.watch.load("http://site/1", false);
    inTab.document("1");
    inTab.emit("Page.frameRequestedNavigation", { disposition: "newTab" });
    inTab.emit("Page.frameStartedNavigating", { navigationType: "sameDocument" });
    inTab.loaded("1");
    expect(await ended(load)).toBe(true);

    const part = scripted();
    const toPart = part.watch.load("http://site/1", false);
    part.document("1");
    part.emit("Page.frameScheduledNavigation", { reason: "anchorClick", delay: 0 });
    part.loaded("1");
    part.emit("Page.navigatedWithinDocument", { url: "http://site/1#a" });
    expect(await ended(toPart)).toBe(true);

    // The first document has no load event at all: the browser stopped it for an address with no document
    const empty = scripted();
    const toEmpty = empty.watch.load("http://site/1", false);
    empty.document("1");
    empty.leaves();
    empty.emit("Page.frameStoppedLoading", { frameId: "child" });
    expect(await ended(toEmpty)).toBe(false);
    empty.emit("Page.frameStoppedLoading");
    expect(await ended(toEmpty)).toBe(true);
  });

  it("gives an error at once for an address with no document, also with errorPage", async () => {
    for (const errorPage of [true, false]) {
      const page = scripted();
      page.navigated = { frameId: "main", loaderId: "1", errorText: "net::ERR_ABORTED" };
      await expect(page.watch.load("http://site/file.zip", errorPage)).rejects.toThrow("The page http://site/file.zip did not load: net::ERR_ABORTED");
    }
  });

  it("gives the error of a later document: a text with errorPage, else an error", async () => {
    for (const errorPage of [true, false]) {
      const page = scripted();
      const load = page.watch.load("http://site/1", errorPage);
      page.document("1");
      page.leaves();
      page.document("2", { url: "chrome-error://chromewebdata/", unreachableUrl: "http://gone/" });
      page.loaded("2");
      if (errorPage) expect(await load).toBe("the browser did not get http://gone/");
      else await expect(load).rejects.toThrow("The page http://site/1 did not load: the browser did not get http://gone/");
    }
  });

  it("gives an error for a page that opens one document after the other, and after a crash", async () => {
    const page = scripted();
    const load = page.watch.load("http://site/1", false);
    load.catch(() => {});
    for (let n = 1; n <= 21; n++) {
      page.document(String(n));
      page.leaves();
    }
    await expect(load).rejects.toThrow("The page opened more than 20 documents");

    const broken = scripted();
    const stopped = broken.watch.load("http://site/1", false);
    broken.crash();
    await expect(stopped).rejects.toThrow("The browser stopped");
  });
});

describe("the dialogs of a page", () => {
  it("closes each dialog with no, and lets a page go that asks before it", async () => {
    const page = scripted();
    for (const type of ["alert", "confirm", "prompt", "beforeunload"]) page.emit("Page.javascriptDialogOpening", { type });
    const answers = page.commands.map(([method, { accept }]) => [method, accept]);
    expect(answers).toEqual([false, false, false, true].map((accept) => ["Page.handleJavaScriptDialog", accept]));
    page.watch.close();
    page.emit("Page.javascriptDialogOpening", { type: "alert" });
    expect(page.commands).toHaveLength(4);
  });

  it("leaves no unhandled error when the browser stops before it takes the answer", async () => {
    const unhandled: unknown[] = [];
    const note = (error: unknown): void => void unhandled.push(error);
    process.on("unhandledRejection", note);
    const page = scripted();
    page.emit("Page.javascriptDialogOpening", { type: "alert" });
    page.crash();
    await sleep(20);
    process.off("unhandledRejection", note);
    expect(page.commands).toHaveLength(1);
    expect(unhandled).toEqual([]);
  });
});

describe("PageWatch.spend", () => {
  const EXPIRED = "Emulation.virtualTimeBudgetExpired";

  async function opened(): Promise<ScriptedPage> {
    const page = scripted();
    await page.watch.countRequests();
    const load = page.watch.load("http://site/1", true);
    page.document("1");
    page.loaded("1");
    await load;
    return page;
  }

  it("ends with the budget of the page", async () => {
    const page = await opened();
    const spend = page.watch.spend(1000, 60_000);
    expect(await ended(spend)).toBe(false);
    page.emit(EXPIRED);
    expect(await spend).toBeUndefined();
    expect(page.budgets()).toEqual(["pauseIfNetworkFetchesPending"]);
  });

  it("gives the budget to a document that comes inside the budget, and the error of that document", async () => {
    const page = await opened();
    const spend = page.watch.spend(1000, 60_000);
    expect(await ended(spend)).toBe(false);
    page.leaves();
    page.document("2", { unreachableUrl: "http://gone/" });
    expect(page.budgets()).toHaveLength(1);
    page.loaded("2");
    expect(await ended(spend)).toBe(false);
    expect(page.budgets()).toEqual(["pauseIfNetworkFetchesPending", "advance"]);
    page.emit(EXPIRED);
    expect(await spend).toBe("the browser did not get http://gone/");
  });

  it("gives more time to a page that goes to another document at the end of its budget", async () => {
    const page = await opened();
    const spend = page.watch.spend(1000, 60_000);
    page.leaves();
    page.emit(EXPIRED);
    expect(await ended(spend)).toBe(false);
    page.document("2");
    page.loaded("2");
    await expect.poll(() => page.budgets()).toEqual(["pauseIfNetworkFetchesPending", "advance", "advance"]);
    page.emit(EXPIRED);
    expect(await spend).toBeUndefined();
  });

  it("gives an error for a page that goes to another document again and again, also when the end of an old budget comes late", async () => {
    const page = await opened();
    const spend = page.watch.spend(1000, 60_000);
    spend.catch(() => {});
    page.leaves();
    page.emit(EXPIRED);
    await sleep(10);
    for (let n = 2; n <= 21; n++) {
      page.document(String(n));
      page.loaded(String(n));
      await sleep(5);
      page.emit(EXPIRED);
      await sleep(5);
      page.leaves();
    }
    await expect(spend).rejects.toThrow("The page opened more than 20 documents");
  });

  it("does not wait for a stream of events, but for each other request", async () => {
    const page = await opened();
    page.emit("Network.requestWillBeSent", { requestId: "stream" });
    page.emit("Network.responseReceived", { requestId: "stream", response: { mimeType: "text/event-stream" } });
    page.emit("Network.requestWillBeSent", { requestId: "data" });
    page.emit("Network.responseReceived", { requestId: "data", response: { mimeType: "application/json" } });
    page.emit("Network.responseReceived", { requestId: "unknown", response: { mimeType: "text/event-stream" } });
    const spend = page.watch.spend(1000, 60_000);
    await sleep(300);
    expect(page.budgets()).toHaveLength(1);
    page.emit("Network.loadingFinished", { requestId: "data" });
    // The end of one request starts the next one: the page is not quiet
    await sleep(50);
    page.emit("Network.requestWillBeSent", { requestId: "next" });
    await sleep(300);
    expect(page.budgets()).toHaveLength(1);
    page.emit("Network.loadingFailed", { requestId: "next" });
    await expect.poll(() => page.budgets()).toEqual(["pauseIfNetworkFetchesPending", "advance"]);
    page.emit(EXPIRED);
    expect(await spend).toBeUndefined();
  });

  it("does not wait longer than its limit for a request with no end", async () => {
    const page = await opened();
    page.emit("Network.requestWillBeSent", { requestId: "slow" });
    const spend = page.watch.spend(1000, 40);
    await expect.poll(() => page.budgets()).toEqual(["pauseIfNetworkFetchesPending", "advance"]);
    page.emit(EXPIRED);
    expect(await spend).toBeUndefined();
  });

  it("gives an error when the page closes", async () => {
    const page = await opened();
    const spend = page.watch.spend(1000, 60_000);
    page.emit("Target.detachedFromTarget", { sessionId: "session-2" });
    expect(await ended(spend)).toBe(false);
    page.emit("Target.detachedFromTarget", { sessionId: SESSION });
    await expect(spend).rejects.toThrow("The page closed before the end of its load");
  });
});
