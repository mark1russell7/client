/** The telemetry of the assistant bundle: a call of a tool from the registry of the whole bundle. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { bundleAssistantModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/bundle-assistant",
    registry: createRegistry(bundleAssistantModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["mail", "parse"], input: { raw: `Subject: ${SECRET}\r\n\r\ntext` }, secret: SECRET },
      { path: ["geo", "distanceKm"], input: { from: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
