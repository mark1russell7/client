/**
 * The output of a result: what a person sees for each format and each shape of a result, and on
 * which channel. Each dependent of the package uses these rules, so each row is a public rule.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { formatOutput, plainPrint, type OutputFormat, type Print } from "./format.js";

/** One line of a print: the channel and its data. */
type Line = [channel: string, data: unknown];

/** This function gives the lines that a result prints in a format. */
function linesOf(result: unknown, format?: OutputFormat): Line[] {
  const lines: Line[] = [];
  const to = (channel: string) => (data: unknown): void => void lines.push([channel, data]);
  const print: Print = {
    info: to("info"),
    error: to("error"),
    success: to("success"),
    warning: to("warning"),
    table: to("table"),
    spin: (text) => ({ stop: () => {}, succeed: () => {}, fail: () => {}, text }),
  };
  formatOutput(print, result, format);
  return lines;
}

const pretty = (value: unknown): string => JSON.stringify(value, null, 2);

describe("the text of a result", () => {
  it.each<[name: string, result: unknown, lines: Line[]]>([
    ["a string, as it is", "one line", [["info", "one line"]]],
    ["the field output", { output: "the output", message: "no" }, [["info", "the output"]]],
    ["a message as a success", { message: "done" }, [["success", "done"]]],
    ["a message as a success with success: true", { success: true, message: "done" }, [["success", "done"]]],
    ["a message as an error with success: false", { success: false, message: "no disk" }, [["error", "no disk"]]],
    ["the field error, as an error", { success: false, error: "no slot" }, [["error", "no slot"]]],
    ["each item of a list, by its own shape", ["a", { message: "b" }, { error: "c" }], [["info", "a"], ["success", "b"], ["error", "c"]]],
    ["any other object as JSON", { id: 1 }, [["info", pretty({ id: 1 })]]],
    ["an object whose known fields are no text, as JSON", { output: 1, message: 2, error: 3 }, [["info", pretty({ output: 1, message: 2, error: 3 })]]],
    ["a number", 6.5, [["info", "6.5"]]],
    ["false", false, [["info", "false"]]],
    ["nothing for null", null, []],
    ["nothing for undefined", undefined, []],
  ])("is %s", (_name, result, lines) => {
    expect(linesOf(result)).toEqual(lines);
    expect(linesOf(result, "text")).toEqual(lines);
    expect(linesOf(result, "streaming")).toEqual(lines);
  });
});

describe("the JSON of a result", () => {
  it.each<[name: string, result: unknown]>([
    ["a string", "one line"],
    ["an object with a message", { success: false, message: "no disk" }],
    ["a table", { headers: ["a"], rows: [[1]] }],
    ["an empty list", []],
  ])("is the whole value for %s, on the channel of the output", (_name, result) => {
    expect(linesOf(result, "json")).toEqual([["info", pretty(result)]]);
  });

  it("is nothing for no result", () => {
    expect(linesOf(null, "json")).toEqual([]);
  });
});

describe("the table of a result", () => {
  it.each<[name: string, result: unknown, rows: string[][]]>([
    ["rows that are lists, under the given headers", { headers: ["name", "size"], rows: [["a", 1], ["b", 2]] }, [["name", "size"], ["a", "1"], ["b", "2"]]],
    ["rows that are objects, in the order of the headers", { headers: ["size", "name"], rows: [{ name: "a", size: 1 }] }, [["size", "name"], ["1", "a"]]],
    ["rows that are objects, with the names of the first row", { rows: [{ name: "a" }, { name: "b", more: 1 }] }, [["name"], ["a"], ["b"]]],
    ["an empty cell for a field that a row does not have", { headers: ["name", "size"], rows: [{ name: "a", size: null }, { size: 0 }] }, [["name", "size"], ["a", ""], ["", "0"]]],
    ["a list of objects", [{ name: "a", size: 1 }, { name: "b" }], [["name", "size"], ["a", "1"], ["b", ""]]],
  ])("has %s", (_name, result, rows) => {
    expect(linesOf(result, "table")).toEqual([["table", rows]]);
  });

  it("is the text for a result that is no table", () => {
    expect(linesOf({ message: "done" }, "table")).toEqual([["success", "done"]]);
    expect(linesOf(["a", "b"], "table")).toEqual([["info", "a"], ["info", "b"]]);
    expect(linesOf([], "table")).toEqual([]);
  });
});

describe("the plain print", () => {
  afterEach(() => vi.restoreAllMocks());

  /** This function gives the lines of stdout and of stderr that a run of a plain print writes. */
  function streamsOf(run: (print: Print) => void): { out: unknown[]; err: unknown[] } {
    const out: unknown[] = [];
    const err: unknown[] = [];
    vi.spyOn(console, "log").mockImplementation((text: unknown) => void out.push(text));
    vi.spyOn(console, "error").mockImplementation((text: unknown) => void err.push(text));
    run(plainPrint());
    return { out, err };
  }

  it("writes the output to stdout, and the errors and warnings to stderr", () => {
    const streams = streamsOf((print) => {
      print.info("info");
      print.success("success");
      print.warning("warning");
      print.error("error");
    });
    expect(streams).toEqual({ out: ["info", "success"], err: ["warning", "error"] });
  });

  it("writes a table as columns with the width of the longest cell, and no spaces at the end", () => {
    const { out } = streamsOf((print) => print.table([["name", "size"], ["a", "1"], ["longer", ""]]));
    expect(out).toEqual(["name    size", "a       1", "longer"]);
  });

  it("writes nothing for a spinner", () => {
    const streams = streamsOf((print) => {
      const spinner = print.spin("Running");
      expect(spinner.text).toBe("Running");
      spinner.succeed("done");
      spinner.fail("failed");
      spinner.stop();
    });
    expect(streams).toEqual({ out: [], err: [] });
  });
});
