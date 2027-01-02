/**
 * browser.screenshot procedure
 *
 * This procedure takes a picture of a page with a headless Chromium browser that is already installed.
 * Each request of the page goes through the host policy of the module.
 */

import { checkHost, type HostPolicy } from "@procedures/http";
import type { BrowserLauncher } from "../../cdp.js";
import type { FindBrowserOptions } from "../../browser.js";
import { renderScreenshot } from "../../screenshot.js";
import { DEFAULT_SCREENSHOT_SIZE } from "../../screenshot-format.js";
import type { BrowserScreenshotInput, BrowserScreenshotOutput } from "../../types.js";

/** The largest number of refused hosts in the output. */
const MAX_REFUSED = 100;

/** The settings that the host of the procedures gives, and that a caller cannot change. */
export interface ScreenshotSettings {
  readonly policy: HostPolicy;
  readonly search: FindBrowserOptions;
  readonly args?: readonly string[] | undefined;
  readonly launcher?: BrowserLauncher | undefined;
}

/** This function gives the host of a refused request. The target is `host:port` for a tunnel, else a URL. */
function refusedHost(target: string): string {
  return target.includes("://") && URL.canParse(target) ? new URL(target).host : target;
}

/**
 * This function takes the picture. It refuses an address that the host policy does not permit before the start of the browser.
 * A request of the page to another refused host gets the status 403, and the output names the host.
 */
export async function browserScreenshot(input: BrowserScreenshotInput, settings: ScreenshotSettings, signal?: AbortSignal): Promise<BrowserScreenshotOutput> {
  if (input.url !== undefined) await checkHost(settings.policy, new URL(input.url), ["browser", "screenshot"]);
  const refused = new Set<string>();
  const { path, bytes, format, browser } = await renderScreenshot({
    ...settings.search,
    url: input.url,
    html: input.html,
    file: input.file,
    output: input.output,
    format: input.format,
    size: { width: input.width ?? DEFAULT_SCREENSHOT_SIZE.width, height: input.height ?? DEFAULT_SCREENSHOT_SIZE.height },
    budget: input.budget,
    timeout: input.timeout,
    args: settings.args,
    launcher: settings.launcher,
    signal,
    hostPolicy: settings.policy,
    onHostRefusal: ({ target }) => {
      if (refused.size < MAX_REFUSED) refused.add(refusedHost(target));
    },
  });
  return { path, bytes, format, browser, refused: [...refused] };
}
