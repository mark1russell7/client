/**
 * The saved copy of a live query in a real browser, with the IndexedDB of the browser. The page opens while the server
 * takes no read, and shows its last rows. When the server takes reads again, the page gets only the changes after its
 * position. The test runs only when the search finds a browser. The ubuntu runner of CI has google-chrome.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CdpConnection, findBrowser, pipeLauncher, sessionArgs } from "@procedures/browser";
import { build } from "esbuild";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { liveAnswer, memoryLiveSource } from "./source.js";
import type { LiveMessage, LiveReadInput } from "./format.js";

const browser = findBrowser();
// A browser that runs as root (a container) needs --no-sandbox. A Linux runner of CI can also refuse the user namespaces.
const linuxCi = process.platform === "linux" && process.env["CI"] !== undefined;
const extra = linuxCi || (process.platform !== "win32" && process.getuid?.() === 0) ? ["--no-sandbox"] : [];

const PAGE = `<!doctype html><meta charset="utf-8"><title>A live query</title><p id="rows"></p><script type="module" src="/page.js"></script>`;

/** This function cuts the connection of a request. `request.destroy()` keeps the socket open after the end of the body. */
const cut = (request: IncomingMessage): void => void request.socket.destroy();

/** This function gives the script of the page as one bundle for a browser. It takes a path, because a mutation lane reads a file address as an import. */
const bundle = async (): Promise<string> =>
  (await build({ entryPoints: [join(import.meta.dirname, "../../../test/live-copy-page.ts")], bundle: true, write: false, format: "esm", platform: "browser", target: "es2024" })).outputFiles[0]!.text;

it("the page has a bundle for a browser", async () => {
  expect(await bundle()).toContain("test-position");
}, 60_000);

describe.skipIf(browser === undefined)("the saved copy of a live query in a real browser", () => {
  const source = memoryLiveSource();
  const set = (id: string, n: number): number => source.write({ type: "set", id, values: { n } });
  /** Each read that the server answered. */
  const reads: { input: LiveReadInput; messages: LiveMessage[] }[] = [];
  let refused = 0;
  let online = true;
  let dir: string;
  let server: Server;
  let origin: string;
  let connection: CdpConnection;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "live-copy-"));
    const script = await bundle();
    server = createServer((request, response) => {
      void (async () => {
        if (request.method === "GET") return response.setHeader("content-type", request.url === "/page.js" ? "text/javascript" : "text/html").end(request.url === "/page.js" ? script : PAGE);
        const input = JSON.parse(Buffer.concat((await request.toArray()) as Buffer[]).toString()) as LiveReadInput;
        if (!online) {
          refused++;
          return cut(request);
        }
        const messages = await liveAnswer(source, input.since, input.waitMs);
        // The read of a page that is gone, or a read from before the cut, gets no answer
        if (request.socket.destroyed) return;
        reads.push({ input, messages });
        return response.setHeader("content-type", "application/json").end(JSON.stringify({ messages }));
      })().catch((error: unknown) => response.writeHead(500).end(String(error)));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    connection = new CdpConnection(pipeLauncher(browser!, sessionArgs(join(dir, "profile"), extra)));
  }, 60_000);

  afterAll(async () => {
    await connection?.send("Browser.close").catch(() => undefined);
    await connection?.transport.close(10_000);
    server?.closeAllConnections();
    await new Promise((resolve) => server?.close(resolve) ?? resolve(undefined));
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }, 60_000);

  it("opens offline with its last rows, and then gets only the changes after its position", async () => {
    for (const id of ["a", "b", "c"]) set(id, 1);
    const { targetId } = (await connection.send("Target.createTarget", { url: origin })) as { targetId: string };
    const { sessionId } = (await connection.send("Target.attachToTarget", { targetId, flatten: true })) as { sessionId: string };
    const value = async (expression: string): Promise<unknown> => ((await connection.send("Runtime.evaluate", { expression, returnByValue: true }, sessionId)) as { result: { value?: unknown } }).result.value;
    const shows = (text: string) => expect.poll(() => value("document.querySelector('#rows')?.textContent"), { timeout: 20_000 }).toBe(text);
    await shows("a=1 b=1 c=1");
    set("a", 2);
    await shows("a=2 b=1 c=1");
    // The page saves its position after the rows. The next poll of the page shows that the position is there.
    await expect.poll(() => reads.at(-1)!.input.since, { timeout: 20_000 }).toBe(4);
    await new Promise((resolve) => setTimeout(resolve, 300));

    online = false;
    // The cut ends the long poll of the old page too
    server.closeAllConnections();
    await value("globalThis.old = true");
    await connection.send("Page.reload", {}, sessionId);
    await expect.poll(() => value("globalThis.old === undefined && document.readyState"), { timeout: 20_000 }).toBe("complete");
    await shows("a=2 b=1 c=1");
    await expect.poll(() => refused, { timeout: 20_000 }).toBeGreaterThan(0);

    set("b", 5);
    source.write({ type: "delete", id: "c" });
    const before = reads.length;
    online = true;
    await shows("a=2 b=5");
    const later = reads.slice(before);
    expect(later.filter(({ input }) => input.since === 4)).toHaveLength(1);
    expect(later[0]!.input.since).toBe(4);
    expect(later.flatMap(({ messages }) => messages).flatMap((message) => (message.type === "changes" ? [...message.rows, ...message.out].map(({ id }) => id) : message.type === "caught-up" ? [] : [message.type]))).toEqual(["b", "c"]);
  }, 120_000);
});
