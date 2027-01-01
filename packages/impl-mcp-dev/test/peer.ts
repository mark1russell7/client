/** A running peer of a test: a procedures server on a free port of `127.0.0.1`, with its discovery file. */

import { writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { ProcedureServer, createRegistry, hostPolicy, procedureServerOptions, type ProcedureModule } from "@procedures/client";
import { procedureHandler } from "@procedures/client/node";

/** The options of `startTestPeer`. */
export interface TestPeerOptions {
  /** The folder of the discovery file. */
  readonly folder: string;
  /** The name of the peer. Its discovery file is `<name>.json`. */
  readonly name: string;
  readonly module: ProcedureModule;
  /** True: the peer has no token. The default is a token. */
  readonly open?: boolean | undefined;
}

/** A running peer. */
export interface TestPeer {
  /** The path of the discovery file, of the form of a daemon: `endpoint` and `token`. */
  readonly file: string;
  /** The base URL of the procedures. */
  readonly url: string;
  readonly close: () => Promise<void>;
}

/** This function starts a peer on a free port, with a token unless `open`, and writes its discovery file. */
export async function startTestPeer({ folder, name, module, open = false }: TestPeerOptions): Promise<TestPeer> {
  const token = open ? undefined : `token-${name}`;
  const server = new ProcedureServer(procedureServerOptions(hostPolicy(token !== undefined ? { token } : {}), createRegistry(module)));
  server.registerFromRegistry();
  const handler = procedureHandler(server, { basePath: "/api" });
  const http = createServer((req: IncomingMessage, res: ServerResponse) => {
    if (handler(req, res)) return;
    res.statusCode = 404;
    res.end();
  });
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  const url = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api`;
  const file = join(folder, `${name}.json`);
  writeFileSync(file, JSON.stringify({ pid: 1, endpoint: url, token, startedAt: "2026-11-18T00:00:00Z" }));
  const close = async (): Promise<void> => {
    await handler.close();
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  };
  return { file, url, close };
}
