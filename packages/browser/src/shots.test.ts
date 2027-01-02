import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { QuietRequest } from "./network.js";
import { SHOT_IDLE_MS, SHOT_LOAD_MS, takeShots, type PageShot, type ShotBrowser, type ShotFailure } from "./shots.js";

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
function falseBrowser(status: (url: string) => number | null, paint: (type: "png" | "jpeg") => string = (type) => type) {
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
          screenshot: async ({ path, type }) => writeFileSync(path, paint(type)),
        }),
        close: async () => void seen.openContexts--,
      };
    },
    close: async () => void seen.closed++,
  };
  return { seen, launch: async () => browser };
}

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
    // With no rule, the wait is the one of Playwright.
    const old = streaming("/api/changes");
    await takeShots([shot("c")], { site: SITE, launch: old.launch, idleMs: 5 });
    expect(old.idle()).toBe(1);
  });

  it("takes the shots of a page with no listener, and the span tells that the plan did not use the rule for the streams", async () => {
    const { launch } = falseBrowser(() => 200);
    expect((await takeShots([shot("a")], { site: SITE, launch, isStream: () => false })).taken).toBe(1);
    const spans = (await capture.spans()).filter((span) => span.name === "browser shot");
    expect(spans.flatMap((span) => span.events.map((event) => event.name))).toEqual(["browser.shots.streams_ignored"]);
  });

  it("writes a JPEG picture for .jpg and .jpeg, and a PNG picture for each other extension", async () => {
    const { launch } = falseBrowser(() => 200);
    const files = ["a.jpg", "b.JPEG", "c.png", "d.new", "e"].map((name) => join(folder, name));
    await takeShots(
      files.map((file) => shot("a", { file })),
      { site: SITE, launch },
    );
    expect(files.map((file) => readFileSync(file, "utf8"))).toEqual(["jpeg", "jpeg", "png", "png", "png"]);
  });

  it("writes one whole picture when two plans write the same file at the same time", async () => {
    const plans = ["one", "two"].map((text) => takeShots([shot("a")], { site: SITE, launch: falseBrowser(() => 200, () => text).launch }));
    expect((await Promise.all(plans)).map(({ taken }) => taken)).toEqual([1, 1]);
    expect(readdirSync(join(folder, "a"))).toEqual(["picture.png"]);
  });

  it("keeps the base path of the site with keepBasePath, and an address with its own scheme", async () => {
    const { seen, launch } = falseBrowser(() => 200);
    const pages = ["/guide/?a=/b#part", "guide/", "https://other.example/x?y"];
    await takeShots(pages.map((page, index) => shot(`s${index}`, { page })), { site: "https://example.com/docs/", keepBasePath: true, launch });
    expect(seen.pages).toEqual(["https://example.com/docs/guide/?a=/b#part", "https://example.com/docs/guide/", "https://other.example/x?y"]);
  });

  it("puts a page that starts with a slash at the root of the host, when keepBasePath has no value", async () => {
    const { seen, launch } = falseBrowser(() => 200);
    await takeShots([shot("a", { page: "/docs/guide/" }), shot("b", { page: "guide/" })], { site: "https://example.com/docs/", launch });
    expect(seen.pages).toEqual(["https://example.com/docs/guide/", "https://example.com/docs/guide/"]);
  });

  it.each([true, false])("keeps the host of a page that names one, and takes the pages of a folder, with keepBasePath %s", async (keepBasePath) => {
    const { seen, launch } = falseBrowser(() => 200);
    await takeShots([shot("a", { page: "//other.example/x" })], { site: SITE, keepBasePath, launch });
    await takeShots([shot("b", { page: "index.html?q#part" })], { site: "file:///srv/site/", keepBasePath, launch });
    expect(seen.pages).toEqual([`${new URL(SITE).protocol}//other.example/x`, "file:///srv/site/index.html?q#part"]);
  });

  it("gives the result when the callback throws and when a close throws, and records each one on the span", async () => {
    const { seen, launch } = falseBrowser((url) => (url.includes("/bad/") ? 500 : 200));
    const weak = async (): Promise<ShotBrowser> => {
      const browser = await launch();
      return {
        newContext: async (options) => ({ ...(await browser.newContext(options)), close: async () => Promise.reject(new TypeError("context")) }),
        close: async () => Promise.reject(new RangeError("browser")),
      };
    };
    const onFailure = (): void => {
      throw new SyntaxError("callback");
    };
    const result = await takeShots([shot("bad", { answer: "ok" }), shot("good")], { site: SITE, launch: weak, onFailure });
    expect([result.taken, result.failures.length, seen.pages.length]).toEqual([1, 1, 2]);
    const spans = await capture.spans();
    const events = (name: string) => spans.filter((span) => span.name === name).flatMap((span) => span.events.map((event) => [event.name, event.attributes?.["error.type"]]));
    expect(events("browser shots")).toEqual([["browser.shots.callback_failed", "SyntaxError"], ["browser.shots.close_failed", "RangeError"]]);
    expect(events("browser shot")).toEqual([["browser.shots.close_failed", "TypeError"], ["browser.shots.close_failed", "TypeError"]]);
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
    const { seen, launch } = falseBrowser(() => 200, () => {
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
