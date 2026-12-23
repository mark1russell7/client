/** The telemetry of the dev bundle: the command of a tool is in the trace of its call, from the registry of the whole bundle. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { fakeShell } from "@procedures/shell/testing";
import { bundleDevModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

/** The shell of the host: no program starts */
const shell = fakeShell({ stdout: "[]" });

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/bundle-dev",
    registry: createRegistry(shell.module, bundleDevModule),
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: CLI_TOOL_SCOPE,
    cases: [
      { path: ["dag", "createNode"], input: { id: SECRET, dependencies: [] }, secret: SECRET },
      { path: ["pnpm", "why"], input: { packages: [SECRET] }, commands: ["pnpm why"], secret: SECRET },
      { path: ["dag", "createNode"], input: { id: "a", dependencies: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
