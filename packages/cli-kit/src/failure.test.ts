/** The tests of the failure that a result reports: the exit code of a command, and the first text of a problem. */

import { describe, expect, it } from "vitest";
import { failureOf } from "./failure.js";

describe("the failure of a result", () => {
  it.each<[string, unknown, string | undefined]>([
    ["no result", undefined, undefined],
    ["null", null, undefined],
    ["a text", "exitCode", undefined],
    ["a list", Object.assign([], { success: false }), undefined],
    ["a success", { success: true, error: "old" }, undefined],
    ["an object with only an error", { error: "no" }, undefined],
    ["the exit code 0", { exitCode: 0 }, undefined],
    ["the exit code 0 and no success", { exitCode: 0, success: false }, "success: false"],
    ["an exit code", { exitCode: 2, success: false, error: "no" }, "exit code 2"],
    ["an exit code that is text", { exitCode: "2" }, undefined],
    ["an error text", { success: false, error: "a", errors: ["b"], message: "c" }, "a"],
    ["an error object", { success: false, error: new Error("a") }, "a"],
    ["an error object with no text", { success: false, error: { message: 1 }, message: "c" }, "c"],
    ["a list of errors", { success: false, error: "", errors: ["", { message: "b" }, "c"], message: "d" }, "b"],
    ["an empty list of errors", { success: false, errors: [], message: "c" }, "c"],
    ["a number as the error", { success: false, error: 5, message: "c" }, "c"],
    ["no text at all", { success: false }, "success: false"],
  ])("%s", (_name, result, failure) => {
    expect(failureOf(result)).toBe(failure);
  });
});
