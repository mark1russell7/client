import { describe, expect, it } from "vitest";
import type { ProcedureSummary } from "../data";
import { joinTexts, splitTexts } from "./catalog-texts";

const summary = (key: string, flags: Partial<ProcedureSummary> = {}): ProcedureSummary => ({
  key,
  path: [key],
  package: "client-one",
  description: `This procedure is ${key}.`,
  tags: [],
  registered: true,
  cli: true,
  browser: false,
  mcp: false,
  fields: null,
  ...flags,
});
const all = [summary("a"), summary("b", { browser: true }), summary("c", { mcp: true }), summary("d", { description: "" })];

describe("the two parts of the descriptions", () => {
  it("keeps only the descriptions that the Composer and the page of the MCP tools show", () => {
    const { procedures, texts } = splitTexts(all);
    expect(procedures.map((entry) => entry.description)).toEqual([undefined, "This procedure is b.", "This procedure is c.", undefined]);
    expect(Object.hasOwn(procedures[0]!, "description")).toBe(false);
    expect(texts).toEqual({ a: "This procedure is a.", d: "" });
  });

  it("gives the same procedures after a split and a join", () => {
    const { procedures, texts } = splitTexts(all);
    expect(joinTexts(procedures, texts)).toEqual(all);
  });

  it("refuses a procedure with no entry in the texts", () => {
    expect(() => joinTexts(splitTexts(all).procedures, {})).toThrow("no description entry for the procedure a");
  });
});
