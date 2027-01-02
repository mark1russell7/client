/**
 * The page of an HTML text for a render with a host policy. A page from a `file:` address can show other local files in
 * a frame, and the policy proxy does not see them. A page from an `http:` address cannot, so a small server on the
 * loopback address gives the text to the browser.
 */

import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

/** The served page. */
export interface ServedPage {
  /** The address of the page. Its path is random, so another program of the computer cannot guess it. */
  readonly url: string;
  /** The host and the port of the server, for the bypass list of the proxy. */
  readonly host: string;
  /** This function stops the server. */
  close(): Promise<void>;
}

/** This function serves one HTML text on a free port of the loopback address. Each other path gives the status 404. */
export async function serveHtml(html: string): Promise<ServedPage> {
  const path = `/${randomBytes(16).toString("hex")}`;
  const server = createServer((request, response) => {
    if (request.url !== path) return void response.writeHead(404).end();
    // The requests of the page do not tell this address
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "referrer-policy": "no-referrer", "cache-control": "no-store" }).end(html);
  });
  await new Promise<void>((done, fail) => {
    server.once("error", fail);
    server.listen(0, "127.0.0.1", done);
  });
  const host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    url: `http://${host}${path}`,
    host,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((done) => server.close(() => done()));
    },
  };
}
