import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { BrowserLauncher, CdpTransport } from "./cdp.js";
import { openBrowserSession, sessionArgs, withBrowserSession, type BrowserSessionOptions } from "./session.js";

interface Sent {
  readonly id: number;
  readonly method: string;
  readonly params: Record<string, unknown>;
  readonly sessionId?: string;
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

/** The behavior of the fake browser. */
interface FakeSettings {
  /** The content of each PDF file, from the address of its page. */
  pdf?: (url: string) => string;
  /** The methods that get no answer. */
  hang?: ReadonlySet<string>;
  /** The methods that get an error. */
  refuse?: ReadonlySet<string>;
  /** The error text of each navigation, from the address. */
  navigationError?: (url: string) => string | undefined;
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
class FakeBrowser implements CdpTransport {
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
        if (error !== undefined) return this.#reply(id, { frameId: "frame", errorText: error }, sessionId);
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
        this.#reply(id, { frameId: "frame", loaderId }, sessionId);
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
      case "Page.captureScreenshot":
        return this.#reply(id, this.settings.noShotData === true ? {} : { data: PNG.toString("base64") }, sessionId);
      default:
        return this.#reply(id, {}, sessionId);
    }
  }
}

/** A launcher that gives one fake browser, and records each start. */
function fakeLauncher(settings: FakeSettings = {}): { launcher: BrowserLauncher; browsers: FakeBrowser[]; argv: (readonly string[])[] } {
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

function scratch(): string {
  return mkdtempSync(join(tmpdir(), "session-test-"));
}

function options(launcher: BrowserLauncher, more: Partial<BrowserSessionOptions> = {}): BrowserSessionOptions {
  return { executable: "/opt/browser", launcher, folder: scratch(), ...more };
}

describe("sessionArgs", () => {
  it("gives the headless flags, the pipe, the profile, the extra flags and the first page", () => {
    expect(sessionArgs("/tmp/profile", ["--no-sandbox"])).toEqual([
      "--headless",
      "--disable-gpu",
      "--remote-debugging-pipe",
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-scrollbars",
      "--mute-audio",
      "--user-data-dir=/tmp/profile",
      "--no-sandbox",
      "about:blank",
    ]);
  });
});

describe("a browser session", () => {
  it("prints N pages with exactly one launch, each page in its own target", async () => {
    const dir = scratch();
    const page = join(dir, "card.html");
    writeFileSync(page, "<p>Card</p>");
    const { launcher, browsers, argv } = fakeLauncher();
    const session = await openBrowserSession(options(launcher, { args: ["--no-sandbox"] }));
    try {
      const results = [];
      for (let index = 0; index < 5; index += 1) results.push(await session.printPdf({ html: `<h1>Page ${index}</h1>` }, join(dir, "out", `page-${index}.pdf`)));
      results.push(await session.printPdf({ file: page }, join(dir, "card.pdf")));
      results.push(await session.printPdf({ url: "https://example.com/" }, join(dir, "site.pdf")));
      expect(session.launches).toBe(1);
      expect(browsers).toHaveLength(1);
      expect(argv[0]).toContain("--remote-debugging-pipe");
      expect(argv[0]).toContain("--no-sandbox");
      expect(results.map((result) => result.browser)).toEqual(Array(7).fill("/opt/browser"));
      for (const result of results) expect(readFileSync(result.path, "latin1").startsWith("%PDF")).toBe(true);
      const fake = browsers[0]!;
      expect(fake.pages).toEqual(["<h1>Page 0</h1>", "<h1>Page 1</h1>", "<h1>Page 2</h1>", "<h1>Page 3</h1>", "<h1>Page 4</h1>", "<p>Card</p>"]);
      expect(fake.urls.at(-1)).toBe("https://example.com/");
      // Each target closed after its file
      expect(fake.closedTargets).toHaveLength(7);
      expect(fake.targets.size).toBe(0);
    } finally {
      await session.close();
    }
  });

  it("prints with the settings of the print of renderPdf, and reads the PDF as a stream", async () => {
    const dir = scratch();
    const content = `%PDF-1.7\n${"x".repeat(100)}\n%%EOF\n`;
    const { launcher, browsers } = fakeLauncher({ pdf: () => content, part: 16 });
    await withBrowserSession(options(launcher), async (session) => {
      const result = await session.printPdf({ html: "<p>x</p>" }, join(dir, "a.pdf"));
      expect(result.bytes).toBe(content.length);
      expect(readFileSync(result.path, "latin1")).toBe(content);
    });
    const fake = browsers[0]!;
    const print = fake.sent.find((each) => each.method === "Page.printToPDF")!;
    expect(print.params).toEqual({ displayHeaderFooter: false, preferCSSPageSize: true, printBackground: true, transferMode: "ReturnAsStream" });
    expect(fake.methods().filter((method) => method === "IO.read").length).toBe(Math.ceil(content.length / 16));
    expect(fake.methods()).toContain("IO.close");
  });

  it("waits for the load of the page also when the load event comes before the answer of Page.navigate", async () => {
    const dir = scratch();
    const { launcher } = fakeLauncher({ loadFirst: true });
    await withBrowserSession(options(launcher, { timeout: 2000 }), async (session) => {
      const result = await session.printPdf({ html: "x" }, join(dir, "a.pdf"));
      expect(result.bytes).toBeGreaterThan(0);
    });
  });

  it("keeps an old output file when the file is not a PDF file", async () => {
    const dir = scratch();
    const output = join(dir, "old.pdf");
    writeFileSync(output, "%PDF-old");
    const { launcher, browsers } = fakeLauncher({ pdf: () => "<html>not a pdf</html>" });
    await withBrowserSession(options(launcher), async (session) => {
      await expect(session.printPdf({ html: "x" }, output)).rejects.toThrow(/is not a PDF file/);
    });
    expect(readFileSync(output, "utf8")).toBe("%PDF-old");
    expect(browsers[0]!.targets.size).toBe(0);
  });

  it("gives the error of a page that did not load, and closes its target", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher({ navigationError: () => "net::ERR_FILE_NOT_FOUND" });
    await withBrowserSession(options(launcher), async (session) => {
      await expect(session.printPdf({ file: join(dir, "missing.html") }, join(dir, "a.pdf"))).rejects.toThrow(/did not load: net::ERR_FILE_NOT_FOUND/);
    });
    expect(browsers[0]!.closedTargets).toHaveLength(1);
    expect(existsSync(join(dir, "a.pdf"))).toBe(false);
  });

  it("refuses an address that is not http, https or file, before it opens a target", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher();
    await withBrowserSession(options(launcher), async (session) => {
      await expect(session.printPdf({ url: "--disable-web-security" }, join(dir, "a.pdf"))).rejects.toThrow(/printPdf needs an http, https or file address/);
      await expect(session.printPdf({ url: "javascript:alert(1)" }, join(dir, "a.pdf"))).rejects.toThrow(/printPdf needs an http, https or file address/);
      await expect(session.printPdf({ html: "x", url: "https://example.com/" } as never, join(dir, "a.pdf"))).rejects.toThrow(/one of file, html and url/);
    });
    expect(browsers[0]!.methods()).not.toContain("Target.createTarget");
  });

  it("stops a page at its time limit, closes its target, and prints the next page", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher({ hang: new Set(["Page.printToPDF"]) });
    const session = await openBrowserSession(options(launcher, { timeout: 5000 }));
    try {
      await expect(session.printPdf({ html: "x" }, join(dir, "a.pdf"), { timeout: 50 })).rejects.toThrow(/did not finish in 50 ms/);
      const fake = browsers[0]!;
      expect(fake.closedTargets).toHaveLength(1);
      // The next page works in the same browser
      await expect(session.screenshot({ html: "y" }, join(dir, "b.png"))).resolves.toMatchObject({ format: "png" });
      expect(session.launches).toBe(1);
    } finally {
      await session.close();
    }
  });

  it("closes a target that comes after the time limit, with no work on it", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher({ delay: new Map([["Target.createTarget", 100]]) });
    await withBrowserSession(options(launcher), async (session) => {
      await expect(session.printPdf({ html: "x" }, join(dir, "a.pdf"), { timeout: 30 })).rejects.toThrow(/did not finish in 30 ms/);
      // The target comes after the time limit
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    expect(browsers[0]!.methods()).not.toContain("Target.attachToTarget");
    expect(browsers[0]!.closedTargets).toHaveLength(1);
  });

  it("refuses a page whose signal aborted before the start", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher();
    await withBrowserSession(options(launcher), async (session) => {
      await expect(session.printPdf({ html: "x" }, join(dir, "a.pdf"), { signal: AbortSignal.abort() })).rejects.toThrow(/cancelled/);
    });
    expect(existsSync(join(dir, "a.pdf"))).toBe(false);
    expect(browsers[0]!.targets.size).toBe(0);
  });

  it("stops a page with no load event at its time limit", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher({ noLoad: true });
    await withBrowserSession(options(launcher), async (session) => {
      await expect(session.printPdf({ html: "x" }, join(dir, "a.pdf"), { timeout: 50 })).rejects.toThrow(/did not finish in 50 ms/);
    });
    expect(browsers[0]!.closedTargets).toHaveLength(1);
  });

  it("refuses an empty PDF file and an empty screenshot", async () => {
    const dir = scratch();
    const { launcher } = fakeLauncher({ pdf: () => "", noShotData: true });
    await withBrowserSession(options(launcher), async (session) => {
      await expect(session.printPdf({ html: "x" }, join(dir, "a.pdf"))).rejects.toThrow("The browser made no PDF file");
      await expect(session.screenshot({ html: "x" }, join(dir, "a.png"))).rejects.toThrow("The browser made no PNG file");
    });
  });

  it("reads a stream of text, and ignores an error of IO.close", async () => {
    const dir = scratch();
    const content = "%PDF-1.7\n% text\n%%EOF\n";
    const { launcher, browsers } = fakeLauncher({ pdf: () => content, plain: true, part: 8, refuse: new Set(["IO.close"]) });
    await withBrowserSession(options(launcher), async (session) => {
      const result = await session.printPdf({ html: "x" }, join(dir, "a.pdf"));
      expect(readFileSync(result.path, "latin1")).toBe(content);
    });
    expect(browsers[0]!.methods()).toContain("IO.close");
  });

  it("stops a page when its signal aborts", async () => {
    const dir = scratch();
    const { launcher } = fakeLauncher({ hang: new Set(["Page.printToPDF"]) });
    await withBrowserSession(options(launcher), async (session) => {
      const controller = new AbortController();
      const print = session.printPdf({ html: "x" }, join(dir, "a.pdf"), { signal: controller.signal });
      setTimeout(() => controller.abort(), 20);
      await expect(print).rejects.toThrow(/cancelled/);
    });
  });

  it("closes the session when the signal of the session aborts", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher({ hang: new Set(["Page.printToPDF"]) });
    const controller = new AbortController();
    const folder = scratch();
    const session = await openBrowserSession(options(launcher, { signal: controller.signal, folder }));
    const print = session.printPdf({ html: "x" }, join(dir, "a.pdf"));
    setTimeout(() => controller.abort(), 20);
    await expect(print).rejects.toThrow(/cancelled/);
    await session.close();
    expect(browsers[0]!.closedWith).toBe(1000);
    await expect(session.printPdf({ html: "x" }, join(dir, "b.pdf"))).rejects.toThrow(/cancelled/);
    expect(readdirSync(folder)).toEqual([]);
  });

  it("gives a clear error to the pending page and to the next pages after a crash of the browser", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher({ hang: new Set(["Page.printToPDF"]) });
    const session = await openBrowserSession(options(launcher));
    try {
      const print = session.printPdf({ html: "x" }, join(dir, "a.pdf"));
      setTimeout(() => browsers[0]!.stop("The browser stopped (exit code 3): FATAL: out of memory"), 20);
      await expect(print).rejects.toThrow("The browser stopped (exit code 3): FATAL: out of memory");
      await expect(session.printPdf({ html: "x" }, join(dir, "b.pdf"))).rejects.toThrow("The browser stopped (exit code 3)");
    } finally {
      await session.close();
    }
  });

  it("ends the wait for the load event at once after a crash of the browser", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher({ noLoad: true });
    const session = await openBrowserSession(options(launcher, { timeout: 60_000 }));
    try {
      const started = Date.now();
      const print = session.printPdf({ html: "x" }, join(dir, "a.pdf"));
      setTimeout(() => browsers[0]!.stop("The browser stopped (exit code 9)"), 20);
      await expect(print).rejects.toThrow("The browser stopped (exit code 9)");
      expect(Date.now() - started).toBeLessThan(5_000);
    } finally {
      await session.close();
    }
  });

  it("closes the browser, removes the temporary profile, and refuses a page after the close", async () => {
    const dir = scratch();
    const folder = scratch();
    const { launcher, browsers, argv } = fakeLauncher();
    const session = await openBrowserSession(options(launcher, { folder }));
    const profile = argv[0]!.find((arg) => arg.startsWith("--user-data-dir="))!.slice("--user-data-dir=".length);
    expect(profile.startsWith(folder)).toBe(true);
    expect(readdirSync(folder)).toHaveLength(1);
    await session.printPdf({ html: "x" }, join(dir, "a.pdf"));
    await session.close();
    await session.close();
    expect(browsers[0]!.methods().filter((method) => method === "Browser.close")).toHaveLength(1);
    expect(browsers[0]!.closedWith).toBe(5000);
    expect(readdirSync(folder)).toEqual([]);
    await expect(session.printPdf({ html: "x" }, join(dir, "b.pdf"))).rejects.toThrow(/session is closed/);
  });

  it("stops the process tree sooner when the browser does not answer Browser.close", async () => {
    const { launcher, browsers } = fakeLauncher({ refuse: new Set(["Browser.close"]) });
    const session = await openBrowserSession(options(launcher));
    await session.close();
    expect(browsers[0]!.closedWith).toBe(1000);
  });

  it("starts nothing when the signal aborted before the start", async () => {
    const folder = scratch();
    const { launcher, browsers } = fakeLauncher();
    await expect(openBrowserSession(options(launcher, { folder, signal: AbortSignal.abort() }))).rejects.toThrow(/cancelled/);
    expect(browsers).toHaveLength(0);
    expect(readdirSync(folder)).toEqual([]);
  });

  it("removes the profile when the launcher throws", async () => {
    const folder = scratch();
    const launcher: BrowserLauncher = () => {
      throw new Error("no pipes on this host");
    };
    await expect(openBrowserSession(options(launcher, { folder }))).rejects.toThrow("no pipes on this host");
    expect(readdirSync(folder)).toEqual([]);
  });

  it("starts the browser through the pipe by default, and gives the start error of a missing program", async () => {
    const folder = scratch();
    const missing = process.platform === "win32" ? "C:\\no-such-folder\\no-such-browser.exe" : "/no-such-folder/no-such-browser";
    await expect(openBrowserSession({ executable: missing, folder, timeout: 10_000 })).rejects.toThrow(/The browser did not start: .*ENOENT/);
    expect(readdirSync(folder)).toEqual([]);
  });

  it("puts the profile in the temporary folder of the system without the option folder", async () => {
    const { launcher, argv } = fakeLauncher();
    await withBrowserSession({ executable: "/opt/browser", launcher }, async () => {});
    const profile = argv[0]!.find((arg) => arg.startsWith("--user-data-dir="))!.slice("--user-data-dir=".length);
    expect(profile.startsWith(join(tmpdir(), "procedures-session-"))).toBe(true);
    expect(existsSync(profile)).toBe(false);
  });

  it("closes the session when use throws", async () => {
    const folder = scratch();
    const { launcher, browsers } = fakeLauncher();
    await expect(
      withBrowserSession(options(launcher, { folder }), async () => {
        throw new Error("the binder failed");
      }),
    ).rejects.toThrow("the binder failed");
    expect(browsers[0]!.methods()).toContain("Browser.close");
    expect(readdirSync(folder)).toEqual([]);
  });

  it("tells how to name a browser when it finds none, and starts nothing", async () => {
    const { launcher, browsers } = fakeLauncher();
    await expect(openBrowserSession({ launcher, env: { PATH: "" }, platform: "linux", exists: () => false })).rejects.toThrow(/No browser found.*PDF_BROWSER/);
    expect(browsers).toHaveLength(0);
  });

  it("throws and removes the profile when the browser does not answer or does not start", async () => {
    const folder = scratch();
    const slow = fakeLauncher({ hang: new Set(["Browser.getVersion"]) });
    await expect(openBrowserSession(options(slow.launcher, { folder, timeout: 30 }))).rejects.toThrow(/did not start in 30 ms/);
    expect(readdirSync(folder)).toEqual([]);
    const broken: BrowserLauncher = () => {
      const fake = new FakeBrowser();
      setImmediate(() => fake.stop("The browser did not start: spawn /opt/browser ENOENT"));
      return fake;
    };
    await expect(openBrowserSession(options(broken, { folder }))).rejects.toThrow(/did not start: spawn \/opt\/browser ENOENT/);
    expect(readdirSync(folder)).toEqual([]);
  });

  it("takes a screenshot in a window of the given size", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher();
    await withBrowserSession(options(launcher), async (session) => {
      const result = await session.screenshot({ html: "<p>x</p>" }, join(dir, "a.png"), { size: { width: 400, height: 300 } });
      expect(result.format).toBe("png");
      expect(readFileSync(result.path)).toEqual(PNG);
      await expect(session.screenshot({ html: "x" }, join(dir, "a.gif"))).rejects.toThrow(/ends with \.png/);
      await expect(session.screenshot({ html: "x" }, join(dir, "a.png"), { size: { width: 0, height: 10 } })).rejects.toThrow(/integers from 1/);
      // The fake gives a PNG picture, so a JPEG file does not pass the check
      await expect(session.screenshot({ html: "x" }, join(dir, "a.jpg"))).rejects.toThrow(/is not a JPEG file/);
    });
    const metrics = browsers[0]!.sent.find((each) => each.method === "Emulation.setDeviceMetricsOverride")!;
    expect(metrics.params).toEqual({ width: 400, height: 300, deviceScaleFactor: 1, mobile: false });
    expect(browsers[0]!.sent.find((each) => each.method === "Page.captureScreenshot")!.params).toEqual({ format: "png" });
  });
});
