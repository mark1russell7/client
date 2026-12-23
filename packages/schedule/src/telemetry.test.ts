/** The telemetry of the schedule procedures: a next time, an empty list and a cron expression that is not correct. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { MemoryScheduleStore } from "./store.js";
import { createScheduleModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/schedule",
    registry: createRegistry(createScheduleModule({ store: new MemoryScheduleStore(), now: () => Date.UTC(2026, 9, 16) })),
    capture: captureTelemetry(),
    cases: [
      { path: ["schedule", "next"], input: { cron: "17 3 * * *" }, secret: "17 3 * * *" },
      { path: ["schedule", "list"], input: {} },
      { path: ["schedule", "next"], input: { cron: [SECRET] }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
