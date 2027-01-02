/** The procedures of the package, with a fake browser. A test server on the loopback address is the web. */

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRegistry, invokePath, outputValue, type ProcedurePath } from "@procedures/client";
import { FakeBrowser, fakeLauncher, PNG, type Sent } from "../test/fake-cdp.js";
import type { BrowserLauncher } from "./cdp.js";
import { createBrowserModule, type BrowserModuleOptions } from "./module.js";
import type { BrowserBookmarksListOutput, BrowserBookmarksReadOutput, BrowserFindOutput, BrowserScreenshotOutput } from "./types.js";

const folder = mkdtempSync(join(tmpdir(), "browser-module-"));
let server: Server;
let port: number;
/** The addresses that the test server answered. */
const asked: string[] = [];

beforeAll(async () => {
  server = createServer((incoming, response) => {
    asked.push(incoming.headers.host ?? "");
    response.end("page");
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((done) => server.close(() => done()));
  rmSync(folder, { recursive: true, force: true });
});

async function call<T>(options: BrowserModuleOptions, path: ProcedurePath, input: unknown): Promise<T> {
  return outputValue(await invokePath<T>(path, input, { registry: createRegistry(createBrowserModule(options)) }), path);
}

const HOST = { search: { executable: "/opt/browser" }, resolve: async () => [{ address: "127.0.0.1", family: 4 as const }] };

/** This function gives a launcher of a browser that loads the page and its resources through the proxy of the argv. */
function visiting(resources: readonly string[], browsers: FakeBrowser[] = []): BrowserLauncher {
  return (_program, args) => {
    const proxy = new URL(args.find((arg) => arg.startsWith("--proxy-server="))!.slice("--proxy-server=".length));
    const get = (url: string): Promise<void> =>
      new Promise((done, fail) => {
        request({ host: proxy.hostname, port: Number(proxy.port), path: url, agent: false }, (answer) => void answer.resume().on("end", done)).on("error", fail).end();
      });
    const fake = new FakeBrowser();
    browsers.push(fake);
    const send = fake.send.bind(fake);
    fake.send = (text) => {
      const message = JSON.parse(text) as Sent;
      if (message.method !== "Page.navigate") return send(text);
      const page = String(message.params["url"]);
      void (async () => {
        for (const url of [...(page.startsWith("http") ? [page] : []), ...resources]) await get(url);
        send(text);
      })();
    };
    return fake;
  };
}

describe("browser.screenshot", () => {
  it("takes a picture of an address through the host policy, and names each refused host one time", async () => {
    const output = join(folder, "site.png");
    const browsers: FakeBrowser[] = [];
    const launcher = visiting(["http://10.0.0.1/a?token=zq", "http://10.0.0.1/b", "http://127.0.0.1:1/c"], browsers);
    const result = await call<BrowserScreenshotOutput>({ ...HOST, allow: ["shop.example"], launcher }, ["browser", "screenshot"], { url: `http://shop.example:${port}/`, output, width: 390 });
    expect(result).toEqual({ path: output, bytes: PNG.length, format: "png", browser: "/opt/browser", refused: ["10.0.0.1", "127.0.0.1:1"] });
    expect(readFileSync(output)).toEqual(PNG);
    expect(asked).toEqual([`shop.example:${port}`]);
    expect(browsers[0]!.sent.find((each) => each.method === "Emulation.setDeviceMetricsOverride")!.params).toMatchObject({ width: 390, height: 800 });
  });

  it("refuses an address that the default policy does not allow, before the start of a browser", async () => {
    for (const url of ["http://127.0.0.1/", "http://localhost/", "http://169.254.169.254/latest/meta-data", "http://inside.example/"]) {
      const { launcher, browsers } = fakeLauncher();
      await expect(call({ ...HOST, launcher, loopbackWaitMs: 0 }, ["browser", "screenshot"], { url })).rejects.toMatchObject({ code: "FORBIDDEN", reason: "host-not-allowed" });
      expect(browsers).toHaveLength(0);
    }
  });

  it("refuses an input with no page, two pages, another scheme, or a side that is too large", async () => {
    for (const input of [{}, { html: "x", file: "a.html" }, { url: "file:///etc/hosts" }, { url: "javascript:1" }, { html: "x", width: 20_000 }, { html: "x", format: "gif" }]) {
      await expect(call({ ...HOST, launcher: fakeLauncher().launcher }, ["browser", "screenshot"], input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    }
  });

  it("gives the flags of the host to the browser, and stops with the signal of the call", async () => {
    const { launcher, argv } = fakeLauncher({ hang: new Set(["Page.captureScreenshot"]) });
    const stop = new AbortController();
    const running = invokePath(["browser", "screenshot"], { html: "x" }, { registry: createRegistry(createBrowserModule({ ...HOST, args: ["--no-sandbox"], launcher })), signal: stop.signal });
    setTimeout(() => stop.abort(), 50);
    await expect(running).rejects.toThrow("The render was cancelled");
    expect(argv[0]).toContain("--no-sandbox");
  });
});

describe("browser.find", () => {
  it("gives the browsers of the search, and no browser on a computer with none", async () => {
    const present = new Set(["/usr/bin/chromium", "/usr/bin/microsoft-edge"]);
    const search = { env: { PATH: "/usr/bin" }, platform: "linux" as const, exists: (path: string) => present.has(path), realPath: (path: string) => path };
    await expect(call<BrowserFindOutput>({ search }, ["browser", "find"], {})).resolves.toEqual({ browser: "/usr/bin/chromium", browsers: ["/usr/bin/chromium", "/usr/bin/microsoft-edge"] });
    await expect(call<BrowserFindOutput>({ search: { ...search, exists: () => false } }, ["browser", "find"], {})).resolves.toEqual({ browsers: [] });
  });
});

describe("browser.bookmarks", () => {
  const disk = new Map([
    [
      join("/chrome", "Default", "Bookmarks"),
      JSON.stringify({
        roots: {
          bookmark_bar: {
            id: "1",
            name: "Bar",
            type: "folder",
            children: [
              { id: "2", name: "Fig", type: "url", url: "https://fig.example/", date_added: "13370000000000000" },
              { id: "3", name: "Deep", type: "folder", children: [{ id: "4", name: "", type: "url", url: "https://plum.example/" }] },
              { id: "5", name: "Flags", type: "url", url: "chrome://flags" },
            ],
          },
        },
      }),
    ],
    [join("/edge", "Profile 1", "Bookmarks"), "no JSON"],
  ]);
  const files = {
    list: async (path: string) => (path === "/chrome" ? ["Default"] : path === "/edge" ? ["Profile 1"] : []),
    size: async (path: string) => disk.get(path)?.length,
    read: async (path: string) => disk.get(path) ?? Promise.reject(new Error("ENOENT")),
  };
  const options = { files, dataFolders: [{ browser: "chrome", folder: "/chrome" }, { browser: "edge", folder: "/edge" }] };

  it("lists the files with no path, and only the wanted browsers", async () => {
    const all = await call<BrowserBookmarksListOutput>(options, ["browser", "bookmarks", "list"], {});
    expect(all.files.map(({ id }) => id)).toEqual(["chrome:Default:Bookmarks", "edge:Profile 1:Bookmarks"]);
    expect(all.files[0]).toEqual({ id: "chrome:Default:Bookmarks", name: "Default", kind: "profile", browser: "chrome", profile: "Default", bytes: disk.get(join("/chrome", "Default", "Bookmarks"))!.length });
    const edge = await call<BrowserBookmarksListOutput>(options, ["browser", "bookmarks", "list"], { browsers: ["edge"] });
    expect(edge.files.map(({ browser }) => browser)).toEqual(["edge"]);
  });

  it("reads one file by its id, with the folders in folders", async () => {
    const read = await call<BrowserBookmarksReadOutput>(options, ["browser", "bookmarks", "read"], { id: "chrome:Default:Bookmarks" });
    expect(read).toMatchObject({ skipped: 1, problems: [], roots: [{ name: "Bar", total: 2, sites: [{ url: "https://fig.example/", title: "Fig" }], folders: [{ name: "Deep", path: ["Bar", "Deep"], sites: [{ url: "https://plum.example/" }] }] }] });
  });

  it("gives NOT_FOUND for an id that the search does not give, also for a path", async () => {
    for (const id of ["chrome:Default:AccountBookmarks", join("/chrome", "Default", "Bookmarks"), "chrome:../Default:Bookmarks"]) {
      await expect(call(options, ["browser", "bookmarks", "read"], { id })).rejects.toMatchObject({ name: "BookmarksNotFoundError", code: "NOT_FOUND" });
    }
    await expect(call(options, ["browser", "bookmarks", "read"], { id: "edge:Profile 1:Bookmarks" })).rejects.toThrow(/is not JSON/);
  });

  it("searches the profiles of this computer by default", async () => {
    const home = join(folder, "config");
    const before = process.env["XDG_CONFIG_HOME"];
    process.env["XDG_CONFIG_HOME"] = home;
    try {
      const result = await call<BrowserBookmarksListOutput>({}, ["browser", "bookmarks", "list"], { browsers: ["chromium"] });
      expect(Array.isArray(result.files)).toBe(true);
      expect(existsSync(home)).toBe(false);
    } finally {
      if (before === undefined) delete process.env["XDG_CONFIG_HOME"];
      else process.env["XDG_CONFIG_HOME"] = before;
    }
  });
});

describe("the file input", () => {
  it("takes a picture of an HTML file in a new folder, with no output path", async () => {
    const page = join(folder, "card.html");
    writeFileSync(page, "<p>Card</p>");
    const { launcher, browsers } = fakeLauncher();
    const result = await call<BrowserScreenshotOutput>({ ...HOST, launcher }, ["browser", "screenshot"], { file: page, budget: 10, timeout: 5000 });
    expect(browsers[0]!.pages).toEqual(["<p>Card</p>"]);
    expect(result).toMatchObject({ format: "png", refused: [] });
    rmSync(join(result.path, ".."), { recursive: true, force: true });
  });
});
