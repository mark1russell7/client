/** The data of the module: the limits that the descriptions of the inputs give, and the size limits that a host can give. */

import { describe, expect, it } from "vitest";
import * as z from "zod";
import type { ProcedureModule } from "@procedures/client";
import { DEFAULT_ITEM_BYTES, DEFAULT_MAX_BYTES, DEFAULT_MAX_REDIRECTS, DEFAULT_TIMEOUT_MS, MIB } from "./exchange.js";
import { createHttpModule, httpModule } from "./module.js";

/** The description of one field of the input of a procedure, as a caller reads it in the JSON Schema. */
function fieldText(module: ProcedureModule, name: string, field: string): string {
  const procedure = module.procedures.find(({ path }) => path.join(".") === `http.${name}`);
  const schema = z.toJSONSchema(procedure!.input as unknown as z.ZodType) as { properties: Record<string, { description?: string }> };
  return schema.properties[field]?.description ?? "";
}

describe("the descriptions of the inputs", () => {
  it.each([
    ["request", "timeoutMs", `default: ${DEFAULT_TIMEOUT_MS}`],
    ["json", "timeoutMs", `default: ${DEFAULT_TIMEOUT_MS}`],
    ["request", "maxRedirects", `default: ${DEFAULT_MAX_REDIRECTS}`],
    ["request", "maxResponseBytes", `${DEFAULT_MAX_BYTES / MIB} MiB`],
    ["json", "maxResponseBytes", `${DEFAULT_MAX_BYTES / MIB} MiB`],
    ["ndjson", "maxLineBytes", `default: ${DEFAULT_ITEM_BYTES / MIB} MiB`],
    ["sse", "maxEventBytes", `default: ${DEFAULT_ITEM_BYTES / MIB} MiB`],
  ])("gives the default of http.%s %s", (name, field, text) => {
    expect(fieldText(httpModule, name, field)).toContain(text);
  });

  it.each([
    [2 * MIB, "2 MiB"],
    [1_000, "1000 bytes"],
  ])("gives the limit of the host for a response: %i bytes", (maxResponseBytes, text) => {
    const module = createHttpModule({ maxResponseBytes });
    for (const name of ["request", "json"]) expect(fieldText(module, name, "maxResponseBytes")).toContain(`(${text})`);
  });
});

describe("the size limits of a host", () => {
  for (const option of ["maxRequestBytes", "maxResponseBytes"] as const) {
    it.each([Number.NaN, 0, -1, 1.5, Number.POSITIVE_INFINITY])(`refuses ${option} = %d`, (value) => {
      expect(() => createHttpModule({ [option]: value })).toThrow(new RangeError(`${option} is ${value}, not a positive integer of bytes`));
    });
  }
});
