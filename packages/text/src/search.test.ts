import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { textModule } from "./module.js";
import { textSearch } from "./procedures/text/search.js";
import { TextSearchOutputSchema } from "./types.js";

const sources = [
  { id: "water.md", text: "Boil the water for one minute.\n\nAt altitudes above 6,500 feet, boil the water for three minutes." },
  { id: "food.md", text: "Keep dry food in a cool place.\n\nRotate the cans each year." },
  { id: "light.md", source: "Light and power", text: "A lantern with fresh batteries gives light for many hours." },
];

describe("text.search", () => {
  it("gives the passages with the words of the query, best first, with numbers and spans", async () => {
    const out = await textSearch({ query: "How long do I boil water?", sources, maxWords: 8 });
    expect(out.hits.length).toBeGreaterThan(0);
    expect(new Set(out.hits.map((hit) => hit.id))).toEqual(new Set(["water.md"]));
    expect(out.hits.map((hit) => hit.n)).toEqual(out.hits.map((_, at) => at + 1));
    for (let at = 1; at < out.hits.length; at++) expect(out.hits[at - 1]!.score).toBeGreaterThanOrEqual(out.hits[at]!.score);
    const text = sources[0]!.text;
    for (const hit of out.hits) expect(text.slice(hit.start, hit.end)).toBe(hit.text);
    expect(out.passages).toBe(7);
    expect(TextSearchOutputSchema.parse(out)).toEqual(out);
  });

  it("writes the context as numbered passages with the name of each source", async () => {
    const out = await textSearch({ query: "lantern light", sources });
    expect(out.hits).toHaveLength(1);
    expect(out.context).toBe("[1] Light and power\nA lantern with fresh batteries gives light for many hours.");
  });

  it("gives no hit for a query with no word of the sources, and for no sources", async () => {
    expect(await textSearch({ query: "satellite phone", sources })).toEqual({ hits: [], context: "", passages: 3 });
    expect(await textSearch({ query: "water", sources: [] })).toEqual({ hits: [], context: "", passages: 0 });
    expect(await textSearch({ query: "?!", sources })).toEqual({ hits: [], context: "", passages: 3 });
  });

  it("keeps at most the limit of hits", async () => {
    const many = Array.from({ length: 20 }, (_, at) => ({ id: `n${String(at)}`, text: `water note ${String(at)}` }));
    const out = await textSearch({ query: "water", sources: many, limit: 3 });
    expect(out.hits.map((hit) => hit.id)).toEqual(["n0", "n1", "n2"]);
  });

  it("refuses two sources with one id, and an overlap that is not less than the limit", async () => {
    await expect(textSearch({ query: "water", sources: [sources[0]!, sources[0]!] })).rejects.toThrow(/two sources/);
    await expect(textSearch({ query: "water", sources, maxWords: 4, overlapWords: 4 })).rejects.toThrow(RangeError);
  });

  it("runs as a procedure with no effects, with the defaults of the schema", async () => {
    const registry = createRegistry(textModule);
    expect(registry.get(["text", "search"])?.metadata.effects).toEqual({ reads: [], writes: [], idempotent: true, destructive: false });
    const result = await invokePath(["text", "search"], { query: "rotate cans", sources }, { registry });
    const out = (await outputValue(result, ["text", "search"])) as { hits: { id: string }[] };
    expect(out.hits.map((hit) => hit.id)).toEqual(["food.md"]);
  });
});
