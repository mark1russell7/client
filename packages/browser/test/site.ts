/** A web site on the loopback address for the tests with a real browser. */

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

/** The answer of one path: the HTML text of a page, or a function that writes the answer. */
export type SitePage = string | ((request: IncomingMessage, response: ServerResponse) => void);

/**
 * This function starts a web site with the pages, gives its address to `use`, and stops the site,
 * also when `use` throws. A path with no page gives the status 404. `seen` has the path of each request.
 */
export async function withSite<T>(pages: Readonly<Record<string, SitePage>>, use: (site: string, seen: readonly string[]) => Promise<T>): Promise<T> {
  const seen: string[] = [];
  const server = createServer((request, response) => {
    const path = request.url ?? "/";
    seen.push(path);
    const page = pages[path];
    if (typeof page === "function") return page(request, response);
    response.writeHead(page === undefined ? 404 : 200, { "content-type": "text/html" }).end(page === undefined ? "No page" : `<!doctype html><html>${page}</html>`);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    return await use(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
