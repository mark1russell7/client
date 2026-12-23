/**
 * The order of the resource names: the laws of the cover, the meet and the join, and what a
 * capability with an origin permits.
 */

import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { capabilityRefusal, checkEffects, isOpenWorld, narrowCapability, permitsEffects, toolHints } from "./capability.js";
import { defineProcedure } from "./define.js";
import { narrowWithin } from "./narrowing.js";
import { coversResource, joinResource, meetResource, networkResource, overlapsResource, permitsResource } from "./resources.js";
import type { AnyProcedure, Capability, Effects } from "./types.js";

const A = "network:api.example.com";
const B = "network:mail.example.com";
const NAMES = ["fs", "network", A, B, "network:", "networks", "collection", "collection:items", ""] as const;
const name = fc.constantFrom(...NAMES);
const names = fc.uniqueArray(name, { maxLength: 5 });

const calls = (metadata: Record<string, unknown>, path = ["api", "call"]): AnyProcedure => defineProcedure({ path, metadata, handler: async () => 1 } as never);
const reads = (...list: string[]): Capability<unknown> => ({ effects: { reads: list, writes: [] } });

describe("the order of the resource names", () => {
  it("covers a part with its wide name only", () => {
    expect(coversResource("network", A)).toBe(true);
    expect(coversResource(A, "network")).toBe(false);
    expect(coversResource(A, B)).toBe(false);
    expect(coversResource("network", "networks")).toBe(false);
    expect(coversResource("network", "network:")).toBe(false);
    // A name of an application stays one name
    expect(coversResource("collection", "collection:items")).toBe(false);
  });

  it("is a partial order", () => {
    fc.assert(
      fc.property(name, name, name, (a, b, c) => {
        expect(coversResource(a, a)).toBe(true);
        if (coversResource(a, b) && coversResource(b, a)) expect(a).toBe(b);
        if (coversResource(a, b) && coversResource(b, c)) expect(coversResource(a, c)).toBe(true);
      }),
    );
  });

  it("gives the greatest name below two names, and the least name above them", () => {
    fc.assert(
      fc.property(name, name, name, (a, b, c) => {
        const meet = meetResource(a, b);
        expect(coversResource(a, c) && coversResource(b, c)).toBe(meet !== undefined && coversResource(meet, c));
        const join = joinResource(a, b);
        expect(coversResource(c, a) && coversResource(c, b)).toBe(join !== undefined && coversResource(c, join));
        expect(meetResource(b, a)).toBe(meet);
        expect(joinResource(b, a)).toBe(join);
        expect(overlapsResource(a, b)).toBe(meet !== undefined);
      }),
    );
  });
});

describe("the name of an origin", () => {
  it.each([
    ["https://API.Example.com/v1?key=1", A],
    ["https://api.example.com:443/", A],
    ["https://api.example.com:8443", `${A}:8443`],
    ["http://api.example.com/", `${A}:80`],
    ["http://api.example.com:8080/", `${A}:8080`],
    ["wss://api.example.com/socket", A],
    ["ws://api.example.com", `${A}:80`],
    ["https://user:pass@api.example.com/", A],
    ["https://[::1]:3000/", "network:[::1]:3000"],
  ])("gives %s the name %s", (url, expected) => {
    expect(networkResource(url)).toBe(expected);
    expect(networkResource(new URL(url))).toBe(expected);
  });

  it("refuses a text with no origin, and does not show it", () => {
    expect(() => networkResource("s3cr3t")).toThrow(/^networkResource: the text is not a URL$/);
    expect(() => networkResource("mongodb://user:s3cr3t@db.example.com")).toThrow(/protocol mongodb: has no origin/);
    expect(() => networkResource("mongodb://user:s3cr3t@db.example.com")).not.toThrow(/s3cr3t/);
  });
});

describe("a capability with an origin", () => {
  const api = calls({ effects: { reads: [A], writes: [] } });
  const each = calls({ effects: { reads: ["network"], writes: [] } });

  it("permits a procedure of that origin and refuses each other origin", () => {
    expect(capabilityRefusal(api, reads(A))).toBeUndefined();
    expect(capabilityRefusal(api, reads("network"))).toBeUndefined();
    expect(capabilityRefusal(api, reads(B))).toMatchObject({ reason: "effects-exceeded", message: `api.call reads ${A}, and this call reads only ${B}` });
    // A procedure that can reach each origin is wider than the permit
    expect(capabilityRefusal(each, reads(A))).toMatchObject({ reason: "effects-exceeded" });
    expect(permitsEffects(reads("network"), { reads: [A] })).toBe(true);
    expect(permitsEffects(reads(A), { reads: ["network"] })).toBe(false);
  });

  it("permits after a narrowing what the two permits both permit", () => {
    fc.assert(
      fc.property(names, names, names, (held, asked, declared) => {
        const narrowed = narrowCapability(reads(...held), { effects: { reads: asked } });
        const both = declared.every((one) => permitsResource(held, one) && permitsResource(asked, one));
        expect(permitsEffects(narrowed, { reads: declared })).toBe(both);
        expect(capabilityRefusal(calls({ effects: { reads: declared, writes: [] } }), narrowed) === undefined).toBe(both);
      }),
    );
  });

  it("keeps the origin when a wide request meets it, with one name for each resource", () => {
    expect(narrowCapability(reads("fs", A), { effects: { reads: ["network", A] } }).effects?.reads).toEqual([A]);
    expect(narrowCapability(reads("network"), { effects: { reads: [B, A] } }).effects?.reads).toEqual([B, A]);
    expect(narrowCapability(reads(A), { effects: { reads: [B] } }).effects?.reads).toEqual([]);
  });

  it("gives no note to a wire request for an origin of the held network", () => {
    expect(narrowWithin(reads("network"), { effects: { reads: [A] } })).toMatchObject({ capability: { effects: { reads: [A] } }, notes: [] });
    const wider = narrowWithin(reads(A), { effects: { reads: ["network"] } });
    expect(wider.capability.effects?.reads).toEqual([A]);
    expect(wider.notes).toMatchObject([{ kind: "widens", field: "effects" }]);
  });

  it("examines a nested call against the origin that the caller declares", () => {
    const caller = (effects: Effects): AnyProcedure => calls({ effects, calls: ["api.call"] }, ["app", "sync"]);
    expect(checkEffects([caller({ reads: ["network"], writes: [] }), api])).toEqual([]);
    expect(checkEffects([caller({ reads: [B], writes: [] }), api])).toMatchObject([{ callee: "api.call" }]);
    expect(checkEffects([caller({ reads: [A], writes: [] }), each])).toMatchObject([{ callee: "api.call" }]);
  });

  it("shows a tool of one origin as open world", () => {
    expect(isOpenWorld({ reads: [A], writes: [] })).toBe(true);
    expect(isOpenWorld({ reads: [], writes: [A] })).toBe(true);
    expect(isOpenWorld({ reads: ["fs", "networks"], writes: [] })).toBe(false);
    expect(toolHints(api)).toEqual({ readOnlyHint: true, openWorldHint: true });
  });
});
