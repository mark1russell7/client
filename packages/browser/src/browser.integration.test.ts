/**
 * A print and a screenshot with a real browser. The tests run only when the search finds a
 * browser: the ubuntu runner of CI has google-chrome. Without a browser, vitest skips them.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { findBrowser } from "./browser.js";
import { renderPdf } from "./pdf.js";
import { pdfPageCount } from "./pdf-pages.js";
import { renderScreenshot } from "./screenshot.js";
import { withBrowserSession } from "./session.js";

const browser = findBrowser();
// A browser that runs as root (a container) needs --no-sandbox. A Linux runner of CI can also
// refuse the user namespaces of the sandbox, and the test page is static.
const linuxCi = process.platform === "linux" && process.env["CI"] !== undefined;
const extra = linuxCi || (process.platform !== "win32" && process.getuid?.() === 0) ? ["--no-sandbox"] : [];

describe.skipIf(browser === undefined)("renderPdf with a real browser", () => {
  it("prints an HTML page to a PDF file", async () => {
    const result = await renderPdf({
      html: "<!doctype html><html><body><h1>Test page</h1><p>A made-up line of text.</p></body></html>",
      args: extra,
      timeout: 90_000,
    });
    try {
      expect(result.bytes).toBeGreaterThan(500);
      expect(readFileSync(result.path).subarray(0, 4).toString("latin1")).toBe("%PDF");
      expect(pdfPageCount(readFileSync(result.path))).toBe(1);
    } finally {
      rmSync(dirname(result.path), { recursive: true, force: true });
    }
  }, 120_000);

  it("gives the page count of a printed page with page breaks", async () => {
    const pages = '<section>One</section><section style="break-before: page">Two</section><section style="break-before: page">Three</section>';
    const result = await renderPdf({ html: `<!doctype html><html><body>${pages}</body></html>`, args: extra, timeout: 90_000 });
    try {
      expect(pdfPageCount(readFileSync(result.path))).toBe(3);
    } finally {
      rmSync(dirname(result.path), { recursive: true, force: true });
    }
  }, 120_000);
});

describe.skipIf(browser === undefined)("renderScreenshot with a real browser", () => {
  const html = "<!doctype html><html><body style='background:#2a6'><h1>Test page</h1></body></html>";

  it.each([
    ["png", [0x89, 0x50, 0x4e, 0x47]],
    ["jpeg", [0xff, 0xd8, 0xff]],
  ] as const)("takes a %s picture of an HTML page", async (format, signature) => {
    const result = await renderScreenshot({ html, format, size: { width: 400, height: 300 }, args: extra, timeout: 90_000 });
    try {
      expect(result.format).toBe(format);
      expect(result.bytes).toBeGreaterThan(100);
      expect([...readFileSync(result.path).subarray(0, signature.length)]).toEqual([...signature]);
    } finally {
      rmSync(dirname(result.path), { recursive: true, force: true });
    }
  }, 120_000);
});

describe.skipIf(browser === undefined)("a browser session with a real browser", () => {
  it("prints 3 pages with one launch of the browser", async () => {
    const dir = mkdtempSync(join(tmpdir(), "session-integration-"));
    try {
      const results = await withBrowserSession({ args: extra, timeout: 90_000 }, async (session) => {
        const printed = [];
        for (const name of ["One", "Two", "Three"]) {
          printed.push(await session.printPdf({ html: `<!doctype html><html><body><h1>${name}</h1></body></html>` }, join(dir, `${name}.pdf`)));
        }
        expect(session.launches).toBe(1);
        return printed;
      });
      expect(results).toHaveLength(3);
      for (const result of results) {
        expect(readFileSync(result.path).subarray(0, 4).toString("latin1")).toBe("%PDF");
        expect(pdfPageCount(readFileSync(result.path))).toBe(1);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
