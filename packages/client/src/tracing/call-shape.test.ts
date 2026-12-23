/** The policy of the trace shape of a call edge: the table of the default policy, and the laws of each policy. */

import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { seedOf } from "@mark1russell7/rigor-generators";
import { callShape, DEFAULT_CALL_SHAPE_POLICY, type CallEdge, type CallShapeRule } from "./call-shape.js";

const place = fc.constantFrom("process" as const, "computer" as const, "remote" as const);
const edges: fc.Arbitrary<CallEdge> = fc.record(
  { place, callerWaits: fc.boolean(), durableWait: fc.boolean(), fanOut: fc.integer({ min: 1, max: 100 }), crossesWorkspace: fc.boolean() },
  { requiredKeys: [] },
);
const conditions = fc.record(
  { place: fc.uniqueArray(place), callerWaits: fc.boolean(), durableWait: fc.boolean(), minFanOut: fc.integer({ min: 1, max: 100 }), crossesWorkspace: fc.boolean() },
  { requiredKeys: [] },
);
const policies: fc.Arbitrary<CallShapeRule[]> = fc
  .array(fc.record({ when: conditions, shape: fc.constantFrom("parent" as const, "link" as const, "junction" as const) }), { maxLength: 6 })
  .map((rules) => rules.map((rule, index) => ({ id: `rule-${index}`, ...rule })));

describe("callShape", () => {
  it.each<[string, CallEdge, string, string]>([
    ["a usual call", {}, "parent", "default"],
    ["a remote call that the caller waits for", { place: "remote" }, "parent", "default"],
    ["a detached job", { callerWaits: false }, "link", "detached"],
    ["a durable wait", { durableWait: true }, "junction", "durable"],
    ["a workspace crossing", { crossesWorkspace: true }, "junction", "workspace"],
    ["a detached job in a different workspace", { callerWaits: false, crossesWorkspace: true }, "junction", "workspace"],
    ["a fan-out below the limit", { fanOut: 31 }, "parent", "default"],
    ["a fan-out at the limit", { fanOut: 32 }, "junction", "fan-out"],
    ["a large fan-out of detached jobs", { fanOut: 500, callerWaits: false }, "link", "detached"],
  ])("gives %s its shape", (_name, edge, shape, rule) => {
    expect(callShape(edge)).toEqual({ shape, rule });
  });

  it("reads each condition of a rule", () => {
    const remoteOnly: CallShapeRule[] = [{ id: "far", when: { place: ["remote"], minFanOut: 2 }, shape: "junction" }];
    expect(callShape({ place: "remote", fanOut: 2 }, remoteOnly).rule).toBe("far");
    expect(callShape({ place: "remote" }, remoteOnly).rule).toBe("default");
    expect(callShape({ place: "computer", fanOut: 2 }, remoteOnly).rule).toBe("default");
  });

  it("gives the same choice for an absent fact and for its default value", () => {
    const usual = { place: "process", callerWaits: true, durableWait: false, fanOut: 1, crossesWorkspace: false } as const;
    fc.assert(
      fc.property(edges, policies, (edge, policy) => {
        expect(callShape({ ...usual, ...edge }, policy)).toEqual(callShape(edge, policy));
      }),
      { seed: seedOf("call-shape defaults") },
    );
  });

  it("gives the first rule that applies: a rule before it does not apply alone, and a rule after it changes nothing", () => {
    fc.assert(
      fc.property(edges, policies, (edge, policy) => {
        const first = policy.find((rule) => callShape(edge, [rule]).rule === rule.id);
        const choice = callShape(edge, policy);
        expect(choice).toEqual(first === undefined ? { shape: "parent", rule: "default" } : { shape: first.shape, rule: first.id });
      }),
      { seed: seedOf("call-shape first rule") },
    );
  });

  it("reads a policy that went through JSON", () => {
    const copy = JSON.parse(JSON.stringify(DEFAULT_CALL_SHAPE_POLICY)) as CallShapeRule[];
    fc.assert(
      fc.property(edges, (edge) => {
        expect(callShape(edge, copy)).toEqual(callShape(edge));
      }),
      { seed: seedOf("call-shape json") },
    );
  });
});
