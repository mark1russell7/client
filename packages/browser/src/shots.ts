/**
 * The screenshots of many pages of one site, from a plan as data, in one browser of Playwright.
 *
 * The caller starts the browser, so this package does not depend on Playwright. `renderScreenshot` and a
 * browser session take a picture with no Playwright. This plan is for a site with a stream that stays
 * open, and for a page whose status matters. It is also for a script that has a browser of Playwright.
 */

import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { writeFileAtomic } from "@mark1russell7/files/atomic";
import { joinUrlPath } from "@mark1russell7/files/url-path";
import { errorMessage } from "@mark1russell7/text";
import { SpanKind, SpanStatusCode, context, trace, type Context, type Span } from "@opentelemetry/api";
import { withTemporaryFolder } from "./files.js";
import { watchNetwork, type NetworkWatch, type QuietPage, type StreamRule } from "./network.js";
import { SCREENSHOT_EXTENSIONS } from "./screenshot-format.js";
import { BROWSER_TRACER_NAME, errorType } from "./signals.js";

/** The names of the attributes of the spans of `takeShots`. No span has an address, a path or an error text. */
export const SHOT_SPAN_ATTRIBUTES = {
  /** The count of the shots of the plan. */
  planned: "browser.shots.planned",
  /** The count of the shots with a file. */
  taken: "browser.shots.taken",
  /** The count of the shots that failed. */
  failed: "browser.shots.failed",
  /** The cause of a failed shot: `status`, `away` or `failed`. */
  errorType: "error.type",
} as const;

/** The names of the span events of `takeShots`. Each event has the type of the error. */
export const SHOT_EVENTS = {
  /** The callback `onFailure` threw. The plan goes on. */
  callbackFailed: "browser.shots.callback_failed",
  /** A close of the browser or of a context threw. The files stay. */
  closeFailed: "browser.shots.close_failed",
} as const;

/** The default time limit for the load of a page, in milliseconds. */
export const SHOT_LOAD_MS = 30_000;
/** The default time that a page gets after its load to read its data and to draw, in milliseconds. */
export const SHOT_IDLE_MS = 6_000;

/** One shot: the address of the page on the site, the screen, and the file to write. */
export interface PageShot {
  /** The address of the page, relative to the site. An address with its own scheme stays as it is. */
  readonly page: string;
  readonly width: number;
  readonly height: number;
  /** The path of the file. The extension `.jpg` or `.jpeg` gives a JPEG picture, and each other extension gives a PNG picture. The function makes its folder. */
  readonly file: string;
  /** The pixels of the file for each pixel of the screen. The default is 1. */
  readonly scale?: number | undefined;
  /** With `ok`, an answer that is not a success gives no file. With no value, the shot shows each answer, also an error page. */
  readonly answer?: "ok" | undefined;
}

/** The part of a page of Playwright that a shot uses. */
export interface ShotPage {
  goto(url: string, options: { waitUntil: "load"; timeout: number }): Promise<{ ok(): boolean; status(): number } | null>;
  waitForLoadState(state: "networkidle", options: { timeout: number }): Promise<void>;
  /** The listener of the requests. A plan with `isStream` needs it. */
  readonly on?: QuietPage["on"];
  readonly off?: QuietPage["off"];
  /** This method writes the picture to `path` in the format `type`. */
  screenshot(options: { path: string; type: "png" | "jpeg"; animations: "disabled" }): Promise<unknown>;
}

/** The part of a browser of Playwright that a shot uses. */
export interface ShotBrowser {
  newContext(options: {
    viewport: { width: number; height: number };
    deviceScaleFactor: number;
    colorScheme: "light" | "dark";
    serviceWorkers: "block";
  }): Promise<{ newPage(): Promise<ShotPage>; close(): Promise<void> }>;
  close(): Promise<void>;
}

/** Why a shot has no file: the site gave a bad status, the site does not answer, or the page failed. */
export type ShotFailureKind = "status" | "away" | "failed";

/** A shot that has no new file. */
export interface ShotFailure {
  readonly shot: PageShot;
  readonly kind: ShotFailureKind;
  /** One line for a person. */
  readonly reason: string;
}

/** The options of `takeShots`. */
export interface TakeShotsOptions {
  /** The address of the site, for example `http://127.0.0.1:8080`. */
  readonly site: string;
  /**
   * When true, the path of `site` comes before the path of each page: the page `/guide/` of the site `https://example.com/docs/` is
   * `https://example.com/docs/guide/`. The default is false, and a page that starts with `/` is then at the root of the host.
   */
  readonly keepBasePath?: boolean | undefined;
  /** This function starts the browser. A plan with no shot does not call it. */
  readonly launch: () => Promise<ShotBrowser>;
  /** The colors of each page. The default is `light`. */
  readonly colorScheme?: "light" | "dark" | undefined;
  /** The time limit for the load of a page, in milliseconds. */
  readonly loadMs?: number | undefined;
  /** The time that a page gets after its load. A page with an open stream is not idle, so this time then ends with no error. */
  readonly idleMs?: number | undefined;
  /**
   * This function tells if a request of the page is a stream that stays open. The wait after the load then does not count
   * it. A page with a stream gets its picture as soon as each other request ended. With no value, the wait is the state
   * `networkidle` of Playwright, which counts each request. A page with no function `on` then gives an error.
   */
  readonly isStream?: StreamRule | undefined;
  /** This function gets each failure when it occurs. An error of the function does not stop the plan. */
  readonly onFailure?: ((failure: ShotFailure) => void) | undefined;
}

/** The result of a plan. */
export interface ShotsResult {
  /** The count of the shots with a file. */
  readonly taken: number;
  readonly failures: readonly ShotFailure[];
  /** True when the site did not answer the first shot. Then the function tried no other shot. */
  readonly away: boolean;
}

/** This function gives the first line of an error. */
const firstLine = (error: unknown): string => errorMessage(error).split("\n")[0] || errorType(error);

/** This function records an error that does not stop the plan, as an event of the span. */
const record = (span: Span, name: string, error: unknown): void => void span.addEvent(name, { [SHOT_SPAN_ATTRIBUTES.errorType]: errorType(error) });

/** This function gives the format of the file of a shot. Playwright makes only PNG and JPEG pictures. */
const shotFormatOf = ({ file }: PageShot): "png" | "jpeg" => (/\.jpe?g$/i.test(file) ? "jpeg" : "png");

/**
 * This function gives the address of a page of the site. With `keepBasePath`, the path of the site comes before the path of the page.
 * A page with its own host, for example `//other.example/x`, keeps that host.
 */
function shotUrl(page: string, { site, keepBasePath }: TakeShotsOptions): string {
  const url = new URL(site);
  if (keepBasePath !== true || URL.canParse(page) || /^[\\/]{2}/.test(page)) return new URL(page, url).href;
  // The URL class reads the query and the fragment, and it encodes the path. The host of this address is not in the result
  const { pathname, search, hash } = new URL(page, "http://page.invalid");
  url.pathname = joinUrlPath(url.pathname, pathname);
  url.search = search;
  url.hash = hash;
  return url.href;
}

/** An error of the caller: each shot of the plan has it, so it ends the plan. */
class NoListenerError extends Error {}

/** This function takes one shot. It gives the failure, or `undefined` for a shot with a file. The file stays as it is until the new picture is complete. */
async function takeShot(span: Span, browser: ShotBrowser, shot: PageShot, options: TakeShotsOptions): Promise<ShotFailure | undefined> {
  const context = await browser.newContext({
    viewport: { width: shot.width, height: shot.height },
    deviceScaleFactor: shot.scale ?? 1,
    colorScheme: options.colorScheme ?? "light",
    serviceWorkers: "block",
  });
  let network: NetworkWatch | undefined;
  try {
    const page = await context.newPage();
    // The watch starts before the load, so that it sees each request.
    if (options.isStream !== undefined) {
      if (page.on === undefined) throw new NoListenerError("The option isStream needs a page with the function on");
      network = watchNetwork(page as QuietPage, { isStream: options.isStream });
    }
    const answer = await page.goto(shotUrl(shot.page, options), { waitUntil: "load", timeout: options.loadMs ?? SHOT_LOAD_MS });
    if (shot.answer === "ok" && answer?.ok() !== true) return { shot, kind: "status", reason: `the site gave the status ${answer?.status() ?? "none"}` };
    const idleMs = options.idleMs ?? SHOT_IDLE_MS;
    if (network === undefined) await page.waitForLoadState("networkidle", { timeout: idleMs }).catch(() => undefined);
    else await network.quiet(idleMs);
    const type = shotFormatOf(shot);
    // Each shot has its own temporary folder, so two plans can write the same file at the same time
    await withTemporaryFolder("procedures-shot-", undefined, async (folder) => {
      const path = join(folder, `shot${SCREENSHOT_EXTENSIONS[type]}`);
      await page.screenshot({ path, type, animations: "disabled" });
      const bytes = await readFile(path);
      await mkdir(dirname(shot.file), { recursive: true });
      await writeFileAtomic(shot.file, bytes, { fsync: false });
    });
    return undefined;
  } catch (error) {
    if (error instanceof NoListenerError) throw error;
    const reason = firstLine(error);
    return { shot, kind: /ERR_CONNECTION_REFUSED|ECONNREFUSED/.test(reason) ? "away" : "failed", reason };
  } finally {
    network?.close();
    await context.close().catch((error: unknown) => record(span, SHOT_EVENTS.closeFailed, error));
  }
}

/** This function takes one shot in its own span, a child of the span of `parent`. */
async function tracedShot(parent: Context, browser: ShotBrowser, shot: PageShot, options: TakeShotsOptions): Promise<ShotFailure | undefined> {
  const span = trace.getTracer(BROWSER_TRACER_NAME).startSpan("browser shot", { kind: SpanKind.INTERNAL }, parent);
  try {
    const failure = await context.with(trace.setSpan(parent, span), () => takeShot(span, browser, shot, options));
    if (failure !== undefined) span.setAttribute(SHOT_SPAN_ATTRIBUTES.errorType, failure.kind).setStatus({ code: SpanStatusCode.ERROR });
    return failure;
  } finally {
    span.end();
  }
}

/**
 * This function takes each shot of a plan, in order, in one browser, and closes the browser. A shot that
 * fails keeps its old file, and the function goes on. When the site does not answer the first shot, the
 * function stops, because each other shot fails too. With an SDK of OpenTelemetry, the plan is one span
 * with one child for each shot.
 *
 * @example
 * ```ts
 * import { chromium } from "playwright";
 * import { launchChromium, takeShots } from "@procedures/browser";
 *
 * const plan = [{ page: "/", width: 1280, height: 800, file: "shots/home.png" }];
 * const { taken, failures } = await takeShots(plan, { site: "http://127.0.0.1:8080", launch: () => launchChromium(chromium) });
 * ```
 */
export async function takeShots(plan: readonly PageShot[], options: TakeShotsOptions): Promise<ShotsResult> {
  const failures: ShotFailure[] = [];
  let taken = 0;
  let away = false;
  if (plan.length === 0) return { taken, failures, away };
  const span = trace.getTracer(BROWSER_TRACER_NAME).startSpan("browser shots", { kind: SpanKind.INTERNAL, attributes: { [SHOT_SPAN_ATTRIBUTES.planned]: plan.length } });
  const inPlan = trace.setSpan(context.active(), span);
  try {
    await context.with(inPlan, async () => {
      const browser = await options.launch();
      try {
        for (const [index, shot] of plan.entries()) {
          const failure = await tracedShot(inPlan, browser, shot, options);
          if (failure === undefined) {
            taken += 1;
            continue;
          }
          failures.push(failure);
          try {
            options.onFailure?.(failure);
          } catch (error) {
            record(span, SHOT_EVENTS.callbackFailed, error);
          }
          away = index === 0 && failure.kind === "away";
          if (away) break;
        }
      } finally {
        await browser.close().catch((error: unknown) => record(span, SHOT_EVENTS.closeFailed, error));
      }
    });
    if (failures.length > 0) span.setStatus({ code: SpanStatusCode.ERROR });
    return { taken, failures, away };
  } catch (error) {
    span.setStatus({ code: SpanStatusCode.ERROR });
    throw error;
  } finally {
    span.setAttributes({ [SHOT_SPAN_ATTRIBUTES.taken]: taken, [SHOT_SPAN_ATTRIBUTES.failed]: failures.length });
    span.end();
  }
}
