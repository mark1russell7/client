import { describe, expect, it } from "vitest";
import * as browser from "./index.js";

describe("the package root", () => {
  it("gives the search, the renders and the browser session", () => {
    for (const name of ["findBrowser", "launchChromium", "renderPdf", "renderScreenshot", "pdfPageCount", "openBrowserSession", "withBrowserSession", "sessionArgs", "pipeLauncher", "CdpConnection", "parseChromeBookmarks"]) {
      expect(typeof (browser as Record<string, unknown>)[name]).toBe("function");
    }
    expect(browser.CdpError.prototype).toBeInstanceOf(Error);
  });
});
