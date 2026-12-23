/** The telemetry of the OCR procedures: the command span is in the trace of the call. No path of a file and no text of a page goes into it. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { CLI_TOOL_SCOPE } from "@procedures/shell/cli";
import { fakeShell } from "@procedures/shell/testing";
import { createOcrModule } from "./index.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

/** The shell of the host: no program starts */
const shell = fakeShell({ stdout: `level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext\n1\t1\t0\t0\t0\t0\t0\t0\t640\t200\t-1\t\n5\t1\t1\t1\t1\t1\t40\t30\t130\t40\t96.5\t${SECRET}\n` });

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/ocr",
    registry: createRegistry(shell.module, createOcrModule({ executables: { tesseract: "/opt/tesseract" } })),
    capture: captureTelemetry(),
    registerContext: () => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable()),
    commandScope: CLI_TOOL_SCOPE,
    cases: [
      { path: ["ocr", "image"], input: { file: `${SECRET}.png` }, commands: ["tesseract"], secret: SECRET, output: (output) => expect(output).toMatchObject({ text: SECRET }) },
      { path: ["ocr", "image"], input: { file: [SECRET] }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
