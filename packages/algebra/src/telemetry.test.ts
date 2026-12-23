/** The telemetry of the calls of the wrap: a frame length, and a family that the schema refuses. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { algebraModule } from "./module.js";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/algebra",
    registry: createRegistry(algebraModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["algebra", "udpFrameLength"], input: { payload: 1234567 }, secret: "1234567" },
      { path: ["algebra", "udpFrameLength"], input: { payload: 1000, family: 1234567 }, error: "VALIDATION_ERROR", secret: "1234567" },
    ],
  },
);
