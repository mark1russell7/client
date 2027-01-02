/**
 * A print and a screenshot with a real browser. The tests run only when the search finds a
 * browser: the ubuntu runner of CI has google-chrome. Without a browser, vitest skips them.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { findBrowser } from "./browser.js";
import { renderPdf } from "./pdf.js";
import { pdfPageCount } from "./pdf-pages.js";
import { renderScreenshot, renderScreenshotBytes } from "./screenshot.js";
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

/** This function gives the width, the height and the first pixel of a PNG picture of 8 bits for each channel. */
function readPng(png: Buffer): { width: number; height: number; pixel: number[] } {
  const parts: Buffer[] = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) {
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  }
  // The first byte is the filter of the row. The first pixel has no neighbor, so each filter keeps its value
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20), pixel: [...inflateSync(Buffer.concat(parts)).subarray(1, 4)] };
}

/** A page that is green when its script reads the given size, else red. */
const probePage = (width: number, height: number, after = 0): string =>
  `<!doctype html><html style="background:#f00"><body><script>setTimeout(() => { document.documentElement.style.background = innerWidth === ${width} && innerHeight === ${height} ? "#0f0" : "#f00"; }, ${after});</script></body></html>`;

describe.skipIf(browser === undefined)("renderScreenshot with a real browser", () => {
  it.each([
    ["a phone", { width: 390, height: 844 }, undefined],
    ["a page narrower than each phone", { width: 200, height: 200 }, undefined],
    ["a page with a timer in its budget", { width: 390, height: 844 }, 5_000],
  ] as const)("gives %s the width that its script reads", async (_name, size, budget) => {
    const html = probePage(size.width, size.height, budget === undefined ? 0 : 4_000);
    const { data } = await renderScreenshotBytes({ html, size, budget: budget ?? 100, args: extra, timeout: 90_000 });
    expect(readPng(Buffer.from(data))).toEqual({ ...size, pixel: [0, 255, 0] });
  }, 120_000);

  it("gives a picture of the error page of a page that does not load", async () => {
    const { data } = await renderScreenshotBytes({ file: join(tmpdir(), "no-such-folder", "no-such-page.html"), size: { width: 390, height: 300 }, args: extra, timeout: 90_000 });
    expect(readPng(Buffer.from(data))).toMatchObject({ width: 390, height: 300 });
  }, 120_000);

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

describe.skipIf(browser === undefined)("a page of a session with a real browser", () => {
  it("runs scripts, waits across a navigation, and reads the text that a reader sees", async () => {
    await withBrowserSession({ args: extra, timeout: 90_000 }, async (session) => {
      const html = `<!doctype html><title>First</title><p>Seen</p><p style="display:none">Hidden</p><p id="later"></p>
        <script>setTimeout(() => { document.querySelector("#later").textContent = "Later"; }, 100);</script>`;
      const seen = await session.page({ html }, async (page) => {
        const width = await page.evaluate<number>("Promise.resolve(innerWidth)");
        await page.waitFor("document.querySelector('#later').textContent");
        const text = await page.text();
        const failure = await page.evaluate("missing.call()").catch((error: unknown) => String(error));
        await page.evaluate("void setTimeout(() => location.reload(), 50), void (globalThis.old = true)");
        await page.waitFor("globalThis.old === undefined && document.readyState === 'complete'", { timeout: 20_000 });
        return { width, text, failure, title: await page.evaluate("document.title") };
      }, { size: { width: 390, height: 600 } });
      expect(seen).toMatchObject({ width: 390, title: "First" });
      expect(seen.text).toMatch(/^Seen\s+Later$/);
      expect(seen.failure).toContain("ReferenceError: missing is not defined");
    });
  }, 120_000);
});
