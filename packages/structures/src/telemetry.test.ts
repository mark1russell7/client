/**
 * The telemetry of the calls of the package. Each procedure has one call here, and the suite holds the span and the
 * duration of that call. A list with no case for a procedure fails.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, pathToKey } from "@procedures/client";
import { describeCallTelemetry, type CallTelemetryCase } from "@procedures/client/testing";
import { structuresModule } from "./module.js";

/** A name of the caller that no telemetry can hold. */
const SECRET = "zq-private";
const names = ["small", SECRET, "large"];
const at = (name: string): readonly [string, string, string] => ["structures", "choice", name];

const cases: readonly CallTelemetryCase[] = [
  { path: at("describe"), input: { names }, secret: SECRET },
  { path: at("contains"), input: { names, value: SECRET }, secret: SECRET },
  { path: at("leq"), input: { names, a: SECRET, b: "large" }, secret: SECRET },
  { path: at("meet"), input: { names, a: SECRET, b: "large" }, secret: SECRET },
  { path: at("join"), input: { names, a: "small", b: SECRET }, secret: SECRET },
  { path: at("next"), input: { names, value: SECRET }, secret: SECRET },
  { path: at("previous"), input: { names, value: SECRET }, secret: SECRET },
  { path: at("encode"), input: { names, value: SECRET }, secret: SECRET },
  { path: at("decode"), input: { names, value: SECRET }, secret: SECRET },
  { path: at("describe"), input: { names: [SECRET, SECRET] }, error: "VALIDATION_ERROR", secret: SECRET },
  { path: at("next"), input: { names: ["small"], value: SECRET }, error: "VALIDATION_ERROR", secret: SECRET },
];

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  { name: "@procedures/structures", registry: createRegistry(structuresModule), capture: captureTelemetry(), cases },
);

it("has a call that succeeds for each procedure", () => {
  const called = cases.filter((one) => one.error === undefined).map((one) => pathToKey(one.path));
  expect(called.sort()).toEqual(structuresModule.procedures.map((procedure) => pathToKey(procedure.path)).sort());
});
