import { describe, expect, it } from "vitest";
import { casesOf, slowestCases, slowestTable } from "./slowest-cases.js";

const report = JSON.stringify({
  testResults: [
    {
      name: "/work/client/packages/client-mongo/src/storage/a.test.ts",
      assertionResults: [
        { fullName: "a one", title: "one", duration: 30, status: "passed" },
        { fullName: "a two", title: "two", duration: 4700, status: "passed" },
        { fullName: "a skipped", title: "skipped", duration: 0, status: "skipped" },
        { title: "no full name", duration: 5, status: "passed" },
        { fullName: "a no duration", status: "failed" },
      ],
    },
    { name: "/work/client/packages/client-mongo/src/storage/b.test.ts", assertionResults: [{ fullName: "b | pipe", title: "pipe", duration: 4700, status: "failed" }] },
  ],
});

describe("the slowest cases of a report of vitest", () => {
  it("reads the cases that have a name and a time, and leaves out a skipped case", () => {
    expect(casesOf(report).map((value) => [value.name, value.ms])).toEqual([["a one", 30], ["a two", 4700], ["no full name", 5], ["a no duration", 0], ["b | pipe", 4700]]);
  });

  it("marks a case that failed, also with no time", () => {
    expect(casesOf(report).filter((value) => value.failed).map((value) => value.name)).toEqual(["a no duration", "b | pipe"]);
  });

  it("gives no case for text that is no report", () => {
    expect(casesOf("not json")).toEqual([]);
    expect(casesOf("{}")).toEqual([]);
    expect(casesOf("null")).toEqual([]);
  });

  it("sorts from the slowest, keeps the order of equal times and cuts the list", () => {
    const cases = casesOf(report);
    expect(slowestCases(cases, 3).map((value) => value.name)).toEqual(["a two", "b | pipe", "a one"]);
    expect(slowestCases(cases, 0)).toEqual([]);
    expect(slowestCases(cases, 99)).toHaveLength(5);
  });

  it("writes a table with the share of the limit and an escaped pipe", () => {
    const table = slowestTable(slowestCases(casesOf(report), 2), 5000);
    expect(table.split("\n")).toEqual([
      "| ms | of the limit | file | case |",
      "| ---: | ---: | --- | --- |",
      "| 4700 | 94% | `src/storage/a.test.ts` | a two |",
      "| 4700 | 94% | `src/storage/b.test.ts` | b \\| pipe |",
    ]);
  });
});
