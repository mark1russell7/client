/** The telemetry of the vite procedures: a stop of a server that does not exist, and a refused input. No name goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { viteModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/vite",
    registry: createRegistry(viteModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["vite", "stop"], input: { serverId: SECRET }, secret: SECRET },
      { path: ["vite", "build"], input: { outDir: 7 }, error: "VALIDATION_ERROR" },
    ],
  },
);
