/** The telemetry of the bridge procedures: the information and the health of the bridge. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { splayModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/splay",
    registry: createRegistry(splayModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["splay", "bridge", "info"], input: undefined, output: (output) => expect(output).toMatchObject({ name: "@procedures/splay" }) },
      { path: ["splay", "bridge", "health"], input: undefined, output: (output) => expect(output).toMatchObject({ status: "healthy" }) },
      { path: ["splay", "bridge", "none"], input: { text: SECRET }, error: "NOT_FOUND", secret: SECRET },
    ],
  },
);
