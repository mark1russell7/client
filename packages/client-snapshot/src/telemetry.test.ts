/** The telemetry of the snapshot procedures with a fake `s3.list`: no bucket name and no snapshot name goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { createProcedure, defineModule } from "@procedures/client";
import * as z from "zod";
import { snapshotModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

/** An empty bucket */
const list = createProcedure()
  .path(["s3", "list"])
  .input(z.object({ bucket: z.string(), prefix: z.string().optional() }))
  .output(z.object({ contents: z.array(z.object({ key: z.string() })), isTruncated: z.boolean() }))
  .meta({ description: "List a made-up bucket" })
  .handler(async () => ({ contents: [], isTruncated: false }))
  .build();

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/snapshot",
    registry: createRegistry(defineModule("s3-of-the-test", [list]), snapshotModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["snapshot", "list"], input: { bucket: SECRET, prefix: SECRET }, secret: SECRET, output: (output) => expect(output).toMatchObject({ snapshots: [] }) },
      { path: ["snapshot", "list"], input: { bucket: 7 }, error: "VALIDATION_ERROR" },
      { path: ["snapshot", "diff"], input: { id: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
