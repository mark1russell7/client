/**
 * A print and a screenshot with a real browser. The tests run only when the search finds a
 * browser: the ubuntu runner of CI has google-chrome. Without a browser, vitest skips them.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { findBrowser } from "./browser.js";
import { renderPdf } from "./pdf.js";
import { pdfPageCount } from "./pdf-pages.js";
import { createHostPolicy } from "@procedures/http";
import { withSite } from "../test/site.js";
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
    const { data, loadError } = await renderScreenshotBytes({ file: join(tmpdir(), "no-such-folder", "no-such-page.html"), size: { width: 390, height: 300 }, args: extra, timeout: 90_000 });
    expect(readPng(Buffer.from(data))).toMatchObject({ width: 390, height: 300 });
    expect(loadError).toBe("net::ERR_FILE_NOT_FOUND");
  }, 120_000);

  it("tells that the host policy refused the address of the page, also after a redirect", async () => {
    await withSite({ "/away": (_request, response) => void response.writeHead(302, { location: "http://127.0.0.2:18999/" }).end(), "/page": "<h1>ok</h1>" }, async (site) => {
      const hostPolicy = createHostPolicy({ allow: [new URL(site).host], publicHosts: false });
      const shot = { hostPolicy, args: extra, timeout: 90_000 };
      await expect(renderScreenshotBytes({ url: `${site}/page`, ...shot })).resolves.not.toHaveProperty("loadError");
      const refused = await renderScreenshotBytes({ url: `${site}/away#part`, ...shot });
      expect(refused.loadError).toMatch(/^The host policy refused http:\/\/127\.0\.0\.2:18999\/: /);
      await expect(renderScreenshotBytes({ url: `${site}/away`, ...shot, errorPage: false })).rejects.toThrow(/did not load: The host policy refused/);
    });
  }, 120_000);

  it("ends the work on a page that redirects, opens a dialog or gives no document", async () => {
    const events = (_request: IncomingMessage, response: ServerResponse): void => {
      response.writeHead(200, { "content-type": "text/event-stream" }).write("data: 1\n\n");
    };
    const green = "<body style='background:#2a6'></body>";
    const pages: Record<string, string | ((request: IncomingMessage, response: ServerResponse) => void)> = {
      "/green": green,
      "/script": "<script>location.replace('/green')</script>",
      "/meta": "<meta http-equiv=refresh content='0;url=/green'>",
      "/dialogs": `${green}<script>alert(1);if(!confirm(2)&&prompt(3)===null)document.body.style.background='#a26'</script>`,
      "/print": "<body onbeforeprint='alert(1)'>A page</body>",
      "/to-empty": `${green}<script>location.href='/empty'</script>`,
      "/empty": (_request, response) => void response.writeHead(204).end(),
      "/file": (_request, response) => void response.writeHead(200, { "content-type": "application/zip", "content-disposition": "attachment" }).end("PK"),
      "/events": events,
      "/stream": "<body><script>new EventSource('/events');setTimeout(()=>document.body.style.background='#2a6',500)</script></body>",
      "/later": "<body><script>setTimeout(()=>location.href='/timer',500)</script></body>",
      "/timer": "<body><script>setTimeout(()=>document.body.style.background='#2a6',500)</script></body>",
      "/again": "<body><script>setTimeout(()=>location.reload(),10)</script></body>",
    };
    await withSite(pages, async (site) => {
      const folder = mkdtempSync(join(tmpdir(), "browser-ends-"));
      try {
        // Before, each of these pages held the session until the time limit: a limit of 20 seconds makes the fault an error
        await withBrowserSession({ args: extra, timeout: 20_000 }, async (session) => {
          const colorOf = async (path: string, budget?: number): Promise<string> => {
            const output = join(folder, `${path.slice(1)}.png`);
            await session.screenshot({ url: site + path }, output, { size: { width: 40, height: 40 }, budget });
                        return `#${Buffer.from(readPng(readFileSync(output)).pixel).toString("hex")}`;
          };
          for (const path of ["/script", "/meta", "/to-empty"]) expect(await colorOf(path), path).toBe("#22aa66");
          expect(await colorOf("/dialogs")).toBe("#aa2266");
          expect(await colorOf("/stream", 1000)).toBe("#22aa66");
          expect(await colorOf("/later", 1000)).toBe("#22aa66");
          expect((await session.printPdf({ url: `${site}/print` }, join(folder, "print.pdf"))).bytes).toBeGreaterThan(0);
          for (const path of ["/empty", "/file"]) {
            await expect(session.screenshot({ url: site + path }, join(folder, "none.png"), { errorPage: true }), path).rejects.toThrow(`The page ${site}${path} did not load: net::ERR_ABORTED`);
          }
          await expect(session.screenshot({ url: `${site}/again` }, join(folder, "none.png"), { budget: 1000 })).rejects.toThrow("more than 20 documents");
        });
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    });
  }, 240_000);

  describe("with hostPolicy", () => {
    it("sends no request to a refused host, from an address and from an html page", async () => {
      await withSite({ "/secret": "A secret" }, async (refused, refusedSeen) => {
        const inside = `<iframe src="${refused}/frame"></iframe><img src="/moved"><script>
          new WebSocket("${refused.replace("http", "ws")}/socket");
          fetch("${refused}/fetch", { mode: "no-cors" }).catch(() => {});
        </script>`;
        const pages = {
          "/": `<body style="background:#2a6">${inside}</body>`,
          "/moved": (_request: IncomingMessage, response: ServerResponse) => void response.writeHead(302, { location: `${refused}/moved` }).end(),
        };
        await withSite(pages, async (site, seen) => {
          const hostPolicy = createHostPolicy({ allow: [new URL(site).host], publicHosts: false });
          for (const source of [{ url: `${site}/` }, { html: pages["/"].replace("/moved", `${site}/moved`) }]) {
            const reported: string[] = [];
            const { data, loadError } = await renderScreenshotBytes({ ...source, hostPolicy, onHostRefusal: ({ target }) => reported.push(target), size: { width: 40, height: 40 }, budget: 500, args: extra, timeout: 60_000 });
            expect([loadError, readPng(Buffer.from(data)).pixel]).toEqual([undefined, [0x22, 0xaa, 0x66]]);
            expect(seen.filter((path) => path === "/moved").length).toBeGreaterThan(0);
            // The policy saw each of the four requests, and the server of the refused host saw none
            for (const path of ["/frame", "/moved", "/fetch"]) expect(reported).toContain(`${refused}${path}`);
            expect(reported.some((target) => target.includes(new URL(refused).host) && !target.startsWith("http"))).toBe(true);
            expect(refusedSeen).toEqual([]);
          }
          // The same page with no policy gets to the server, so the test sees such a request
          await renderScreenshotBytes({ url: `${site}/`, size: { width: 40, height: 40 }, budget: 500, args: extra, timeout: 60_000 });
          expect(refusedSeen).toContain("/frame");
        });
      });
    }, 240_000);

    it("shows no local file in an html page, unless localFiles is true", async () => {
      const folder = mkdtempSync(join(tmpdir(), "browser-local-"));
      try {
        writeFileSync(join(folder, "secret.html"), "<body style='background:#a26'></body>");
        const html = `<body style="background:#2a6;margin:0"><iframe src="${pathToFileURL(join(folder, "secret.html")).href}" style="border:0;width:100%;height:100%"></iframe></body>`;
        const options = { html, hostPolicy: createHostPolicy({ publicHosts: false }), size: { width: 40, height: 40 }, budget: 300, args: extra, timeout: 60_000 };
        expect(readPng(Buffer.from((await renderScreenshotBytes(options)).data)).pixel).not.toEqual([0xaa, 0x22, 0x66]);
        expect(readPng(Buffer.from((await renderScreenshotBytes({ ...options, localFiles: true })).data)).pixel).toEqual([0xaa, 0x22, 0x66]);
        const printed = await renderPdf({ html: "<p>A page</p>", hostPolicy: options.hostPolicy, output: join(folder, "page.pdf"), args: extra, timeout: 60_000 });
        expect(pdfPageCount(readFileSync(printed.path))).toBe(1);
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    }, 240_000);
  });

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
