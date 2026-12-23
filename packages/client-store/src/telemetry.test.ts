/** The telemetry of the program store: a load from an empty store, and a refused input. No name of a program goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { attachProgramStore, MemoryProgramStore } from "./program-store/index.js";
import { storeModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const registry = createRegistry(storeModule);
attachProgramStore(registry, new MemoryProgramStore());

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/store",
    registry: registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["procedure", "load"], input: { all: true } },
      { path: ["procedure", "store"], input: { path: { text: SECRET } }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
