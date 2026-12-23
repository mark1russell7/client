/** The telemetry of `cli.run`: the command span is in the trace of the call, and the arguments stay out of it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { fakeShell } from "@procedures/shell/testing";
import { cliModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

/** The shell of the host: no program starts */
const shell = fakeShell({ stdout: "done" });

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/cli-run",
    registry: createRegistry(shell.module, cliModule),
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: CLI_TOOL_SCOPE,
    cases: [
      { path: ["cli", "run"], input: { path: ["git", "log"], positional: [SECRET] }, commands: ["mark"], secret: SECRET },
      { path: ["cli", "run"], input: { path: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
