/**
 * The failure that a result reports. The command line exits with code 1 when `failureOf()` gives a
 * text, so a wrong row here is a script that goes on after a failed command.
 */

import { describe, expect, it } from "vitest";
import { failureOf } from "./failure.js";

describe("the failure of a result", () => {
  it.each<[name: string, result: unknown, failure: string]>([
    ["an exit code that is not 0", { exitCode: 1 }, "exit code 1"],
    ["a negative exit code", { exitCode: -1 }, "exit code -1"],
    ["an exit code next to success: true", { success: true, exitCode: 2 }, "exit code 2"],
    ["the exit code before the error text", { success: false, exitCode: 3, error: "no" }, "exit code 3"],
    ["the field error", { success: false, error: "no slot", errors: ["other"], message: "more" }, "no slot"],
    ["the message of an error object", { success: false, error: { message: "no slot" } }, "no slot"],
    ["the first text of the field errors", { success: false, errors: ["", { code: 1 }, { message: "two" }, "three"], message: "more" }, "two"],
    ["the message, when no error has a text", { success: false, error: "", errors: [], message: "more" }, "more"],
    ["the field success, when no field has a text", { success: false }, "success: false"],
  ])("is %s", (_name, result, failure) => {
    expect(failureOf(result)).toBe(failure);
  });

  it.each<[name: string, result: unknown]>([
    ["success: true with an error text", { success: true, error: "a warning" }],
    ["an exit code of 0", { exitCode: 0 }],
    ["an exit code that is a text", { exitCode: "1" }],
    ["an error text alone", { error: "no slot" }],
    ["success with a value that is not false", { success: 0 }],
    ["a list", [{ success: false }]],
    ["a text", "failed"],
    ["null", null],
    ["undefined", undefined],
  ])("is nothing for %s", (_name, result) => {
    expect(failureOf(result)).toBeUndefined();
  });
});
