/** The telemetry of the document procedures against the fake driver: no filter and no document goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { setDefaultConnection } from "./connection.js";
import { FakeServer, fakeConnection } from "../test/fake-mongo.js";
import { mongoModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const server = new FakeServer();
server.docs("test", "users").push({ _id: "a", name: SECRET });
setDefaultConnection(fakeConnection(server));

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/mongo",
    registry: createRegistry(mongoModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["mongo", "documents", "find"], input: { collection: "users", query: { name: SECRET } }, secret: SECRET },
      { path: ["mongo", "documents", "delete"], input: { collection: "users", filter: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
