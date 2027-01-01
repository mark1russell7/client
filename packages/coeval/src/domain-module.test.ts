/**
 * The tests of `coeval.domainModule` and `coeval.domainContentId`. The two procedures give the values of the functions
 * of the home, and the module that a call writes operates. Each call has its span and its point of the call duration.
 */

import { domainContentId, domainModule, type DomainDefinition } from "@mark1russell7/coeval";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { coevalModule } from "./module.js";

const registry = createRegistry(coevalModule);
const MODULE = ["coeval", "domainModule"];
const CONTENT_ID = ["coeval", "domainContentId"];
const call = async (path: readonly string[], definition: unknown): Promise<unknown> => outputValue(await invokePath([...path], { definition }, { registry }), [...path]);

/** A text in the sources and the samples of a definition. No telemetry can hold it. */
const SECRET = "s3cr3t-fixture";
const DEFINITION: DomainDefinition = {
  name: "label",
  summary: "A short text.",
  is: `(value) => typeof value === "string" && value !== "${SECRET}"`,
  under: ["text"],
  samples: ["a", "b"],
};

describe("the procedures of a domain module", () => {
  it("give the values of the functions of the home, for generated definitions", async () => {
    const definitions = fc.record(
      {
        name: fc.stringMatching(/^[a-z]{1,8}$/),
        is: fc.constantFrom("(value) => value === 1", "(value) => typeof value === 'string'"),
        summary: fc.string(),
        codec: fc.constant({ encode: "(value) => value", decode: "(data) => data" }),
        under: fc.array(fc.stringMatching(/^[a-z]{1,8}$/), { maxLength: 3 }),
        covers: fc.array(fc.array(fc.stringMatching(/^[a-z]{1,8}$/), { minLength: 1, maxLength: 3 }), { maxLength: 2 }),
        samples: fc.array(fc.oneof(fc.integer(), fc.string(), fc.boolean()), { maxLength: 4 }),
      },
      { requiredKeys: ["name", "is"] },
    );
    await fc.assert(
      fc.asyncProperty(definitions, async (definition) => {
        expect(await call(CONTENT_ID, definition)).toBe(domainContentId(definition as DomainDefinition));
        expect(await call(MODULE, definition)).toBe(domainModule(definition as DomainDefinition));
      }),
      { seed: seedOf("coeval: domain modules"), numRuns: 50 },
    );
  });

  it("write a module that operates, with the content id of the definition", async () => {
    const text = (await call(MODULE, DEFINITION)) as string;
    const written = (await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(text)}`)) as { name: string; domain: { id: string; is: (value: unknown) => boolean } };
    expect(written.name).toBe("label");
    expect(written.domain.id).toBe(await call(CONTENT_ID, DEFINITION));
    expect([written.domain.is("a"), written.domain.is(1), written.domain.is(SECRET)]).toEqual([true, false, false]);
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "the domain modules of @procedures/coeval",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: MODULE, input: { definition: DEFINITION }, secret: SECRET, output: (output) => expect(output).toBe(domainModule(DEFINITION)) },
      { path: CONTENT_ID, input: { definition: DEFINITION }, secret: SECRET, output: (output) => expect(output).toBe(domainContentId(DEFINITION)) },
      { path: MODULE, input: { definition: { ...DEFINITION, is: [SECRET] } }, error: "VALIDATION_ERROR", secret: SECRET },
      { path: CONTENT_ID, input: { definition: { ...DEFINITION, is: [SECRET] } }, error: "VALIDATION_ERROR", secret: SECRET },
    ],
  },
);
