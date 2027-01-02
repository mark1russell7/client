import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { QuietRequest } from "./network.js";
import { SHOT_CLOSE_EVENT, SHOT_IDLE_MS, SHOT_LOAD_MS, takeShots, type PageShot, type ShotBrowser, type ShotFailure, type ShotPage } from "./shots.js";

const SITE = "http://127.0.0.1:1";

/** What the false browser saw. */
interface Seen {
  readonly pages: string[];
  readonly waits: number[];
  readonly contexts: Parameters<ShotBrowser["newContext"]>[0][];
  openContexts: number;
  closed: number;
}

/** This function gives a false browser. `status` gives the status of an address, or throws for a page that does not load. */
function falseBrowser(status: (url: string) => number | null, paint: (path: string) => void = (path) => writeFileSync(path, "png")) {
  const seen: Seen = { pages: [], waits: [], contexts: [], openContexts: 0, closed: 0 };
  const browser: ShotBrowser = {
    newContext: async (options) => {
      seen.contexts.push(options);
      seen.openContexts++;
      return {
        newPage: async () => ({
          goto: async (url, { timeout }) => {
            seen.pages.push(url);
            seen.waits.push(timeout);
            const code = status(url);
            return code === null ? null : { ok: () => code < 400, status: () => code };
          },
          waitForLoadState: async (_state, { timeout }) => {
            seen.waits.push(timeout);
            throw new Error("the page is not idle");
          },
          screenshot: async ({ path }) => paint(path),
        }),
        close: async () => void seen.openContexts--,
      };
    },
    close: async () => void seen.closed++,
  };
  return { seen, launch: async () => browser };
}

/** This function gives the browser with more parts of each page. */
const changed = (browser: ShotBrowser, more: Partial<ShotPage>): ShotBrowser => ({
  ...browser,
  newContext: async (options) => {
    const context = await browser.newContext(options);
    return { ...context, newPage: async () => ({ ...(await context.newPage()), ...more }) };
  },
});

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
let folder = "";
beforeAll(() => {
  unregister = capture.register();
});
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "browser-shots-"));
});
afterEach(async () => {
  rmSync(folder, { recursive: true, force: true });
  await capture.reset();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
});

const shot = (name: string, more: Partial<PageShot> = {}): PageShot => ({ page: `/pages/${name}/`, width: 1280, height: 800, file: join(folder, name, "picture.png"), ...more });

describe("takeShots", () => {
  it("writes each file at its screen and scale, in one browser, and closes the browser", async () => {
    const { seen, launch } = falseBrowser(() => 200);
    expect(await takeShots([shot("a", { scale: 0.5 }), shot("b")], { site: SITE, launch })).toEqual({ taken: 2, failures: [], away: false });
    expect(seen.pages).toEqual([`${SITE}/pages/a/`, `${SITE}/pages/b/`]);
    expect(seen.contexts).toEqual([0.5, 1].map((deviceScaleFactor) => ({ viewport: { width: 1280, height: 800 }, deviceScaleFactor, colorScheme: "light", serviceWorkers: "block" })));
    expect(readdirSync(join(folder, "a"))).toEqual(["picture.png"]);
    expect(readFileSync(join(folder, "b", "picture.png"), "utf8")).toBe("png");
    expect([seen.closed, seen.openContexts]).toEqual([1, 0]);
    expect(seen.waits).toEqual([SHOT_LOAD_MS, SHOT_IDLE_MS, SHOT_LOAD_MS, SHOT_IDLE_MS]);
  });

  it("uses the colors and the time limits of the caller", async () => {
    const { seen, launch } = falseBrowser(() => 200);
    await takeShots([shot("a")], { site: SITE, launch, colorScheme: "dark", loadMs: 5, idleMs: 6 });
    expect([seen.contexts[0]!.colorScheme, seen.waits]).toEqual(["dark", [5, 6]]);
  });

  it("does not wait for a stream that the caller names, and still waits for each other request", async () => {
    const streaming = (open: string): { launch: () => Promise<ShotBrowser>; idle: () => number } => {
      const { seen, launch } = falseBrowser(() => 200);
      return {
        launch: async () => {
          const browser = await launch();
          return {
            ...browser,
            newContext: async (options) => {
              const context = await browser.newContext(options);
              return {
                ...context,
                newPage: async () => {
                  const page = await context.newPage();
                  const listeners: ((request: QuietRequest) => void)[] = [];
                  return {
                    ...page,
                    on: (event, listener) => void (event === "request" && listeners.push(listener)),
                    goto: async (url, limits) => {
                      for (const listener of listeners) listener({ url: () => `${SITE}${open}` });
                      return page.goto(url, limits);
                    },
                  };
                },
              };
            },
          };
        },
        // The load gives one time limit. The state networkidle of Playwright gives a second one.
        idle: () => seen.waits.length - 1,
      };
    };
    const isStream = ({ pathname }: URL): boolean => pathname === "/api/changes";
    const stream = streaming("/api/changes");
    const started = performance.now();
    expect((await takeShots([shot("a")], { site: SITE, launch: stream.launch, isStream, idleMs: 20_000 })).taken).toBe(1);
    expect(performance.now() - started).toBeLessThan(10_000);
    expect(stream.idle()).toBe(0);
    // A request that never ends takes the whole time, and the picture comes after it.
    expect((await takeShots([shot("b")], { site: SITE, launch: streaming("/slow.js").launch, isStream, idleMs: 20 })).taken).toBe(1);
    // With no rule, and for a page with no listener, the wait is the one of Playwright.
    const old = streaming("/api/changes");
    await takeShots([shot("c")], { site: SITE, launch: old.launch, idleMs: 5 });
    expect(old.idle()).toBe(1);
    const plain = falseBrowser(() => 200);
    await takeShots([shot("d")], { site: SITE, launch: plain.launch, isStream, idleMs: 5 });
    expect(plain.seen.waits).toEqual([SHOT_LOAD_MS, 5]);
  });

  it("starts no browser and makes no span for a plan with no shot", async () => {
    const launch = vi.fn(async (): Promise<ShotBrowser> => Promise.reject(new Error("no browser")));
    expect(await takeShots([], { site: SITE, launch })).toEqual({ taken: 0, failures: [], away: false });
    expect(launch).not.toHaveBeenCalled();
    expect(await capture.spans()).toEqual([]);
  });

  it("gives no file for a bad status when the shot needs a good answer, tells it, and takes the next shot", async () => {
    const { launch } = falseBrowser((url) => (url.includes("/bad/") ? 404 : 200));
    const told: ShotFailure[] = [];
    const bad = shot("bad", { answer: "ok" });
    const result = await takeShots([bad, shot("good", { answer: "ok" })], { site: SITE, launch, onFailure: (failure) => told.push(failure) });
    expect(result).toEqual({ taken: 1, failures: [{ shot: bad, kind: "status", reason: "the site gave the status 404" }], away: false });
    expect(told).toEqual(result.failures);
    expect([existsSync(join(folder, "bad")), existsSync(join(folder, "good", "picture.png"))]).toEqual([false, true]);
    // With no `answer`, the shot shows the error page.
    expect((await takeShots([shot("bad")], { site: SITE, launch })).taken).toBe(1);
  });

  it("counts a page with no answer as a bad status", async () => {
    const { failures } = await takeShots([shot("a", { answer: "ok" })], { site: SITE, launch: falseBrowser(() => null).launch });
    expect(failures.map(({ reason }) => reason)).toEqual(["the site gave the status none"]);
  });

  it("keeps the old picture and no part of a file when a shot fails", async () => {
    await takeShots([shot("a")], { site: SITE, launch: falseBrowser(() => 200).launch });
    const { seen, launch } = falseBrowser(() => 200, (path) => {
      writeFileSync(path, "half");
      throw new Error("the page crashed\n  at a line");
    });
    expect((await takeShots([shot("a")], { site: SITE, launch })).failures).toMatchObject([{ kind: "failed", reason: "the page crashed" }]);
    expect(readdirSync(join(folder, "a"))).toEqual(["picture.png"]);
    expect(readFileSync(join(folder, "a", "picture.png"), "utf8")).toBe("png");
    expect([seen.closed, seen.openContexts]).toEqual([1, 0]);
  });

  it.each([
    [new Error(""), "Error"],
    ["a text", "a text"],
  ])("gives one line for the thrown value %o", async (thrown, reason) => {
    const { launch } = falseBrowser(() => {
      throw thrown;
    });
    expect((await takeShots([shot("a")], { site: SITE, launch })).failures[0]!.reason).toBe(reason);
  });

  it("stops at the first shot when the site does not answer, and goes on after a later one", async () => {
    const refused = () => {
      throw new Error(`net::ERR_CONNECTION_REFUSED at ${SITE}/`);
    };
    const first = falseBrowser(refused);
    expect(await takeShots([shot("a"), shot("b")], { site: SITE, launch: first.launch })).toMatchObject({ taken: 0, away: true, failures: [{ kind: "away" }] });
    expect([first.seen.pages.length, first.seen.closed]).toEqual([1, 1]);
    const later = falseBrowser((url) => (url.includes("/b/") ? refused() : 200));
    expect(await takeShots([shot("a"), shot("b"), shot("c")], { site: SITE, launch: later.launch })).toMatchObject({ taken: 2, away: false, failures: [{ kind: "away" }] });
  });

  it.each(["ERR_NAME_NOT_RESOLVED", "ERR_ADDRESS_UNREACHABLE", "ERR_CONNECTION_RESET", "ERR_CONNECTION_TIMED_OUT", "ERR_TIMED_OUT", "ERR_INTERNET_DISCONNECTED", "ERR_EMPTY_RESPONSE", "ERR_PROXY_CONNECTION_FAILED"])(
    "stops at the first shot for the error %s of the connection",
    async (code) => {
      const { seen, launch } = falseBrowser(() => {
        throw new Error(`page.goto: net::${code} at ${SITE}/`);
      });
      expect(await takeShots([shot("a"), shot("b"), shot("c")], { site: SITE, launch })).toMatchObject({ taken: 0, away: true, failures: [{ kind: "away" }] });
      expect(seen.pages).toHaveLength(1);
    },
  );

  it.each([
    ["the site gave no answer", "about:blank", "away", 1],
    ["the page does not tell its address", undefined, "away", 1],
    ["the site answered, and the page loads for too long", `${SITE}/pages/a/`, "failed", 2],
  ] as const)("reads a time-out of the load: %s", async (_case, address, kind, pages) => {
    const late = Object.assign(new Error("page.goto: Timeout 30000ms exceeded."), { name: "TimeoutError" });
    const { seen, launch } = falseBrowser(() => {
      throw late;
    });
    const withAddress = async (): Promise<ShotBrowser> => changed(await launch(), { url: address === undefined ? undefined : () => address });
    expect(await takeShots([shot("a"), shot("b")], { site: SITE, launch: withAddress })).toMatchObject({ taken: 0, away: kind === "away", failures: Array.from({ length: pages }, () => ({ kind })) });
    expect(seen.pages).toHaveLength(pages);
  });

  it("does not count an error of a loaded page as a site with no answer", async () => {
    const { launch } = falseBrowser(
      () => 200,
      () => {
        throw Object.assign(new Error("page.screenshot: Timeout: net::ERR_CONNECTION_RESET"), { name: "TimeoutError" });
      },
    );
    expect(await takeShots([shot("a"), shot("b")], { site: SITE, launch })).toMatchObject({ away: false, failures: [{ kind: "failed" }, { kind: "failed" }] });
  });

  it("gives the files and the failures of a plan when the browser stops in the middle of it", async () => {
    const { launch } = falseBrowser(() => 200);
    let contexts = 0;
    const result = await takeShots([shot("a"), shot("b"), shot("c")], {
      site: SITE,
      launch: async () => {
        const browser = await launch();
        const gone = async (): Promise<never> => Promise.reject(new Error("browser has been closed"));
        return { newContext: async (options) => (++contexts > 1 ? gone() : browser.newContext(options)), close: gone };
      },
    });
    expect(result).toMatchObject({ taken: 1, away: false, failures: ["b", "c"].map((name) => ({ shot: shot(name), kind: "failed", reason: "browser has been closed" })) });
    expect((await capture.spans()).find(({ name }) => name === "browser shots")!.events.map(({ name }) => name)).toEqual([SHOT_CLOSE_EVENT]);
  });

  it("keeps a shot whose context does not close, and takes the next one", async () => {
    const { launch } = falseBrowser(() => 200);
    const result = await takeShots([shot("a"), shot("b")], {
      site: SITE,
      launch: async () => {
        const browser = await launch();
        return { ...browser, newContext: async (options) => ({ ...(await browser.newContext(options)), close: async () => Promise.reject(new Error("no close")) }) };
      },
    });
    expect(result).toEqual({ taken: 2, failures: [], away: false });
    const shots = (await capture.spans()).filter(({ name }) => name === "browser shot");
    expect(shots.map(({ events }) => events.map(({ name }) => name))).toEqual([[SHOT_CLOSE_EVENT], [SHOT_CLOSE_EVENT]]);
  });

  it("makes one span for the plan and one child for each shot, with the cause and with no address", async () => {
    const { launch } = falseBrowser((url) => (url.includes("/bad/") ? 500 : 200));
    await takeShots([shot("good"), shot("bad", { answer: "ok" })], { site: SITE, launch });
    const spans = await capture.spans();
    const plan = spans.find(({ name }) => name === "browser shots")!;
    const shots = spans.filter(({ name }) => name === "browser shot");
    expect(plan.attributes).toEqual({ "browser.shots.planned": 2, "browser.shots.taken": 1, "browser.shots.failed": 1 });
    expect(shots.map(({ attributes, parentSpanContext }) => [attributes, parentSpanContext?.spanId])).toEqual([
      [{}, plan.spanContext().spanId],
      [{ "error.type": "status" }, plan.spanContext().spanId],
    ]);
    expect(JSON.stringify(spans.map(({ attributes, events }) => [attributes, events]))).not.toContain(SITE);
  });

  it("gives the error of a browser that does not start, and ends the span with it", async () => {
    await expect(takeShots([shot("a")], { site: SITE, launch: async () => Promise.reject(new Error("no browser")) })).rejects.toThrow("no browser");
    expect((await capture.spans()).map(({ name, status }) => [name, status.code])).toEqual([["browser shots", 2]]);
  });
});
