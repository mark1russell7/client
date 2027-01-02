/**
 * A print and a screenshot with a real browser. The tests run only when the search finds a
 * browser: the ubuntu runner of CI has google-chrome. Without a browser, vitest skips them.
 */

import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { inflateSync } from "node:zlib";
import { faultPlanOf, type Fault, type FaultAction } from "@mark1russell7/rigor-chaos";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { describe, expect, it, onTestFinished } from "vitest";
import { scratch } from "../test/scratch.js";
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

/** This function starts a server on this computer for one test, and gives its address. */
async function serve(listener: RequestListener): Promise<{ address: string; port: number; server: Server; stop: () => Promise<void> }> {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const stop = async (): Promise<void> => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };
  onTestFinished(stop);
  return { address: `http://127.0.0.1:${port}/`, port, server, stop };
}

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
    const { address, stop } = await serve(() => undefined);
    await stop();
    const { data } = await renderScreenshotBytes({ url: address, size: { width: 390, height: 300 }, args: extra, timeout: 90_000 });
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

/** A small site: each path is one case of a page of the web. */
const site: RequestListener = (request, response) => {
  const path = new URL(request.url ?? "/", "http://site.test").pathname;
  const page = (html: string, status = 200, headers: Record<string, string> = {}): void => void response.writeHead(status, { "content-type": "text/html", ...headers }).end(`<!doctype html><html><body>${html}</body></html>`);
  if (path === "/missing") return page("<h1>Not here</h1>", 404);
  if (path === "/moved") return page("", 302, { location: "/" });
  if (path === "/refresh") return page('<meta http-equiv="refresh" content="0;url=/two-pages">');
  if (path === "/two-pages") return page('<p>1</p><p style="break-before: page">2</p>');
  if (path === "/dialog") return page("<script>alert('wait'); confirm('wait')</script><p>After</p>");
  if (path === "/broken") return page("<script>throw new Error('a broken script')</script>");
  if (path === "/open-image") return page('<h1>Text</h1><img src="/never">');
  // This answer does not come, so the load event does not come
  if (path === "/never") return undefined;
  if (path === "/cookie") return page(`<pre>${request.headers.cookie ?? "none"}</pre>`, request.headers.cookie === undefined ? 200 : 409, { "set-cookie": "visit=1" });
  return page("<h1>Home</h1>");
};

describe.skipIf(browser === undefined)("a page of a server with a real browser", () => {
  it("gives the status, follows the redirects, answers the dialogs and tells the errors of the scripts", async () => {
    const { address } = await serve(site);
    const folder = scratch();
    await withBrowserSession({ args: extra, timeout: 30_000 }, async (session) => {
      const print = (path: string, options = {}) => session.printPdf({ url: new URL(path, address).href }, join(folder, "a.pdf"), options);
      expect(await print("/")).toMatchObject({ status: 200 });
      expect(await print("/missing")).toMatchObject({ status: 404 });
      await expect(print("/missing", { answer: "ok" })).rejects.toMatchObject({ code: "BAD_STATUS" });
      expect(await print("/moved", { answer: "ok" })).toMatchObject({ status: 200 });
      // The page with the refresh has 1 sheet, and its next page has 2
      expect(await print("/refresh")).toMatchObject({ status: 200 });
      expect(pdfPageCount(readFileSync(join(folder, "a.pdf")))).toBe(2);
      expect(await print("/dialog")).toMatchObject({ status: 200 });
      expect((await print("/broken")).pageErrors?.[0]).toContain("a broken script");
    });
  }, 120_000);

  it("shows a page with a request that does not end, after loadMs", async () => {
    const { address } = await serve(site);
    const result = await renderPdf({ url: `${address}open-image`, loadMs: 1_000, folder: scratch(), args: extra, timeout: 60_000 });
    expect(result).toMatchObject({ status: 200, incomplete: true });
  }, 120_000);

  it("gives each page its own cookies, and the option sharedStorage gives them one storage", async () => {
    const { address } = await serve(site);
    const folder = scratch();
    for (const sharedStorage of [false, true]) {
      const statuses = await withBrowserSession({ args: extra, timeout: 30_000, sharedStorage }, async (session) => {
        const first = await session.printPdf({ url: `${address}cookie` }, join(folder, "1.pdf"));
        const second = await session.printPdf({ url: `${address}cookie` }, join(folder, "2.pdf"));
        return [first.status, second.status];
      });
      expect(statuses).toEqual(sharedStorage ? [200, 409] : [200, 200]);
    }
  }, 120_000);

  it("prints a header, a footer and a sheet of the given size", async () => {
    const folder = scratch();
    const html = "<p>Body</p>";
    await withBrowserSession({ args: extra, timeout: 30_000 }, async (session) => {
      await session.printPdf({ html }, join(folder, "a.pdf"), { paper: { width: 4, height: 6 }, footer: '<span class="pageNumber" style="font-size: 10px"></span>' });
    });
    expect(readFileSync(join(folder, "a.pdf"), "latin1")).toMatch(/\/MediaBox\s*\[\s*0 0 288 432\s*\]/);
  }, 120_000);

  it("sends no request of the browser itself for a page with no request", async () => {
    const hosts: string[] = [];
    const { port, server } = await serve((request, response) => (hosts.push(request.url ?? ""), void response.writeHead(403).end()));
    // A request over https comes as the method CONNECT
    server.on("connect", (request, socket) => (hosts.push(request.url ?? ""), void socket.end("HTTP/1.1 403 Forbidden\r\n\r\n")));
    // The services of the browser start some time after its start, so the page waits 5 s
    await renderPdf({ html: "<p>Blank</p>", waitFor: "performance.now() > 5000", folder: scratch(), args: [...extra, `--proxy-server=http://127.0.0.1:${port}`], timeout: 60_000 });
    expect(hosts).toEqual([]);
  }, 120_000);

  // The load of a shared computer changes the times, so this test runs in CI only
  it.skipIf(process.env["CI"] === undefined)("prints 4 pages in a session in less time than 4 renders, each with a browser of its own", async () => {
    const folder = scratch();
    const html = "<h1>Page</h1>";
    const timeOf = async (work: () => Promise<unknown>): Promise<number> => {
      const started = performance.now();
      await work();
      return performance.now() - started;
    };
    const names = ["1.pdf", "2.pdf", "3.pdf", "4.pdf"].map((name) => join(folder, name));
    const [renders, sessions]: [number[], number[]] = [[], []];
    // The least time of three turns has the least noise
    for (let turn = 0; turn < 3; turn += 1) {
      renders.push(
        await timeOf(async () => {
          for (const output of names) await renderPdf({ html, output, args: extra, timeout: 60_000 });
        }),
      );
      sessions.push(
        await timeOf(() =>
          withBrowserSession({ args: extra, timeout: 60_000 }, async (open) => {
            for (const output of names) await open.printPdf({ html }, output);
          }),
        ),
      );
    }
    expect(Math.min(...sessions)).toBeLessThan(Math.min(...renders));
  }, 120_000);
});

describe.skipIf(browser === undefined)("a real browser behind a network with faults", () => {
  /** This function puts one fault on the answers of the first connections. A browser can open more than one for a page. */
  const faulty = (action: FaultAction): Fault[] => Array.from({ length: 20 }, (_, connection) => ({ connection, direction: "down", at: { frame: 0 }, ...action }) as Fault);

  it.each([
    ["a delay", { kind: "delay", ms: 300, forMs: 60_000 }, undefined],
    ["a cut", { kind: "cut" }, "NOT_LOADED"],
    ["a reset", { kind: "reset" }, "NOT_LOADED"],
    ["a stall", { kind: "stall", ms: 60_000 }, "TIMEOUT"],
  ] as const)("gives the correct end after %s, and the session prints the next page", async (_name, action, code) => {
    const { address, port } = await serve(site);
    const proxy = await startFaultProxy({ target: { port }, plan: faultPlanOf(faulty(action)), protocol: "http" });
    onTestFinished(() => proxy.close());
    const folder = scratch();
    await withBrowserSession({ args: extra, timeout: 30_000 }, async (session) => {
      const print = session.printPdf({ url: `http://127.0.0.1:${proxy.port}/` }, join(folder, "a.pdf"), { timeout: 5_000 });
      if (code === undefined) expect(await print).toMatchObject({ status: 200 });
      else await expect(print).rejects.toMatchObject({ code });
      expect(proxy.records.length).toBeGreaterThan(0);
      expect(await session.printPdf({ url: address }, join(folder, "b.pdf"))).toMatchObject({ status: 200 });
    });
  }, 120_000);
});
