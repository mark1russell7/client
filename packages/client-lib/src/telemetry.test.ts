/** The telemetry of `lib.scan`: the calls of the file procedures below it are in one trace, and no path of the workspace goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { libModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "client-lib-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const workspace = join(folder, SECRET);
mkdirSync(join(workspace, "packages", "a"), { recursive: true });
writeFileSync(join(workspace, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n");
writeFileSync(join(workspace, "package.json"), JSON.stringify({ name: "root", private: true }));
writeFileSync(join(workspace, "packages", "a", "package.json"), JSON.stringify({ name: "a", version: "1.0.0" }));

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/lib",
    registry: createRegistry(libModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["lib", "scan"], input: { rootPath: workspace }, secret: SECRET, output: (output) => expect(JSON.stringify(output)).toContain('"name":"a"') },
      { path: ["lib", "scan"], input: { rootPath: 7 }, error: "VALIDATION_ERROR" },
    ],
  },
);
