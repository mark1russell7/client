/// <reference types="node" />
/**
 * An upload that goes on in a real browser: IndexedDB keeps the file, the Web Locks API frees the lock of a page that
 * goes away, and `navigator.onLine` tells that the network is back. The server counts each chunk that the store took.
 */

import { blobStore, memoryBytes } from "@mark1russell7/backup";
import { expect, test, type Page } from "@playwright/test";
import { createRegistry, ProcedureServer } from "@procedures/client";
import { procedureHandler } from "@procedures/client/node";
import { createMediaModule } from "@procedures/media";
import { mediaStore } from "@procedures/media/store";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const ENTRY = fileURLToPath(new URL("./fixtures/upload-resume-page.ts", import.meta.url));
const CHUNK_BYTES = 64 * 1024;
const CHUNKS = 10;
const SIZE = CHUNKS * CHUNK_BYTES;
/** The offset of each chunk of the file, in the order of the upload. */
const OFFSETS = Array.from({ length: CHUNKS }, (_, at) => at * CHUNK_BYTES);

/** This function bundles the page entry for the browser and gives the code of the bundle. */
async function bundle(): Promise<string> {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root: dirname(ENTRY),
    build: { write: false, minify: false, rollupOptions: { input: ENTRY, output: { format: "iife", entryFileNames: "client.js", inlineDynamicImports: true } } },
  });
  for (const output of Array.isArray(result) ? result : [result]) {
    if (!("output" in output)) continue;
    for (const chunk of output.output) if (chunk.type === "chunk" && chunk.isEntry) return chunk.code;
  }
  throw new Error("Vite gave no bundle of the page entry");
}

/** A host of the media procedures. `gate` runs before the store gets a chunk. */
async function startHost(code: string) {
  const store = mediaStore(blobStore(memoryBytes()));
  /** The offset of each chunk that the store took. */
  const taken: number[] = [];
  const state: { gate: (count: number) => Promise<void> } = { gate: async () => undefined };
  let count = 0;
  const registry = createRegistry(
    createMediaModule({
      store: {
        ...store,
        async putChunk(id, offset, bytes, token) {
          await state.gate((count += 1));
          const answer = await store.putChunk(id, offset, bytes, token);
          taken.push(offset);
          return answer;
        },
      },
    }),
  );
  const procedures = new ProcedureServer({ registry });
  procedures.registerFromRegistry();
  const handler = procedureHandler(procedures, { basePath: "/api" });
  const server: Server = createServer((req, res) => {
    if (handler(req, res)) return;
    if (req.url === "/client.js") {
      res.setHeader("content-type", "text/javascript");
      res.end(code);
      return;
    }
    res.setHeader("content-type", "text/html");
    res.end('<!doctype html><html><body>uploads<script src="/client.js"></script></body></html>');
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  return {
    origin: `http://localhost:${(server.address() as AddressInfo).port}`,
    state,
    /** This function cuts each connection, as a lost network does. */
    cut: () => server.closeAllConnections(),
    store,
    taken,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

interface PageUploads {
  readonly uploads: { start(name: string, size: number): Promise<string>; open(): Promise<string[]> };
}

const start = (page: Page, name: string): Promise<string> => page.evaluate(([file, size]) => (globalThis as unknown as PageUploads).uploads.start(file, size), [name, SIZE] as const);
const open = (page: Page): Promise<string[]> => page.evaluate(() => (globalThis as unknown as PageUploads).uploads.open());

let code = "";
let host: Awaited<ReturnType<typeof startHost>>;

test.beforeAll(async () => {
  code = await bundle();
});
test.beforeEach(async () => {
  host = await startHost(code);
});
test.afterEach(() => host.close());

test("an upload that a reload cuts at half ends with no chunk sent two times", async ({ page }) => {
  await page.goto(host.origin);
  let cut: (error: Error) => void = () => undefined;
  // The store has five chunks, and the sixth chunk stays on its way until the page is gone
  const half = new Promise<void>((reached) => {
    host.state.gate = (count) => {
      if (count !== CHUNKS / 2 + 1) return Promise.resolve();
      reached();
      return new Promise((_, reject) => (cut = reject));
    };
  });
  const id = await start(page, "reload");
  await half;
  expect(host.taken).toEqual(OFFSETS.slice(0, CHUNKS / 2));
  expect(await open(page)).toEqual(["reload"]);

  await page.reload();
  cut(new Error("The page is gone"));
  await expect(page.locator("body")).toHaveAttribute("data-resumed", JSON.stringify([{ name: "reload", state: "done", sentBytes: SIZE / 2 }]));
  expect(host.taken).toEqual(OFFSETS);
  expect((await host.store.read(id, 0)).bytes).toHaveLength(SIZE);
  expect(await open(page)).toEqual([]);
});

test("an upload goes on when the network is back, with no reload", async ({ page, context }) => {
  await page.goto(host.origin);
  const half = new Promise<void>((reached) => {
    host.state.gate = async (count) => {
      if (count !== CHUNKS / 2 + 1) return;
      await context.setOffline(true);
      host.cut();
      reached();
      throw new Error("The network is gone");
    };
  });
  const id = await start(page, "offline");
  await half;
  expect(host.taken).toEqual(OFFSETS.slice(0, CHUNKS / 2));
  await expect(page.locator("body")).not.toHaveAttribute("data-uploaded");

  await context.setOffline(false);
  await expect(page.locator("body")).toHaveAttribute("data-uploaded", JSON.stringify({ sentBytes: SIZE, kept: true }), { timeout: 30_000 });
  expect(host.taken).toEqual(OFFSETS);
  expect((await host.store.read(id, 0)).bytes).toHaveLength(SIZE);
  expect(await open(page)).toEqual([]);
});
