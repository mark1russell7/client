/** The telemetry of the HTTP procedures: a call of a local server, a refused host and a refused input. No query and no body goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createHttpModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

/** The body of each answer: one JSON value, one line of NDJSON, or one event */
const BODIES: Record<string, string> = { "/text": SECRET, "/json": JSON.stringify({ text: SECRET }), "/sse": `data: ${SECRET}\n\n` };
const server = createServer((request, response) => {
  const body = BODIES[request.url?.split("?")[0] ?? ""];
  response.writeHead(body === undefined ? 500 : 200, { "content-type": "text/event-stream" }).end(body);
});
beforeAll(() => new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve)));
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
const urlOf = (path: string): string => `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}?q=${SECRET}`;

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/http",
    registry: createRegistry(createHttpModule({ allow: ["127.0.0.1"] })),
    capture: captureTelemetry(),
    cases: [
      { path: ["http", "request"], input: () => ({ url: urlOf("/text") }), secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["http", "json"], input: () => ({ url: urlOf("/json") }), secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["http", "ndjson"], input: () => ({ url: urlOf("/json") }), secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["http", "sse"], input: () => ({ url: urlOf("/sse") }), secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      // The answer of the server, its status line and the URL are not in the telemetry of a failed call
      { path: ["http", "json"], input: () => ({ url: urlOf("/missing") }), secret: SECRET, error: "HTTP_STATUS" },
      { path: ["http", "request"], input: { url: `http://10.0.0.1/?q=${SECRET}` }, secret: SECRET, error: "FORBIDDEN" },
      { path: ["http", "request"], input: { url: 7 }, error: "VALIDATION_ERROR" },
    ],
  },
);
