import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fakeLauncher, FakeBrowser, PNG } from "../test/fake-cdp.js";
import type { BrowserLauncher } from "./cdp.js";
import { openBrowserSession, sessionArgs, withBrowserSession, type BrowserSessionOptions } from "./session.js";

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

  it("gives a page its time budget after the load event, before the picture", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher();
    await withBrowserSession(options(launcher), async (session) => {
      await session.screenshot({ html: "x" }, join(dir, "a.png"), { budget: 1500 });
      await expect(session.screenshot({ html: "x" }, join(dir, "b.png"), { budget: 0 })).rejects.toThrow(/positive integer of milliseconds/);
    });
    const methods = browsers[0]!.methods();
    expect(browsers[0]!.sent.find((each) => each.method === "Emulation.setVirtualTimePolicy")!.params).toMatchObject({ policy: "pauseIfNetworkFetchesPending", budget: 1500 });
    expect(methods.indexOf("Emulation.setVirtualTimePolicy")).toBeGreaterThan(methods.indexOf("Page.navigate"));
    expect(methods.indexOf("Page.captureScreenshot")).toBeGreaterThan(methods.indexOf("Emulation.setVirtualTimePolicy"));
  });

  it("stops a page whose time budget does not end, and ends the wait at once after a crash", async () => {
    const dir = scratch();
    const { launcher, browsers } = fakeLauncher({ noBudgetEnd: true });
    await withBrowserSession(options(launcher), async (session) => {
      await expect(session.screenshot({ html: "x" }, join(dir, "a.png"), { budget: 100, timeout: 50 })).rejects.toThrow(/did not finish in 50 ms/);
      setTimeout(() => browsers[0]!.stop("The browser stopped (exit code 9)"), 20);
      await expect(session.screenshot({ html: "x" }, join(dir, "a.png"), { budget: 100 })).rejects.toThrow("The browser stopped (exit code 9)");
    });
  });

  it("gives an error for a page that does not load, and a picture of its error page with errorPage", async () => {
    const dir = scratch();
    const { launcher } = fakeLauncher({ navigationError: () => "net::ERR_CONNECTION_REFUSED", errorPage: true });
    await withBrowserSession(options(launcher, { timeout: 2000 }), async (session) => {
      await expect(session.screenshot({ url: "https://example.com/" }, join(dir, "a.png"))).rejects.toThrow(/did not load: net::ERR_CONNECTION_REFUSED/);
      await expect(session.screenshot({ url: "https://example.com/" }, join(dir, "a.png"), { errorPage: true })).resolves.toMatchObject({ format: "png" });
    });
    // A navigation with no new page, for example a download, has no error page
    const none = fakeLauncher({ navigationError: () => "net::ERR_ABORTED" });
    await withBrowserSession(options(none.launcher, { timeout: 2000 }), async (session) => {
      await expect(session.screenshot({ url: "https://example.com/" }, join(dir, "b.png"), { errorPage: true })).rejects.toThrow(/did not load: net::ERR_ABORTED/);
    });
  });

  it("keeps the scale of the flag --force-device-scale-factor", async () => {
    const dir = scratch();
    for (const [args, scale] of [[["--force-device-scale-factor=2"], 2], [["--force-device-scale-factor=x"], 1], [[], 1]] as const) {
      const { launcher, browsers } = fakeLauncher();
      await withBrowserSession(options(launcher, { args }), (session) => session.screenshot({ html: "x" }, join(dir, "a.png")));
      expect(browsers[0]!.sent.find((each) => each.method === "Emulation.setDeviceMetricsOverride")!.params["deviceScaleFactor"]).toBe(scale);
    }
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

describe("a page of a session", () => {
  it("runs a script, reads the text, sends a call of the protocol, and closes its tab", async () => {
    const script = (expression: string, url: string) => ({ result: { value: expression.includes("innerText") ? `Text of ${url}` : { title: expression } } });
    const { launcher, browsers } = fakeLauncher({ script });
    await withBrowserSession(options(launcher), async (session) => {
      const seen = await session.page(
        { url: "https://example.com/" },
        async (page) => {
          await page.send("Input.insertText", { text: "fig" });
          return [await page.evaluate<{ title: string }>("document.title"), await page.text()];
        },
        { size: { width: 390, height: 800 } },
      );
      expect(seen).toEqual([{ title: "document.title" }, "Text of https://example.com/"]);
      const fake = browsers[0]!;
      expect(fake.closedTargets).toHaveLength(1);
      expect(fake.targets.size).toBe(0);
      const sent = (method: string) => fake.sent.find((each) => each.method === method)!;
      expect(sent("Runtime.evaluate").params).toEqual({ expression: "document.title", awaitPromise: true, returnByValue: true });
      expect(sent("Input.insertText")).toMatchObject({ params: { text: "fig" }, sessionId: sent("Runtime.evaluate").sessionId });
      expect(sent("Emulation.setDeviceMetricsOverride").params).toMatchObject({ width: 390, height: 800 });
      // The script comes after the load of the page
      expect(fake.methods().indexOf("Input.insertText")).toBeGreaterThan(fake.methods().indexOf("Page.navigate"));
    });
  });

  it("gives the text of each kind of script error, and closes the tab", async () => {
    const errors: [Record<string, unknown>, string][] = [
      [{ text: "Uncaught", exception: { description: "TypeError: x is not a function\n    at <anonymous>:1:1" } }, "TypeError: x is not a function"],
      [{ text: "Uncaught", exception: { value: "no fig" } }, "failed: no fig"],
      [{ text: "Uncaught", exception: { value: { code: 7 } } }, 'failed: {"code":7}'],
      [{ text: "Uncaught SyntaxError" }, "failed: Uncaught SyntaxError"],
      [{}, "failed: no text"],
    ];
    for (const [exceptionDetails, message] of errors) {
      const { launcher, browsers } = fakeLauncher({ script: () => ({ result: {}, exceptionDetails }) });
      await withBrowserSession(options(launcher), async (session) => {
        await expect(session.page({ html: "x" }, (page) => page.evaluate("f()"))).rejects.toThrow(message);
        // A wait does not hide the error of its script
        await expect(session.page({ html: "x" }, (page) => page.waitFor("f()"))).rejects.toThrow(message);
      });
      expect(browsers[0]!.closedTargets).toHaveLength(2);
    }
  });

  it("waits for a state, also across a navigation of the page", async () => {
    const answers = [{ result: { value: false } }, "Execution context was destroyed.", "Cannot find context with specified id", { result: {} }, { result: { value: "ready" } }];
    const { launcher, browsers } = fakeLauncher({ script: () => answers.shift()! });
    await withBrowserSession(options(launcher), async (session) => {
      await expect(session.page({ html: "x" }, (page) => page.waitFor("state()", { every: 1 }))).resolves.toBe("ready");
    });
    expect(answers).toEqual([]);
    expect(browsers[0]!.methods().filter((method) => method === "Runtime.evaluate")).toHaveLength(5);
  });

  it("stops a wait at its own limit, at the limit of the page, and after another error of the protocol", async () => {
    const { launcher, browsers } = fakeLauncher();
    await withBrowserSession(options(launcher), async (session) => {
      await expect(session.page({ html: "x" }, (page) => page.waitFor("ready()", { timeout: 20, every: 1 }))).rejects.toThrow("The page did not get to the state in 20 ms: ready()");
      await expect(session.page({ html: "x" }, (page) => page.waitFor("ready()", { every: 1 }), { timeout: 40 })).rejects.toThrow(/did not finish in 40 ms/);
    });
    expect(browsers[0]!.targets.size).toBe(0);
    const lost = fakeLauncher({ script: () => "Session with given id not found." });
    await withBrowserSession(options(lost.launcher), async (session) => {
      await expect(session.page({ html: "x" }, (page) => page.waitFor("ready()"))).rejects.toThrow("Session with given id not found.");
    });
  });

  it("stops a wait at its own limit when the promise of the script does not settle, and the page operates after it", async () => {
    const { launcher } = fakeLauncher({ script: (expression) => (expression === "forever()" ? null : { result: { value: "text" } }) });
    await withBrowserSession(options(launcher), async (session) => {
      const use = session.page({ html: "x" }, async (page) => {
        await expect(page.waitFor("forever()", { timeout: 20 })).rejects.toThrow("The page did not get to the state in 20 ms: forever()");
        return page.text();
      }, { timeout: 2000 });
      await expect(use).resolves.toBe("text");
    });
  });

  it("gives the error of use, removes its temporary page, and gives an error page only with errorPage", async () => {
    const { launcher, browsers } = fakeLauncher({ navigationError: (url) => (url.startsWith("https:") ? "net::ERR_CONNECTION_REFUSED" : undefined), errorPage: true, script: () => ({ result: { value: "refused" } }) });
    const folder = scratch();
    await withBrowserSession(options(launcher, { folder }), async (session) => {
      const failed = session.page({ html: "x" }, () => Promise.reject(new Error("the reader failed")));
      await expect(failed).rejects.toThrow("the reader failed");
      const work = readdirSync(folder);
      expect(readdirSync(join(folder, work[0]!))).toEqual([]);
      await expect(session.page({ url: "https://example.com/" }, (page) => page.text())).rejects.toThrow(/did not load: net::ERR_CONNECTION_REFUSED/);
      await expect(session.page({ url: "https://example.com/" }, (page) => page.text(), { errorPage: true })).resolves.toBe("refused");
      await expect(session.page({ url: "--flag" }, (page) => page.text())).rejects.toThrow(/page needs an http, https or file address/);
    });
    expect(browsers[0]!.closedTargets).toHaveLength(3);
  });
});
