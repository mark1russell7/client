/**
 * The telemetry of the program store: a store, a load and a sync that succeed, and a refused input. No name of a program
 * and no text of a program goes into it.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createRegistry, LocalTransport, metaProcedures } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { attachProgramStore, MemoryProgramStore } from "./program-store/index.js";
import { storeModule } from "./module.js";

/** A text of the caller that no telemetry can hold */
const SECRET = "zq-private";

const registry = createRegistry(storeModule);
for (const procedure of metaProcedures) registry.register(procedure, { override: true });
attachProgramStore(registry, new MemoryProgramStore());

// A program with the private text in its path, in its description and in its body
const PATH = [SECRET, "greet"];
await new Client({ transport: new LocalTransport({ registry }) }).useRegistry(registry).exec({
  $proc: ["procedure", "define"],
  input: { path: PATH, aggregation: { $proc: ["client", "add"], input: { a: SECRET, b: 1 } }, metadata: { description: SECRET } },
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/store",
    registry: registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["procedure", "load"], input: { all: true }, output: (output) => expect(output).toMatchObject({ loaded: 0 }) },
      {
        path: ["procedure", "store"],
        input: { path: PATH },
        output: (output) => expect(output).toMatchObject({ stored: true, path: PATH }),
        secret: SECRET,
      },
      { path: ["procedure", "load"], input: { path: PATH }, output: (output) => expect(output).toMatchObject({ loaded: 1, paths: [PATH] }), secret: SECRET },
      // The input schema drops the field `note`: the private text is in the program that goes to the store
      { path: ["procedure", "sync"], input: { direction: "push", note: SECRET }, output: (output) => expect(output).toMatchObject({ pushed: 1 }), secret: SECRET },
      { path: ["procedure", "store"], input: { path: { text: SECRET } }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
