/** The effects of an API operation: one origin, and what each method changes. */

import { capabilityRefusal, type AnyProcedure, type Effects } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { apiOperationEffects } from "./api-effects.js";
import type { ApiMethod } from "./api.js";

const operation = (method: ApiMethod, origin = "https://api.example.com") => ({ service: { origin }, request: { method, path: "/v1/items" } });
const only = (origin: string) => ({ effects: { reads: [origin], writes: [origin] } });
const procedure = (effects: Effects): AnyProcedure => ({ path: ["items", "call"], metadata: { effects } }) as never;

describe("apiOperationEffects", () => {
  it("names the origin of the document, and no path", () => {
    expect(apiOperationEffects(operation("GET"))).toEqual({ reads: ["network:api.example.com"], writes: [] });
    expect(apiOperationEffects(operation("GET", "https://api.example.com:8443"))).toEqual({ reads: ["network:api.example.com:8443"], writes: [] });
  });

  it.each(["POST", "PATCH"] as const)("changes the origin with %s", (method) => {
    expect(apiOperationEffects(operation(method))).toEqual({ reads: ["network:api.example.com"], writes: ["network:api.example.com"] });
  });

  it.each(["PUT", "DELETE"] as const)("says that a second %s changes nothing more", (method) => {
    expect(apiOperationEffects(operation(method)).idempotent).toBe(true);
  });

  it("lets a host permit one API and refuse the others", () => {
    const send = procedure(apiOperationEffects(operation("POST")));
    expect(capabilityRefusal(send, only("network:api.example.com"))).toBeUndefined();
    expect(capabilityRefusal(send, only("network"))).toBeUndefined();
    expect(capabilityRefusal(send, only("network:mail.example.com"))).toMatchObject({ reason: "effects-exceeded" });
  });
});
