// The state of the page of the event switches: the URL, the numbers and the conflicts.
import { optionsId, previewOptions, SWITCHES } from "@procedures/eventlog/options";
import { describe, expect, it } from "vitest";
import { conflictOf, optionsOfQuery, paramValue, PRESETS, queryOf, withParam, withValue } from "./event-options";

const switchOf = (name: string): (typeof SWITCHES)[number] => SWITCHES.find((one) => one.name === name)!;
const parse = (query: Record<string, string>): ReturnType<typeof optionsOfQuery> => optionsOfQuery(new URLSearchParams(query));

describe("the switches in the URL", () => {
  it("gives the same set back for each value of each switch", () => {
    for (const one of SWITCHES) {
      for (const value of one.values) {
        let options = withValue({}, one.name, value.id);
        for (const param of value.params ?? []) options = withParam(options, one, param.name, Number(param.min) + 1);
        expect(parse(queryOf(options)), `${one.name} ${value.id}`).toEqual(value === one.values[0] && value.params === undefined ? {} : options);
      }
    }
    expect(queryOf({})).toEqual({});
  });

  it("starts from good sets, and a link keeps each one", () => {
    for (const { title, options } of PRESETS) {
      expect(previewOptions(options), title).toMatchObject({ kind: "good" });
      expect(optionsId(parse(queryOf(options))), title).toBe(optionsId(options));
    }
  });

  it("leaves out a bad name, a bad value and a bad number", () => {
    expect(parse({ order: "sideways", speed: "fast" })).toEqual({});
    expect(parse({ retention: "age_days-0" })).toEqual({ retention: { option: "age" } });
    expect(parse({ retention: "age_years-3_days-" })).toEqual({ retention: { option: "age" } });
    expect(parse({ retention: "age_days-30" })).toEqual({ retention: { option: "age", params: { days: 30 } } });
  });
});

describe("the numbers and the conflicts", () => {
  it("gives the default of a number until the set has its own", () => {
    const retry = switchOf("retry");
    expect(paramValue({}, retry, "tries")).toBe(5);
    expect(paramValue(withParam({}, retry, "tries", 9), retry, "tries")).toBe(9);
  });

  it("names the reason of each value that the other switches refuse", () => {
    const options = withValue({}, "delivery", "effectively-once");
    expect(conflictOf(options, "failure", "skip")).toContain("A skip loses the event");
    expect(conflictOf(options, "failure", "stop")).toBeUndefined();
    const preview = previewOptions(options);
    expect(preview.kind === "good" ? preview.id : "").toBe(optionsId(options));
  });
});
