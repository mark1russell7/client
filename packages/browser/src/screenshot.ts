/**
 * A screenshot of a page with a headless Chromium browser that is already installed. The render
 * uses the checks of the headless run of `run.ts`, and a browser session of one page. The session
 * sets the size of the page over the Chrome DevTools Protocol, and writes a PNG, JPEG or WebP picture.
 *
 * The flag `--window-size` does not set the size of a narrow page. The window of a browser has a
 * minimum width of approximately 500 px. Thus a page of 390 px had the layout of a wider page.
 */

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { BrowserLauncher } from "./cdp.js";
import { withTemporaryFolder } from "./files.js";
import { headlessFlags } from "./flags.js";
import { headlessRender, type CommandRunner, type HeadlessOptions, type HeadlessRender, type RenderResult } from "./run.js";
import { checkScreenshotBudget, hasImageSignature, SCREENSHOT_EXTENSIONS, screenshotFormatOf, screenshotSizeOf, type ScreenshotFormat, type ScreenshotSize } from "./screenshot-format.js";
import { withBrowserSession, type PageSettings } from "./session.js";
import { sourceOf } from "./source.js";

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
export interface RenderScreenshotOptions extends HeadlessOptions, PageSettings {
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
  /** The function that starts the browser (default: `pipeLauncher`). The tests give their own. */
  readonly launcher?: BrowserLauncher | undefined;
  /**
   * The function that runs the browser with the argv of `screenshotArgs`.
   *
   * @deprecated Give `launcher`. With `runner`, the flag `--window-size` sets the size, and a page
   * under approximately 500 px gets the layout of a wider page. The version 1.0.0, or the first version after 2027-12-31, removes it.
   */
  readonly runner?: CommandRunner | undefined;
}

/** The result of `renderScreenshot`: the path and the size of the picture, the browser program and the format. */
export interface RenderScreenshotResult extends RenderResult {
  readonly format: ScreenshotFormat;
}

/**
 * This function gives the argv of the browser. The argv has the flags of a headless screenshot,
 * the profile folder, the window size and the time budget. The extra flags and the page follow.
 *
 * @deprecated The flag `--window-size` does not set the size of a narrow page. `renderScreenshot`
 * uses this argv only with the option `runner`. The version 1.0.0, or the first version after 2027-12-31, removes it.
 */
export function screenshotArgs(page: string, output: string, profile: string, size: ScreenshotSize, budget?: number, extra: readonly string[] = []): string[] {
  return [
    ...headlessFlags(profile),
    `--window-size=${size.width},${size.height}`,
    ...(budget !== undefined ? [`--virtual-time-budget=${budget}`] : []),
    `--screenshot=${output}`,
    ...extra,
    page,
  ];
}

/** The options of a picture that the flags of the browser cannot do. */
const PROTOCOL_ONLY = ["waitFor", "loadMs", "answer"] as const;

/**
 * This function loads a page in a headless browser, and writes a picture of the page. It gives
 * the path and the size of the file and its format. It throws when it finds no browser, at the time
 * limit, and when the file is not a picture of the format.
 *
 * The page can load each address that it names. Give an address that you trust, or a page of your
 * own.
 */
export async function renderScreenshot(options: RenderScreenshotOptions): Promise<RenderScreenshotResult> {
  const source = sourceOf(options, "renderScreenshot");
  const format = screenshotFormatOf(options.output, options.format);
  const size = screenshotSizeOf(options.size);
  const { budget, waitFor, loadMs, answer, launcher, clock } = options;
  checkScreenshotBudget(budget);
  const alone = options.runner === undefined ? undefined : PROTOCOL_ONLY.find((name) => options[name] !== undefined);
  if (alone !== undefined) throw new Error(`The option ${alone} of renderScreenshot does not work with the option runner`);
  const render: HeadlessRender = {
    kind: "screenshot",
    format,
    prefix: "procedures-screenshot-",
    file: `page${SCREENSHOT_EXTENSIONS[format]}`,
    noun: `${format.toUpperCase()} file`,
    argv: (page, output, profile, extra) => screenshotArgs(page, output, profile, size, budget, extra),
    isValid: (head) => hasImageSignature(head, format),
    drive: ({ browser, page, output, folder, args, signal, done }) =>
      withBrowserSession({ executable: browser, args, timeout: 0, signal, folder, launcher, clock }, (session) =>
        // A page that does not load gives a picture of the error page of the browser, as the flag --screenshot does
        session.screenshot({ url: page }, output, { format, size, budget, waitFor, loadMs, answer, errorPage: answer === undefined }).finally(done),
      ),
  };
  return { ...(await headlessRender(render, source, options)), format };
}

/** The options of `renderScreenshotBytes`: the options of `renderScreenshot`, with no `output`. */
export type RenderScreenshotBytesOptions = Omit<RenderScreenshotOptions, "output">;

/** The result of `renderScreenshotBytes`: the picture in place of the path and the size, and each other field of `renderScreenshot`. */
export interface RenderScreenshotBytesResult extends Omit<RenderScreenshotResult, "path" | "bytes"> {
  /** The bytes of the picture. In Node.js, the value is a `Buffer`. */
  readonly data: Uint8Array;
}

/**
 * This function loads a page in a headless browser, and gives the picture of the window as bytes.
 * It has the options and the errors of `renderScreenshot`, with no `output`.
 *
 * The function writes the picture to a new temporary folder, and reads it. Then it removes the
 * folder, also after an error. A folder that the system does not let it remove stays, and gives one log record.
 */
export async function renderScreenshotBytes(options: RenderScreenshotBytesOptions): Promise<RenderScreenshotBytesResult> {
  const format = screenshotFormatOf(undefined, options.format);
  return withTemporaryFolder("procedures-screenshot-bytes-", options.folder, async (work) => {
    const { path, bytes: _bytes, ...rest } = await renderScreenshot({ ...options, format, output: join(work, `picture${SCREENSHOT_EXTENSIONS[format]}`) });
    return { data: await readFile(path), ...rest };
  });
}
