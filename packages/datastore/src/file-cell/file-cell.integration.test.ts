/**
 * A file cell in a real browser: a person drops two files into a cell, loads the page again, and opens a file. A reader
 * without the right on the row gets no bytes. The test runs only when the search finds a browser. The ubuntu runner of
 * CI has google-chrome.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CdpConnection, findBrowser, pipeLauncher, sessionArgs } from "@procedures/browser";
import { build } from "esbuild";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cellOf, garden, PLANTS } from "../../test/file-cells.js";

const browser = findBrowser();
// A browser that runs as root (a container) needs --no-sandbox. A Linux runner of CI can also refuse the user namespaces.
const linuxCi = process.platform === "linux" && process.env["CI"] !== undefined;
const extra = linuxCi || (process.platform !== "win32" && process.getuid?.() === 0) ? ["--no-sandbox"] : [];

const PAGE = `<!doctype html><meta charset="utf-8"><title>A file cell</title>
<style>#cell { width: 300px; height: 120px; border: 1px solid } img { width: 40px; height: 40px }</style>
<div id="cell"></div><p id="status"></p><script type="module" src="/page.js"></script>`;
const NOTE = "water the fig on Monday";
/** A PNG picture of one pixel. */
const PICTURE = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe.skipIf(browser === undefined)("a file cell in a real browser", () => {
  const host = garden();
  /** The text of each answer to a person. */
  const answers: { person: string; text: string }[] = [];
  let dir: string;
  let server: Server;
  let origin: string;
  let connection: CdpConnection;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "file-cell-"));
    writeFileSync(join(dir, "note.txt"), NOTE);
    writeFileSync(join(dir, "leaf.png"), Buffer.from(PICTURE, "base64"));
    const page = fileURLToPath(new URL("../../test/file-cell-page.ts", import.meta.url));
    const script = (await build({ entryPoints: [page], bundle: true, write: false, format: "esm", platform: "browser", target: "es2024" })).outputFiles[0]!.text;
    server = createServer((request, response) => {
      void (async () => {
        const url = new URL(request.url!, "http://localhost");
        if (request.method === "GET") return response.setHeader("content-type", url.pathname === "/page.js" ? "text/javascript" : "text/html").end(url.pathname === "/page.js" ? script : PAGE);
        const person = url.searchParams.get("as")!;
        const input = JSON.parse(Buffer.concat(await request.toArray() as Buffer[]).toString()) as { row: string; value?: unknown };
        let answer: unknown;
        if (url.pathname === "/cell") answer = { cell: cellOf(input.row), value: person === "ada" ? ((await host.store.collection(PLANTS).get(input.row))?.values["s_photos"] ?? null) : null };
        else if (url.pathname === "/save") answer = { ok: true, saved: await host.save(input.row, input.value) };
        else answer = await host.as(person)(url.pathname.split("/").slice(2), input);
        const text = JSON.stringify(answer);
        answers.push({ person, text });
        return response.setHeader("content-type", "application/json").end(text);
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

  /** This function attaches to a tab, and gives the calls of the test. */
  async function attach(targetId: string) {
    const { sessionId } = (await connection.send("Target.attachToTarget", { targetId, flatten: true })) as { sessionId: string };
    const send = (method: string, params: Record<string, unknown> = {}) => connection.send(method, params, sessionId);
    const value = async (expression: string): Promise<unknown> => ((await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })) as { result: { value?: unknown } }).result.value;
    const centre = async (selector: string) => (await value(`(() => { const { x, y, width, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: x + width / 2, y: y + height / 2 }; })()`)) as { x: number; y: number };
    return { send, value, centre, status: (text: string) => expect.poll(() => value("document.querySelector('#status')?.textContent"), { timeout: 20_000 }).toBe(text) };
  }
  const open = async (person: string, row: string) => attach(((await connection.send("Target.createTarget", { url: `${origin}/?as=${person}&row=${row}` })) as { targetId: string }).targetId);

  it("keeps the dropped files after a reload, opens one, and gives no bytes to a reader without the right on the row", async () => {
    await host.save("shut", null);
    const ada = await open("ada", "shut");
    await ada.status("0 files");

    const data = { items: [], files: [join(dir, "leaf.png"), join(dir, "note.txt")], dragOperationsMask: 1 };
    const at = await ada.centre("#cell");
    for (const type of ["dragEnter", "dragOver", "drop"]) await ada.send("Input.dispatchDragEvent", { type, ...at, data });
    await ada.status("2 files");
    expect((await host.store.collection(PLANTS).get("shut"))?.values["s_photos"]).toHaveLength(2);

    await ada.value("globalThis.old = true");
    await ada.send("Page.reload");
    await expect.poll(() => ada.value("globalThis.old === undefined")).toBe(true);
    await ada.status("2 files");
    expect(await ada.value("[...document.querySelectorAll('#cell a')].map((link) => [link.title, link.querySelector('img')?.naturalWidth ?? null])")).toEqual([["leaf.png", 1], ["note.txt", null]]);

    const click = { ...(await ada.centre("a[title='note.txt']")), button: "left", clickCount: 1 };
    for (const type of ["mousePressed", "mouseReleased"]) await ada.send("Input.dispatchMouseEvent", { type, ...click });
    const tabOfFile = async () => ((await connection.send("Target.getTargets")) as { targetInfos: { targetId: string; url: string }[] }).targetInfos.find(({ url }) => url.startsWith("blob:"))?.targetId;
    await expect.poll(tabOfFile, { timeout: 20_000 }).toBeDefined();
    const tab = await attach((await tabOfFile())!);
    await expect.poll(() => tab.value("document.body?.innerText"), { timeout: 20_000 }).toBe(NOTE);

    const ben = await open("ben", "shut");
    await ben.status("NOT_FOUND");
    expect(await ben.value("document.querySelectorAll('#cell a').length")).toBe(0);
    // Ben also knows the names of the documents, and asks for the bytes with no page.
    const names = (await host.store.collection(PLANTS).get("shut"))?.values["s_photos"] as string[];
    for (const document of names) {
      const ask = `fetch("/api/datastore/file/read?as=ben", { method: "POST", body: ${JSON.stringify(JSON.stringify({ ...cellOf("shut"), document }))} }).then((answer) => answer.json())`;
      expect(await ben.value(ask)).toEqual({ ok: false, code: "NOT_FOUND" });
    }
    const sent = (person: string) => answers.filter((answer) => answer.person === person).map(({ text }) => text).join("\n");
    for (const bytes of [PICTURE, Buffer.from(NOTE).toString("base64")]) {
      expect(sent("ada")).toContain(bytes);
      expect(sent("ben")).not.toContain(bytes);
    }
  }, 120_000);
});
