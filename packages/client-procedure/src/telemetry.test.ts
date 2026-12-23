/** The telemetry of `procedure.new`: a preview gives one call, and no name and no path goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { fsModule } from "@procedures/fs/module";
import { procedureModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "client-procedure-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

mkdirSync(join(folder, "src"));
writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "demo" }));
writeFileSync(
  join(folder, "src", "module.ts"),
  'import { defineModule, type ProcedureModule } from "@procedures/client";\n\nexport const demoModule: ProcedureModule = defineModule("demo", []);\n',
);

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/procedure",
    registry: createRegistry(fsModule, procedureModule),
    capture: captureTelemetry(),
    cases: [
      { path: ["procedure", "new"], input: { name: "demo.zqprivate", path: folder, dryRun: true }, secret: "zqprivate" },
      { path: ["procedure", "new"], input: { name: `-${SECRET}` }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
