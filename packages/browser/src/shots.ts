/**
 * The screenshots of many pages of one site, from a plan as data, in one browser of Playwright.
 *
 * The caller starts the browser, so this package does not depend on Playwright. `renderScreenshot` and a
 * browser session take a picture with no Playwright. This plan is for a site with a stream that stays
 * open, and for a page whose status matters. It is also for a script that has a browser of Playwright.
 */

import { mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { renameWithRetry } from "@mark1russell7/files/atomic";
import { SpanKind, SpanStatusCode, context, trace, type Context, type Span } from "@opentelemetry/api";
import { BROWSER_TRACER_NAME } from "./launch.js";
import { watchNetwork, type QuietPage, type StreamRule } from "./network.js";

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

/** The name of the event of a span when a context or the browser did not close. */
export const SHOT_CLOSE_EVENT = "browser.close.failed";

/** The default time limit for the load of a page, in milliseconds. */
export const SHOT_LOAD_MS = 30_000;
/** The default time that a page gets after its load to read its data and to draw, in milliseconds. */
export const SHOT_IDLE_MS = 6_000;

/** One shot: the address of the page on the site, the screen, and the file to write. */
export interface PageShot {
  /** The address of the page, relative to the site. */
  readonly page: string;
  readonly width: number;
  readonly height: number;
  /** The path of the PNG file. The function makes its folder. */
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
  /** The listener of the requests. Only a plan with `isStream` calls it. */
  readonly on?: QuietPage["on"];
  /** The address of the page: `about:blank` until the site answers. Thus a page that loads for too long is not a site with no answer. */
  readonly url?: (() => string) | undefined;
  screenshot(options: { path: string; animations: "disabled" }): Promise<unknown>;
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
   * `networkidle` of Playwright, which counts each request.
   */
  readonly isStream?: StreamRule | undefined;
  /** This function gets each failure when it occurs. */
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

/** The text of an error of the connection: the site gave no answer, or its address is wrong. */
const AWAY =
  /\bERR_(?:CONNECTION_\w+|TIMED_OUT|NAME_NOT_RESOLVED|NAME_RESOLUTION_FAILED|ADDRESS_\w+|INTERNET_DISCONNECTED|NETWORK_\w+|EMPTY_RESPONSE|PROXY_CONNECTION_FAILED|TUNNEL_CONNECTION_FAILED|SOCKS_CONNECTION_\w+)\b|\bECONNREFUSED\b/;

/** This function adds an event to the span when a context or the browser does not close. The files and the counts of the plan stay. */
async function closeQuietly(target: { close(): Promise<void> }, span: Span): Promise<void> {
  try {
    await target.close();
  } catch {
    span.addEvent(SHOT_CLOSE_EVENT);
  }
}

/** This function gives the first line of an error. */
const firstLine = (error: unknown): string => (error instanceof Error ? error.message.split("\n")[0] || error.name : String(error));

/** This function takes one shot. It gives the failure, or `undefined` for a shot with a file. The file stays as it is until the new picture is complete. */
async function takeShot(browser: ShotBrowser, shot: PageShot, options: TakeShotsOptions, span: Span): Promise<ShotFailure | undefined> {
  const part = `${shot.file}.part.png`;
  let opened: Awaited<ReturnType<ShotBrowser["newContext"]>> | undefined;
  let page: ShotPage | undefined;
  let loaded = false;
  try {
    opened = await browser.newContext({
      viewport: { width: shot.width, height: shot.height },
      deviceScaleFactor: shot.scale ?? 1,
      colorScheme: options.colorScheme ?? "light",
      serviceWorkers: "block",
    });
    page = await opened.newPage();
    // The watch starts before the load, so that it sees each request.
    const network = options.isStream !== undefined && page.on !== undefined ? watchNetwork(page as QuietPage, { isStream: options.isStream }) : undefined;
    const answer = await page.goto(new URL(shot.page, options.site).href, { waitUntil: "load", timeout: options.loadMs ?? SHOT_LOAD_MS });
    loaded = true;
    if (shot.answer === "ok" && answer?.ok() !== true) return { shot, kind: "status", reason: `the site gave the status ${answer?.status() ?? "none"}` };
    const idleMs = options.idleMs ?? SHOT_IDLE_MS;
    if (network === undefined) await page.waitForLoadState("networkidle", { timeout: idleMs }).catch(() => undefined);
    else await network.quiet(idleMs);
    mkdirSync(dirname(shot.file), { recursive: true });
    await page.screenshot({ path: part, animations: "disabled" });
    await renameWithRetry(part, shot.file);
    return undefined;
  } catch (error) {
    rmSync(part, { force: true });
    const reason = firstLine(error);
    // A time-out of the load is no answer, unless the page already has the address of the site
    const late = page !== undefined && error instanceof Error && error.name === "TimeoutError" && (page.url?.() ?? "about:blank") === "about:blank";
    return { shot, kind: !loaded && (late || AWAY.test(reason)) ? "away" : "failed", reason };
  } finally {
    if (opened !== undefined) await closeQuietly(opened, span);
  }
}

/** This function takes one shot in its own span, a child of the span of `parent`. */
async function tracedShot(parent: Context, browser: ShotBrowser, shot: PageShot, options: TakeShotsOptions): Promise<ShotFailure | undefined> {
  const span = trace.getTracer(BROWSER_TRACER_NAME).startSpan("browser shot", { kind: SpanKind.INTERNAL }, parent);
  try {
    const failure = await context.with(trace.setSpan(parent, span), () => takeShot(browser, shot, options, span));
    if (failure !== undefined) span.setAttribute(SHOT_SPAN_ATTRIBUTES.errorType, failure.kind).setStatus({ code: SpanStatusCode.ERROR });
    return failure;
  } finally {
    span.end();
  }
}

/**
 * This function takes each shot of a plan, in order, in one browser, and closes the browser. A shot that
 * fails keeps its old file, and the function goes on, also when the browser stopped. When the site does not
 * answer the first shot, the function stops, because each other shot fails too. With an SDK of OpenTelemetry, the plan is one span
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
          options.onFailure?.(failure);
          away = index === 0 && failure.kind === "away";
          if (away) break;
        }
      } finally {
        await closeQuietly(browser, span);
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
