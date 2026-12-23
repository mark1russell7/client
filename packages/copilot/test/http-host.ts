/** The sample host over HTTP on one port of this computer, as a page of a host calls it. The bearer token of a request is the name of its person. */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Client, createRegistry, defineModule, pathToMethod } from "@procedures/client";
import { HttpTransport } from "@procedures/client/client";
import { procedureHandler } from "@procedures/client/node";
import { ProcedureServer } from "@procedures/client/server";
import { workshopInterceptor } from "./sample-app.js";
import type { SampleEvent, SampleHost } from "./sample-host.js";

export interface HttpHost {
  readonly port: number;
  /** This function stops the copilot, and then the server, as a host does at its stop. */
  readonly stop: () => Promise<void>;
}

/** This function serves the procedures of a sample host. */
export async function serveHost({ shop, copilot, procedures }: SampleHost): Promise<HttpHost> {
  const server = new ProcedureServer({
    registry: createRegistry(defineModule("workshop", procedures)), interceptors: [workshopInterceptor(shop)],
    authenticate: ({ credentials }) => (credentials?.bearer === undefined ? undefined : { id: credentials.bearer, via: "sample" }),
  });
  server.registerFromRegistry();
  await server.start();
  const handler = procedureHandler(server);
  const http = createServer((request, response) => {
    if (!handler(request, response)) response.writeHead(404).end();
  });
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  return {
    port: (http.address() as AddressInfo).port,
    stop: async () => {
      await copilot.stop();
      await server.stop();
      http.closeAllConnections();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}

export interface HttpPerson {
  readonly call: <T>(name: string, input: unknown, signal?: AbortSignal) => Promise<T>;
  readonly say: (input: Record<string, unknown>, signal?: AbortSignal) => AsyncIterable<SampleEvent>;
}

/** This function gives the calls of one person on a port. */
export function personOn(port: number, name: string): HttpPerson {
  const client = new Client(new HttpTransport({ baseUrl: `http://127.0.0.1:${String(port)}/api`, defaultHeaders: { Authorization: `Bearer ${name}` } }));
  const optionsOf = (signal: AbortSignal | undefined): { signal?: AbortSignal } => (signal === undefined ? {} : { signal });
  return {
    call: <T>(path: string, input: unknown, signal?: AbortSignal) => client.call(pathToMethod(path.split(".")), input, optionsOf(signal)) as Promise<T>,
    say: (input, signal) => client.stream(pathToMethod(["copilot", "say"]), input, optionsOf(signal)) as AsyncIterable<SampleEvent>,
  };
}
