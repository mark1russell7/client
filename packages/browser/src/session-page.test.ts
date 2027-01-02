/** The load of a page in a session: its status, its redirects, its dialogs, its errors and its waits. */

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fakeClock, realClock, type Clock } from "@mark1russell7/algebra/clock";
import { createHostPolicy } from "@procedures/http";
import { describe, expect, it, vi } from "vitest";
import { fakeLauncher, PNG, type FakeSettings } from "../test/fake-cdp.js";
import { scratch } from "../test/scratch.js";
import { CdpConnection } from "./cdp.js";
import { BrowserError } from "./errors.js";
import { FOLLOW_MS } from "./page-tab.js";
import { openBrowserSession, withBrowserSession, type BrowserSession, type BrowserSessionOptions, type SessionPrintOptions } from "./session.js";

const SITE = "https://example.com/start";

/** This function opens a session with a fake browser, gives it to `use`, and gives the fake browser. */
async function inSession(settings: FakeSettings, use: (session: BrowserSession, folder: string) => Promise<unknown>, more: Partial<BrowserSessionOptions> = {}) {
  const { launcher, browsers, argv } = fakeLauncher(settings);
  const folder = scratch();
  await withBrowserSession({ executable: "/opt/browser", launcher, folder, timeout: 3000, ...more }, (session) => use(session, folder));
  return { fake: browsers[0]!, argv: argv[0]! };
}

/** This function prints one address with a fake browser, and gives the result. */
async function print(settings: FakeSettings, options: SessionPrintOptions = {}, url = SITE) {
  let result: Awaited<ReturnType<BrowserSession["printPdf"]>> | undefined;
  const { fake } = await inSession(settings, async (session) => {
    result = await session.printPdf({ url }, join(scratch(), "a.pdf"), options);
  });
  return { result: result!, fake };
}

describe("the answer of the page", () => {
  it("gives the status of the last document, and no status of a picture or of an inner frame", async () => {
    expect((await print({ status: () => 404 })).result).toMatchObject({ status: 404 });
    expect((await print({ loadFirst: true })).result).toMatchObject({ status: 200 });
    const redirect = () => ({ to: "https://example.com/next" });
    expect((await print({ redirect, status: (url) => (url === SITE ? 200 : 503) })).result).toMatchObject({ status: 503 });
  });

  it("gives no status for a page of this computer, also with the answer ok", async () => {
    await inSession({}, async (session, folder) => {
      expect(await session.printPdf({ html: "x" }, join(folder, "a.pdf"), { answer: "ok" })).not.toHaveProperty("status");
    });
  });

  it("refuses a bad status with the answer ok, and keeps the address out of the text", async () => {
    await expect(print({ status: () => 200 }, { answer: "ok" })).resolves.toBeDefined();
    const error = await print({ status: () => 404 }, { answer: "ok" }, "https://example.com/start?token=abc#part").catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(BrowserError);
    expect(error).toMatchObject({ code: "BAD_STATUS", message: "The page https://example.com/start gave the status 404", address: "https://example.com/start?token=abc#part" });
    expect(JSON.stringify(error)).not.toContain("token");
  });

  it("gives the code NOT_LOADED, with no query of the address, for a page that does not load", async () => {
    const error = await print({ navigationError: () => "net::ERR_NAME_NOT_RESOLVED" }, {}, "https://user:pass@example.com/a?token=abc").catch((reason: unknown) => reason);
    expect(error).toMatchObject({ code: "NOT_LOADED", message: "The page https://example.com/a did not load: net::ERR_NAME_NOT_RESOLVED" });
  });
});

describe("a redirect of the page", () => {
  it.each([
    ["a script", undefined],
    ["a meta refresh of 0 seconds", 0],
  ])("prints the page after %s", async (_name, refresh) => {
    const redirect = () => ({ to: "https://example.com/next", ...(refresh === undefined ? {} : { refresh }) });
    const { fake, result } = await print({ redirect });
    expect(readFileSync(result.path, "latin1")).toContain("https://example.com/next");
    expect(fake.urls).toEqual([SITE, "https://example.com/next"]);
    expect(result).not.toHaveProperty("incomplete");
  });

  it("prints the page itself for a refresh of 30 seconds, and for a redirect to a download", async () => {
    expect(readFileSync((await print({ redirect: () => ({ to: "https://example.com/next", refresh: 30 }) })).result.path, "latin1")).toContain(SITE);
    const { result } = await print({ redirect: () => ({ to: "https://example.com/file.zip", download: true }) });
    expect(readFileSync(result.path, "latin1")).toContain(SITE);
    expect(result).not.toHaveProperty("incomplete");
  });

  it("prints the page at once when the page stops its refresh", async () => {
    // With no event for the stop, the print waits 10 s, and the limit of the session is 3 s
    const { result } = await print({ redirect: () => ({ to: "https://example.com/next", refresh: 0, cleared: true }) });
    expect(readFileSync(result.path, "latin1")).toContain(SITE);
    expect(result).not.toHaveProperty("incomplete");
  });

  it("prints the page as it is, with the mark incomplete, when the next page does not come", async () => {
    const clock = fakeClock();
    const { launcher, browsers } = fakeLauncher({ redirect: () => ({ to: "https://example.com/next", stuck: true }) });
    const folder = scratch();
    await withBrowserSession({ executable: "/opt/browser", launcher, folder, clock }, async (session) => {
      const printed = session.printPdf({ url: SITE }, join(folder, "a.pdf"));
      await vi.waitFor(() => expect(browsers[0]!.methods()).toContain("Runtime.evaluate"));
      // The redirect starts after the load event, so its wait starts on the clock
      await new Promise((resolve) => setTimeout(resolve, 50));
      await clock.advance(10_000);
      expect(await printed).toMatchObject({ incomplete: true });
    });
  });
});

describe("a page that does not finish", () => {
  it("prints the page as it is after loadMs, with the mark incomplete", async () => {
    const { result } = await print({ noLoad: true }, { loadMs: 30 });
    expect(result).toMatchObject({ incomplete: true, status: 200 });
    expect((await print({}, { loadMs: 3000 })).result).not.toHaveProperty("incomplete");
  });

  it("answers each dialog, and then prints", async () => {
    for (const [dialog, accept] of [["alert", true], ["beforeunload", true], ["confirm", false], ["prompt", false]] as const) {
      expect((await print({ dialog })).fake.dialogs).toEqual([accept]);
    }
  });

  it("gives the first line of each error of the scripts, at most 20 of them", async () => {
    expect((await print({ exceptions: ["TypeError: a is undefined\n    at b.js:1"] })).result.pageErrors).toEqual(["TypeError: a is undefined"]);
    expect((await print({ exceptions: Array.from({ length: 30 }, () => "x".repeat(1000)) })).result.pageErrors).toEqual(Array(20).fill("x".repeat(300)));
    expect((await print({})).result).not.toHaveProperty("pageErrors");
  });
});

describe("the option waitFor", () => {
  it("reads the expression until its value is true, also after an error of the page", async () => {
    const reads: string[] = [];
    const evaluate = (read: number, expression: string) => {
      reads.push(expression);
      return read === 1 ? { error: "TypeError" } : { value: read === 3 };
    };
    const { fake } = await print({ evaluate }, { waitFor: "window.ready // now" });
    expect(reads).toHaveLength(3);
    // The expression is complete also with a comment at its end
    expect(reads[0]).toContain("window.ready // now\n)");
    const methods = fake.methods();
    expect(methods.lastIndexOf("Runtime.evaluate")).toBeLessThan(methods.indexOf("Page.printToPDF"));
  });

  it("reads the expression again after a SyntaxError of its run, and after a navigation ends the read", async () => {
    // JSON.parse of a text that is not complete throws a SyntaxError, though the expression is correct
    const reads = [{ error: "SyntaxError" }, { refused: "Inspected target navigated or closed" }, { value: true }] as const;
    const { fake } = await print({ evaluate: (read) => reads[read - 1]! }, { waitFor: "JSON.parse(state.textContent).ready" });
    expect(fake.methods().filter((method) => method === "Runtime.evaluate").length).toBeGreaterThanOrEqual(3);
  });

  it("ends the print at once for a text that is not an expression, and at the time limit for a value that stays false", async () => {
    const evaluate = vi.fn(() => ({ value: true }));
    await expect(print({ badSyntax: "SyntaxError: Unexpected identifier 'b'", evaluate }, { waitFor: "a b" })).rejects.toThrow("The option waitFor is not an expression: SyntaxError: Unexpected identifier 'b'");
    expect(evaluate).not.toHaveBeenCalled();
    await expect(print({ evaluate: () => ({ value: false }) }, { waitFor: "false", timeout: 150 })).rejects.toMatchObject({ code: "TIMEOUT" });
  });
});

describe("a page that opens a different document during waitFor", () => {
  const moved = { evaluate: (read: number) => (read === 1 ? { value: false, opens: "https://example.com/login" } : { value: true }), status: (url: string) => (url === SITE ? 200 : 403) };

  it("gives the status of the document that the file shows", async () => {
    expect((await print(moved, { waitFor: "ready" })).result).toMatchObject({ status: 403 });
  });

  it("refuses the bad status of that document with the answer ok", async () => {
    await expect(print(moved, { waitFor: "ready", answer: "ok" })).rejects.toMatchObject({ code: "BAD_STATUS" });
  });

  it("waits for the load event of that document, and reads the expression in it again", async () => {
    let loads: readonly string[] = [];
    let reads = 0;
    const settings: FakeSettings = { ...moved, evaluate: (read) => ((reads = read), moved.evaluate(read)), pdf: (_url, seen) => ((loads = [...seen]), "%PDF-1.7\n%%EOF\n") };
    expect((await print(settings, { waitFor: "ready" })).result).not.toHaveProperty("incomplete");
    expect(loads).toEqual([SITE, "https://example.com/login"]);
    // The value is false one time, then true before the load event, and then true after it
    expect(reads).toBe(3);
  });
});

describe("the timers of a page", () => {
  /** This function gives the real clock, and the time of each timer that is open. */
  const countedClock = () => {
    const open = new Map<object, number>();
    const clock: Clock = {
      ...realClock,
      after: (ms, work) => {
        const key = {};
        open.set(key, ms);
        const stop = realClock.after(ms, () => (open.delete(key), work()));
        return () => (open.delete(key), stop());
      },
    };
    return { clock, open };
  };

  it("starts no timer after the end of the page", async () => {
    const { clock, open } = countedClock();
    // The answer of the call that looks for a redirect comes after the time limit of the load, and the print is complete then
    const settings = { redirect: () => ({ to: "https://example.com/next", stuck: true }), delay: new Map([["Runtime.evaluate", 300]]) };
    await inSession(
      settings,
      async (session, folder) => {
        expect(await session.printPdf({ url: SITE }, join(folder, "a.pdf"), { loadMs: 50 })).toMatchObject({ incomplete: true });
        await new Promise((resolve) => setTimeout(resolve, 400));
        expect([...open.values()]).not.toContain(FOLLOW_MS);
      },
      { clock },
    );
  });

  it("leaves no timer open when the time limit of the load ends a redirect that does not finish", async () => {
    const { clock, open } = countedClock();
    const waits: number[] = [];
    await inSession(
      { redirect: () => ({ to: "https://example.com/next", stuck: true }) },
      async (session, folder) => {
        const printed = session.printPdf({ url: SITE }, join(folder, "a.pdf"), { loadMs: 200 });
        await vi.waitFor(() => expect([...open.values()]).toContain(FOLLOW_MS));
        waits.push(...open.values());
        expect(await printed).toMatchObject({ incomplete: true });
        expect([...open.values()]).not.toContain(FOLLOW_MS);
      },
      { clock },
    );
    expect(waits).toContain(FOLLOW_MS);
    expect([...open.values()]).toEqual([]);
  });
});

describe("the settings of a print", () => {
  const paramsOf = async (options: SessionPrintOptions) => (await print({}, options)).fake.sent.find(({ method }) => method === "Page.printToPDF")!.params;

  it("prints a header, a footer and a paper size", async () => {
    expect(await paramsOf({ header: "<b>Top</b>" })).toMatchObject({ displayHeaderFooter: true, headerTemplate: "<b>Top</b>", footerTemplate: "<span></span>", preferCSSPageSize: true });
    expect(await paramsOf({ footer: "<b>End</b>" })).toMatchObject({ displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: "<b>End</b>" });
    expect(await paramsOf({ paper: { width: 8.27, height: 11.69 } })).toMatchObject({ displayHeaderFooter: false, preferCSSPageSize: false, paperWidth: 8.27, paperHeight: 11.69 });
  });

  it("refuses a paper with a side that is not a positive number", async () => {
    for (const width of [0, -1, Number.NaN, Infinity]) await expect(print({}, { paper: { width, height: 11 } })).rejects.toThrow(RangeError);
  });
});

describe("the storage of the pages", () => {
  const contexts = (fake: Awaited<ReturnType<typeof inSession>>["fake"]) => [...fake.contextOf.values()];
  const two = async (session: BrowserSession, folder: string) => {
    await session.printPdf({ html: "a" }, join(folder, "a.pdf"));
    await session.printPdf({ html: "b" }, join(folder, "b.pdf"));
  };

  it("gives each page a browser context of its own, and disposes it", async () => {
    const { fake } = await inSession({}, two, { sharedStorage: false });
    expect(new Set(contexts(fake)).size).toBe(2);
    expect(contexts(fake)).not.toContain(undefined);
    expect([fake.contexts.size, fake.targets.size]).toEqual([0, 0]);
  });

  it.each([{ sharedStorage: true }, {}])("uses the one profile of the session with %j, and closes each target", async (options) => {
    const { fake } = await inSession({}, two, options);
    expect(contexts(fake)).toEqual([undefined, undefined]);
    expect(fake.methods()).not.toContain("Target.createBrowserContext");
    expect(fake.targets.size).toBe(0);
  });
});

describe("the end of a page", () => {
  it("leaves no listener on the connection, and only the profile in the work folder", async () => {
    let open = 0;
    const count = <Args extends unknown[]>(original: (...args: Args) => () => void) =>
      function (this: CdpConnection, ...args: Args) {
        const off = original.apply(this, args);
        open += 1;
        let done = false;
        return () => {
          if (!done) open -= 1;
          done = true;
          off();
        };
      };
    const { on, onClosed } = CdpConnection.prototype;
    vi.spyOn(CdpConnection.prototype, "on").mockImplementation(count(on) as typeof on);
    vi.spyOn(CdpConnection.prototype, "onClosed").mockImplementation(count(onClosed));
    try {
      await inSession({}, async (session, folder) => {
        const before = open;
        for (let page = 0; page < 3; page += 1) await session.screenshot({ html: "x" }, join(folder, "out", "a.png"), { budget: 10 });
        await expect(session.printPdf({ html: "x" }, join(folder, "out", "a.gif"), { timeout: -1 })).rejects.toThrow(RangeError);
        expect(open).toBe(before);
        const work = readdirSync(folder).find((name) => name !== "out")!;
        // The fake browser makes no profile folder, so each other name is a file that the session left
        expect(readdirSync(join(folder, work)).filter((name) => name !== "profile")).toEqual([]);
      });
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("keeps the old file, and tells that it did not change, when the new file is bad", async () => {
    await inSession({ pdf: () => "<html>" }, async (session, folder) => {
      const output = join(folder, "old.pdf");
      writeFileSync(output, "%PDF-old");
      await expect(session.printPdf({ html: "x" }, output)).rejects.toThrow(`The browser wrote a file that is not a PDF file. The file ${output} did not change.`);
      expect(readFileSync(output, "utf8")).toBe("%PDF-old");
    });
  });

  it("takes a source with an extra key that has no value", async () => {
    await inSession({}, async (session, folder) => {
      const source = { html: "x", url: undefined, file: undefined } as never;
      await expect(session.printPdf(source, join(folder, "a.pdf"))).resolves.toMatchObject({ bytes: expect.any(Number) });
    });
  });
});

describe("the limits of a session", () => {
  it("gives the reason of the signal as the cause of a cancel", async () => {
    const reason = new Error("the user left");
    await inSession({ hang: new Set(["Page.printToPDF"]) }, async (session, folder) => {
      const controller = new AbortController();
      const printed = session.printPdf({ html: "x" }, join(folder, "a.pdf"), { signal: controller.signal });
      setTimeout(() => controller.abort(reason), 20);
      await expect(printed).rejects.toMatchObject({ code: "CANCELLED", message: "The render was cancelled", cause: reason });
    });
    await expect(openBrowserSession({ executable: "/opt/browser", signal: AbortSignal.abort(reason) })).rejects.toMatchObject({ code: "CANCELLED", cause: reason });
  });

  it("uses the clock of the options for the limit of a page, with no wait in real time", async () => {
    const clock = fakeClock();
    const { launcher, browsers } = fakeLauncher({ hang: new Set(["Page.printToPDF"]) });
    const folder = scratch();
    await withBrowserSession({ executable: "/opt/browser", launcher, folder, clock, timeout: 3_600_000 }, async (session) => {
      const printed = session.printPdf({ html: "x" }, join(folder, "a.pdf"));
      const late = expect(printed).rejects.toThrow("The page did not finish in 3600000 ms");
      await vi.waitFor(() => expect(browsers[0]!.methods()).toContain("Page.printToPDF"));
      await clock.advance(3_600_000);
      await late;
    });
  });

  it("has no limit for 0 and Infinity, and for a limit that is longer than a timer of Node.js", async () => {
    for (const timeout of [0, Infinity, 2 ** 31]) {
      await inSession({ delay: new Map([["Page.printToPDF", 30]]) }, (session, folder) => session.printPdf({ html: "x" }, join(folder, "a.pdf")), { timeout });
    }
    for (const timeout of [-1, Number.NaN]) {
      const { launcher, browsers } = fakeLauncher();
      await expect(openBrowserSession({ executable: "/opt/browser", launcher, timeout })).rejects.toThrow(RangeError);
      expect(browsers).toHaveLength(0);
    }
  });

  it("stops a browser that does not answer with no second wait", async () => {
    const { launcher, browsers } = fakeLauncher({ hang: new Set(["Browser.getVersion", "Browser.close"]) });
    await expect(openBrowserSession({ executable: "/opt/browser", launcher, folder: scratch(), timeout: 30 })).rejects.toMatchObject({ code: "TIMEOUT" });
    expect(browsers[0]!.methods()).not.toContain("Browser.close");
    expect(browsers[0]!.closedWith).toBe(1000);
  });
});

describe("the option hostPolicy of a session", () => {
  it("sends each page through one proxy, and refuses a web page with no request through it", async () => {
    const { argv } = await inSession(
      {},
      async (session, folder) => {
        const output = join(folder, "a.pdf");
        // The fake browser sends no request, as a browser whose computer policy replaces the proxy flag
        await expect(session.printPdf({ url: SITE }, output)).rejects.toMatchObject({ code: "POLICY_BYPASSED" });
        expect(existsSync(output)).toBe(false);
        await expect(session.screenshot({ html: "x" }, join(folder, "a.png"))).resolves.toMatchObject({ bytes: PNG.length });
      },
      { hostPolicy: createHostPolicy({}), args: ["--no-sandbox"] },
    );
    const proxy = argv.findIndex((arg) => arg.startsWith("--proxy-server=http://127.0.0.1:"));
    expect(proxy).toBeGreaterThan(0);
    expect(argv.indexOf("--no-sandbox")).toBeGreaterThan(proxy);
    const origin = new URL(argv[proxy]!.slice("--proxy-server=".length));
    // The proxy stops with the session
    await expect(fetch(origin)).rejects.toThrow();
  });

  it("refuses a flag that changes the proxy, also with a space before it, and starts no browser", async () => {
    for (const arg of ["--proxy-server=http://a", " --proxy-server=http://a", "--no-proxy-server\n"]) {
      const { launcher, browsers } = fakeLauncher();
      await expect(openBrowserSession({ executable: "/opt/browser", launcher, hostPolicy: createHostPolicy({}), args: [arg] })).rejects.toThrow();
      expect(browsers).toHaveLength(0);
    }
  });
});
