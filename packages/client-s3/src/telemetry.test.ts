/** The telemetry of the S3 procedures against a fake S3 client: no bucket name and no object key goes into it. */

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

vi.mock("./s3-client.js", () => ({
  getS3Client: () => ({ send: async () => ({ Contents: [{ Key: "zq-private/a.txt", Size: 1, LastModified: new Date(0), ETag: '"e"' }], IsTruncated: false }) }),
}));

const { s3Module } = await import("./module.js");

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/s3",
    registry: createRegistry(s3Module),
    capture: captureTelemetry(),
    cases: [
      { path: ["s3", "list"], input: { bucket: SECRET, prefix: SECRET }, secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain(SECRET) },
      { path: ["s3", "list"], input: { bucket: 7 }, error: "VALIDATION_ERROR" },
    ],
  },
);
