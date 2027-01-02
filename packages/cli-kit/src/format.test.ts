/**
 * The tests of the output of a result: the text form of each common shape, the table form and the plain print of a program.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { formatOutput, plainPrint, type OutputFormat, type Print } from "./format.js";

/** This function gives the messages that the output of a result prints: the name of the print function and its text. */
function printed(result: unknown, format?: OutputFormat): unknown[] {
  const calls: unknown[] = [];
  const log = (name: string) => (message: unknown) => void calls.push([name, message]);
  const print: Print = {
    info: log("info"),
    error: log("error"),
    success: log("success"),
    warning: log("warning"),
    table: log("table"),
    spin: (text) => ({ stop: () => {}, succeed: () => {}, fail: () => {}, text }),
  };
  formatOutput(print, result, format);
  return calls;
}

const json = (result: unknown): string => JSON.stringify(result, null, 2);

describe("the text form of a result", () => {
  it.each<[string, unknown, unknown[]]>([
    ["nothing for undefined", undefined, []],
    ["nothing for null", null, []],
    ["a text", "done", [["info", "done"]]],
    ["an empty text", "", [["info", ""]]],
    ["a number", 0, [["info", "0"]]],
    ["the output of a command", { output: "a\nb", message: "no" }, [["info", "a\nb"]]],
    ["a message", { message: "saved", error: "no" }, [["success", "saved"]]],
    ["the message of a success", { success: true, message: "saved" }, [["success", "saved"]]],
    ["the message of a failure", { success: false, message: "no slot" }, [["error", "no slot"]]],
    ["an error", { error: "no slot" }, [["error", "no slot"]]],
    ["each item of a list", ["a", { error: "b" }, ["c"]], [["info", "a"], ["error", "b"], ["info", "c"]]],
    ["nothing for an empty list", [], []],
    ["JSON for another object", { a: 1 }, [["info", json({ a: 1 })]]],
    ["JSON when the output is no text", { output: 1 }, [["info", json({ output: 1 })]]],
    ["JSON when the message is no text", { message: 1 }, [["info", json({ message: 1 })]]],
    ["JSON when the error is no text", { error: { code: 1 } }, [["info", json({ error: { code: 1 } })]]],
    ["JSON for null in a list", [null], [["info", "null"]]],
  ])("prints %s", (_name, result, calls) => {
    expect(printed(result)).toEqual(calls);
    expect(printed(result, "text")).toEqual(calls);
    expect(printed(result, "streaming")).toEqual(calls);
  });
});

describe("the JSON form of a result", () => {
  it("has two spaces for each level, also for a result with a message", () => {
    expect(printed({ message: "saved" }, "json")).toEqual([["info", '{\n  "message": "saved"\n}']]);
    expect(printed(undefined, "json")).toEqual([["info", "null"]]);
  });
});

describe("the table form of a result", () => {
  it.each<[string, unknown, string[][]]>([
    ["rows with headers", { headers: ["b", "a"], rows: [{ a: 1, b: 2, c: 3 }] }, [["b", "a"], ["2", "1"]]],
    ["the headers from all rows", { rows: [{ a: 1 }, { a: null, b: 2 }] }, [["a", "b"], ["1", ""], ["", "2"]]],
    ["rows that are lists", { headers: ["a", "b"], rows: [[1, true]] }, [["a", "b"], ["1", "true"]]],
    ["a row also for null and for a number", { headers: ["a"], rows: [null, 5, { a: 0 }] }, [["a"], [""], ["5"], ["0"]]],
    ["no rows", { rows: [] }, [[]]],
    ["a list of objects", [{ a: 1, b: "x" }, { b: "y" }, null, 5], [["a", "b"], ["1", "x"], ["", "y"], [""], ["5"]]],
  ])("prints %s", (_name, result, table) => {
    expect(printed(result, "table")).toEqual([["table", table]]);
  });

  it.each<[string, unknown, unknown[]]>([
    ["an empty list", [], []],
    ["a list of texts", ["a"], [["info", "a"]]],
    ["an object with no rows", { message: "saved" }, [["success", "saved"]]],
    ["rows that are no list", { rows: 3 }, [["info", json({ rows: 3 })]]],
    ["a text", "rows", [["info", "rows"]]],
  ])("prints %s as text", (_name, result, calls) => {
    expect(printed(result, "table")).toEqual(calls);
  });
});

describe("the plain print", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes messages to stdout and problems to stderr", () => {
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const print = plainPrint();
    print.info("i");
    print.success("s");
    print.warning("w");
    print.error("e");
    expect(out.mock.calls).toEqual([["i"], ["s"]]);
    expect(err.mock.calls).toEqual([["w"], ["e"]]);
  });

  it("writes a table as columns with two spaces between them and no space at the end", () => {
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    plainPrint().table([["name", "n"], ["a", "10"], ["longer", ""]]);
    expect(out.mock.calls).toEqual([["name    n"], ["a       10"], ["longer"]]);
  });

  it("gives a spinner that holds its text and shows nothing", () => {
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    const spinner = plainPrint().spin("wait");
    spinner.succeed("done");
    spinner.fail("no");
    spinner.stop();
    expect(spinner.text).toBe("wait");
    expect(out).not.toHaveBeenCalled();
  });
});
