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

const server = createServer((_request, response) => response.end(SECRET));
beforeAll(() => new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve)));
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
const urlOf = (): string => `http://127.0.0.1:${(server.address() as AddressInfo).port}/text?q=${SECRET}`;

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/http",
    registry: createRegistry(createHttpModule({ allow: ["127.0.0.1"] })),
    capture: captureTelemetry(),
    cases: [
      { path: ["http", "request"], input: () => ({ url: urlOf() }), secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["http", "request"], input: { url: `http://10.0.0.1/?q=${SECRET}` }, error: "FORBIDDEN" },
      { path: ["http", "request"], input: { url: 7 }, error: "VALIDATION_ERROR" },
    ],
  },
);
