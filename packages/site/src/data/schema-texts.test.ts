/**
 * The search of the schema texts in built scripts. A text of one package can be the start of a
 * longer text of another package. The search finds only whole string literals, so that is no leak.
 */

import { describe, it, expect } from "vitest";
import { dataModuleValue, holdsText, ownTexts, packagesInCode, packageTexts, schemaDescriptions } from "./schema-texts";

const short = "The time limit, in milliseconds";
const long = "The time limit, in milliseconds (default: 20000)";

/** A generated schema module with one input property. */
function schemaModule(description: string): string {
  return `export default ${JSON.stringify([{ key: "a.b", input: { type: "object", properties: { timeoutMs: { type: "number", description } } } }])};\n`;
}

describe("the schema texts", () => {
  it("keep long descriptions with no quote, and skip the common text", () => {
    const value = { description: "A long description of 30 or more characters", items: [{ description: "Short" }, { description: 'A "quoted" description of 30 or more characters' }] };
    expect([...schemaDescriptions(value, "")]).toEqual(["A long description of 30 or more characters"]);
    expect([...schemaDescriptions(value, "x A long description of 30 or more characters x")]).toEqual([]);
  });

  it("read a generated data module", () => {
    expect(dataModuleValue('export default {"a":[1,2]};\n')).toEqual({ a: [1, 2] });
  });

  it("find a text only as a whole string literal", () => {
    expect(holdsText(`const a={description:"${long}"}`, long)).toBe(true);
    expect(holdsText(`const a={description:'${short}'}`, short)).toBe(true);
    expect(holdsText(`const a={description:"${long}"}`, short)).toBe(false);
  });

  it("give no other package for a text that is the start of a longer text", () => {
    const texts = packageTexts([["weather", schemaModule(short)], ["geo", schemaModule(long)]], "");
    expect(ownTexts(texts, "geo")).toEqual([long]);
    const geoChunk = `export default[{key:"a.b",input:{type:"object",properties:{timeoutMs:{type:"number",description:"${long}"}}}}];`;
    expect([...packagesInCode(geoChunk, texts).keys()]).toEqual(["geo"]);
    expect([...packagesInCode(`${geoChunk}\nconst b="${short}";`, texts).keys()]).toEqual(["weather", "geo"]);
  });

  it("give no package for a text that two packages have", () => {
    const texts = packageTexts([["ics", schemaModule(short)], ["restic", schemaModule(short)]], "");
    expect(ownTexts(texts, "ics")).toEqual([]);
    expect(packagesInCode(`"${short}"`, texts).size).toBe(0);
  });
});
