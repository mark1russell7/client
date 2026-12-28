/** The telemetry of the npm procedures: the command span is in the trace of the call, and no package name goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { fakeShell } from "@procedures/shell/testing";
import { npmModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const folder = mkdtempSync(join(tmpdir(), "npm-telemetry-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const saved = process.env["npm_execpath"];
beforeAll(() => {
  // npm resolves to this script. The fake shell does not start it.
  process.env["npm_execpath"] = join(folder, "npm-cli.js");
  writeFileSync(process.env["npm_execpath"], "");
});
afterAll(() => {
  if (saved === undefined) delete process.env["npm_execpath"];
  else process.env["npm_execpath"] = saved;
});

/** The shell of the host: no program starts */
const shell = fakeShell({ stdout: '{"version":"1.0.0"}' });

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/npm",
    registry: createRegistry(shell.module, npmModule),
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: CLI_TOOL_SCOPE,
    cases: [
      { path: ["npm", "view"], input: { package: SECRET }, commands: ["npm"], secret: SECRET, output: (output) => expect(output).toMatchObject({ success: true }) },
      { path: ["npm", "view"], input: { package: [SECRET] }, error: "VALIDATION_ERROR", secret: SECRET },
      { path: ["npm", "lag"], input: { repo: SECRET, lock: {}, facts: {} }, commands: [], secret: SECRET, output: (output) => expect(output).toMatchObject({ deps: 0 }) },
    ],
  },
);
