/**
 * A screenshot of a page with a headless Chromium browser that is already installed. The render
 * uses the checks of the headless run of `run.ts`, and a browser session of one page. The session
 * sets the size of the page over the Chrome DevTools Protocol, and writes a PNG, JPEG or WebP picture.
 *
 * The flag `--window-size` does not set the size of a narrow page. The window of a browser has a
 * minimum width of approximately 500 px. Thus a page of 390 px had the layout of a wider page.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BrowserLauncher } from "./cdp.js";
import { checkPageUrl, headlessRender, withTemporaryFolder, type CommandRunner, type HeadlessOptions, type HeadlessRender, type PageSource, type RenderResult } from "./run.js";
import { checkScreenshotBudget, isImageFile, SCREENSHOT_EXTENSIONS, screenshotFormatOf, screenshotSizeOf, type ScreenshotFormat, type ScreenshotSize } from "./screenshot-format.js";
import { withBrowserSession, type DocumentScreenshotOptions } from "./session.js";

export {
  DEFAULT_SCREENSHOT_SIZE,
  isImageFile,
  MAX_SCREENSHOT_SIDE,
  SCREENSHOT_EXTENSIONS,
  screenshotFormatOf,
  type ScreenshotFormat,
  type ScreenshotSize,
} from "./screenshot-format.js";

/** The options of `renderScreenshot`. Give one of `url`, `html` and `file`. */
export interface RenderScreenshotOptions extends HeadlessOptions {
  /** The address of the page: `http`, `https` or `file`. */
  readonly url?: string | undefined;
  /** The HTML text. The function writes it to a temporary file. */
  readonly html?: string | undefined;
  /** The path of an HTML file. */
  readonly file?: string | undefined;
  /** The format. The default is the format of the extension of `output`, else `png`. */
  readonly format?: ScreenshotFormat | undefined;
  /** The size of the page, in CSS pixels (default: 1280 by 800). The page has this width, also a narrow one. */
  readonly size?: ScreenshotSize | undefined;
  /**
   * The virtual time that the scripts and the timers of the page get before the picture, in
   * milliseconds. Without it, the picture follows the load event.
   */
  readonly budget?: number | undefined;
  /**
   * When true, a page that does not load gives a picture of the error page of the browser. The
   * field `loadError` of the result tells the cause. This is the default. When false, such a page gives an
   * error, and an old output file stays. A call with `runner` cannot have the value false.
   */
  readonly errorPage?: boolean | undefined;
  /** The function that starts the browser (default: `pipeLauncher`). The tests give their own. */
  readonly launcher?: BrowserLauncher | undefined;
  /**
   * The function that runs the browser with the argv of `screenshotArgs`.
   *
   * @deprecated Give `launcher`. With `runner`, the flag `--window-size` sets the size, and a page
   * under approximately 500 px gets the layout of a wider page.
   */
  readonly runner?: CommandRunner | undefined;
}

/** The result of `renderScreenshot`: the path and the size of the picture, the browser program and the format. */
export interface RenderScreenshotResult extends RenderResult {
  readonly format: ScreenshotFormat;
  /**
   * The error of the load, for example `net::ERR_CONNECTION_REFUSED`. When it is present, the picture
   * shows an error page and not the page. A call with `runner` does not give it.
   */
  readonly loadError?: string | undefined;
}

/**
 * This function gives the argv of the browser. The argv has the flags of a headless screenshot,
 * the profile folder, the window size and the time budget. The extra flags and the page follow.
 *
 * @deprecated The flag `--window-size` does not set the size of a narrow page. `renderScreenshot`
 * uses this argv only with the option `runner`.
 */
export function screenshotArgs(page: string, output: string, profile: string, size: ScreenshotSize, budget?: number, extra: readonly string[] = []): string[] {
  return [
    "--headless",
    "--disable-gpu",
    "--hide-scrollbars",
    "--mute-audio",
    "--no-first-run",
    // A separate profile keeps the screenshot apart from a browser that the user has open
    `--user-data-dir=${profile}`,
    `--window-size=${size.width},${size.height}`,
    ...(budget !== undefined ? [`--virtual-time-budget=${budget}`] : []),
    `--screenshot=${output}`,
    ...extra,
    page,
  ];
}

/** This function gives the page of the options, and throws when they give not exactly one page. */
function pageOf({ url, html, file }: RenderScreenshotOptions): PageSource {
  const count = [url, html, file].filter((each) => each !== undefined).length;
  if (count !== 1) throw new Error("renderScreenshot needs one of url, html and file");
  if (url === undefined) return html !== undefined ? { html } : { file: file! };
  // An address with no scheme, for example "--flag", never reaches the argv of the browser
  checkPageUrl(url, "renderScreenshot");
  return { url };
}

/**
 * This function loads a page in a headless browser, and writes a picture of the page. It gives
 * the path and the size of the file and its format. It throws when it finds no browser, at the time
 * limit, and when the file is not a picture of the format.
 *
 * A page that does not load gives a picture of an error page, and `loadError` tells the cause. With
 * `errorPage: false`, the function throws for such a page.
 *
 * The page can load each address that it names. Give an address that you trust, or a page of your
 * own.
 */
export async function renderScreenshot(options: RenderScreenshotOptions): Promise<RenderScreenshotResult> {
  const source = pageOf(options);
  const format = screenshotFormatOf(options.output, options.format);
  const size = screenshotSizeOf(options.size);
  const { budget, errorPage = true, onHostRefusal } = options;
  checkScreenshotBudget(budget);
  if (!errorPage && options.runner !== undefined) throw new Error("The option errorPage: false does not work with the option runner. Give launcher");
  let loadError: string | undefined;
  // The policy proxy answers 403 for an http: address that the policy refuses. For the browser, that answer is a page
  const refused = new Map<string, string>();
  const render: HeadlessRender = {
    prefix: "procedures-screenshot-",
    file: `page${SCREENSHOT_EXTENSIONS[format]}`,
    noun: `${format.toUpperCase()} file`,
    argv: (page, output, profile, extra) => screenshotArgs(page, output, profile, size, budget, extra),
    isValid: (path) => isImageFile(path, format),
    drive: ({ browser, page, output, folder, args, timeout, signal }) =>
      withBrowserSession({ executable: browser, args, timeout, signal, folder, launcher: options.launcher }, async (session) => {
        // By default, a page that does not load gives a picture of the error page of the browser, as the flag --screenshot does
        let address = page;
        const shot: DocumentScreenshotOptions = { format, size, budget, errorPage, onDocument: (url) => (address = url.replace(/#.*$/s, "")) };
        const taken = await session.screenshot({ url: page }, output, shot);
        const reason = refused.get(address);
        loadError = reason === undefined ? taken.loadError : `The host policy refused ${address}: ${reason}`;
        if (!errorPage && loadError !== undefined) throw new Error(`The page ${page} did not load: ${loadError}`);
      }),
  };
  const run: RenderScreenshotOptions =
    options.hostPolicy === undefined
      ? options
      : {
          ...options,
          onHostRefusal: (refusal) => {
            refused.set(refusal.target, refusal.reason);
            onHostRefusal?.(refusal);
          },
        };
  const result = { ...(await headlessRender(render, source, run)), format };
  return loadError === undefined ? result : { ...result, loadError };
}

/** The options of `renderScreenshotBytes`: the options of `renderScreenshot`, with no `output`. */
export interface RenderScreenshotBytesOptions extends Omit<RenderScreenshotOptions, "output"> {
  /** The folder that gets the temporary folder of the picture. The default is the temporary folder of the system. */
  readonly folder?: string | undefined;
}

/** The result of `renderScreenshotBytes`: the picture, its format and the browser program. */
export interface RenderScreenshotBytesResult {
  /** The bytes of the picture. In Node.js, the value is a `Buffer`. */
  readonly data: Uint8Array;
  readonly format: ScreenshotFormat;
  /** The browser program that made the picture. */
  readonly browser: string;
  /** The error of the load, as in the result of `renderScreenshot`. When it is present, the picture shows an error page. */
  readonly loadError?: string | undefined;
}

/**
 * This function loads a page in a headless browser, and gives the picture of the window as bytes.
 * It has the options and the errors of `renderScreenshot`, with no `output`.
 *
 * The function writes the picture to a new temporary folder, and reads it. Then it removes the
 * folder, also after an error. A folder that the system does not let it remove stays, and gives no error.
 */
export async function renderScreenshotBytes(options: RenderScreenshotBytesOptions): Promise<RenderScreenshotBytesResult> {
  const { folder, ...rest } = options;
  const format = rest.format ?? "png";
  return withTemporaryFolder("procedures-screenshot-bytes-", folder, async (work) => {
    const { path, browser, loadError } = await renderScreenshot({ ...rest, format, output: join(work, `picture${SCREENSHOT_EXTENSIONS[format]}`) });
    return { data: readFileSync(path), format, browser, ...(loadError === undefined ? {} : { loadError }) };
  });
}
