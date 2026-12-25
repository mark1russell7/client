/** The words of a `gh api` command: the endpoint, the method and the fields, in each form of a flag. */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { seedOf } from "@mark1russell7/rigor-generators";
import { ghApiArgs, ghApiMethod } from "./api-words.js";

const PATH = "repos/o/r/pulls/7";

describe("ghApiArgs", () => {
  it("reads the endpoint, and does not take the value of a flag as the endpoint", () => {
    for (const words of [["api", PATH], ["api", "-H", "accept: x", PATH], ["api", "--jq", ".title", PATH], ["api", "--paginate", PATH], ["api", "--", PATH], ["api", PATH, "extra"]]) {
      expect(ghApiArgs(words).endpoint, words.join(" ")).toBe(PATH);
    }
    expect(ghApiArgs(["api"]).endpoint).toBeUndefined();
  });

  it("reads the method in each form, in upper case", () => {
    for (const form of [["-X", "put"], ["-XPUT"], ["-X=PUT"], ["--method", "PUT"], ["--method=put"]]) expect(ghApiMethod(ghApiArgs(["api", ...form, PATH])), form.join(" ")).toBe("PUT");
  });

  it("gives POST with a field or an input, and GET without them, as gh does", () => {
    expect(ghApiMethod(ghApiArgs(["api", PATH]))).toBe("GET");
    expect(ghApiMethod(ghApiArgs(["api", PATH, "-f", "a=1"]))).toBe("POST");
    expect(ghApiMethod(ghApiArgs(["api", PATH, "--input", "-"]))).toBe("POST");
    expect(ghApiMethod(ghApiArgs(["api", PATH, "-f", "a=1", "--method", "GET"]))).toBe("GET");
  });

  it("gives the position of each field from 1, and an empty name for a field with no =", () => {
    expect(ghApiArgs(["api", PATH, "-f", "body=a=b", "-Fn=1", "--field", "alone"]).fields).toEqual([
      { flag: "-f", name: "body", value: "a=b", word: 4 },
      { flag: "-F", name: "n", value: "1", word: 5 },
      { flag: "--field", name: "", value: "alone", word: 7 },
    ]);
  });

  it("reads the same call from the glued and from the separate form of a flag", () => {
    const flag = fc.constantFrom("-X", "-f", "-F", "-H", "-q", "-t", "-p");
    // A glued value that starts with = loses it, as in gh, so the property leaves that form out
    const value = fc.string({ minLength: 1 }).filter((text) => !text.startsWith("="));
    fc.assert(
      fc.property(fc.array(fc.tuple(flag, value), { maxLength: 5 }), (options) => {
        const apart = ghApiArgs(["api", ...options.flat(), PATH]);
        const glued = ghApiArgs(["api", ...options.map(([name, text]) => `${name}${text}`), PATH]);
        const plain = (call: typeof apart) => ({ ...call, fields: call.fields.map(({ word: _word, ...field }) => field) });
        expect(plain(glued)).toEqual(plain(apart));
        expect(glued.endpoint).toBe(PATH);
      }),
      { seed: seedOf("gh: api words"), numRuns: 200 },
    );
  });
});
