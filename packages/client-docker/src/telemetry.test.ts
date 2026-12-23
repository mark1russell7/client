/** The telemetry of the docker procedures: the command span is in the trace of the call, and no image, filter or argument goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { fakeShell } from "@procedures/shell/testing";
import { dockerModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

/** The shell of the host: no program starts */
const shell = fakeShell((input) => (input.args[0] === "pull" ? { exitCode: 1, stderr: `no such image ${SECRET}` } : { stdout: SECRET }));

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/docker",
    registry: createRegistry(shell.module, dockerModule),
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: CLI_TOOL_SCOPE,
    cases: [
      { path: ["docker", "ps"], input: { filter: `name=${SECRET}` }, commands: ["docker"], secret: SECRET },
      { path: ["docker", "pull"], input: { image: SECRET }, commands: ["docker"], secret: SECRET, output: (output) => expect(output).toMatchObject({ success: false }) },
      { path: ["docker", "compose", "up"], input: { services: [SECRET] }, commands: ["docker"], secret: SECRET },
      { path: ["docker", "ps"], input: { filter: 7 }, error: "VALIDATION_ERROR" },
    ],
  },
);
