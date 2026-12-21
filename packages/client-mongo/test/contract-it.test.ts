import { describe, expect, it } from "vitest";
import { CONTRACT_CASE_TIMEOUT_MS, contractIt, timeoutOf } from "./contract-it.js";

describe("the time limit of the cases of the storage contract", () => {
  it("declares each case with the limit, and passes the name, the body and the context unchanged", async () => {
    const declared: Array<{ name: string; options: { timeout: number }; body: (context: string) => Promise<void> }> = [];
    const declare = contractIt<string>((name, options, body) => declared.push({ name, options, body }));
    const seen: string[] = [];
    declare("a case", async (context) => {
      seen.push(context);
    });
    expect(declared).toHaveLength(1);
    expect(declared[0]!.name).toBe("a case");
    expect(declared[0]!.options).toEqual({ timeout: CONTRACT_CASE_TIMEOUT_MS });
    await declared[0]!.body("the context");
    expect(seen).toEqual(["the context"]);
  });

  it("is longer than the default limit of vitest and than the longest wait of the loaded run (5.8 s)", () => {
    expect(CONTRACT_CASE_TIMEOUT_MS).toBeGreaterThan(5000);
    expect(CONTRACT_CASE_TIMEOUT_MS).toBeGreaterThanOrEqual(5800 * 5);
  });

  it("takes another limit as an argument", () => {
    const options: Array<{ timeout: number }> = [];
    contractIt((_name, option) => options.push(option), 123)("x", async () => undefined);
    expect(options).toEqual([{ timeout: 123 }]);
  });

  it("reads another limit from the variable, and takes the default for a value that is no whole number above 0", () => {
    expect(timeoutOf({ CONTRACT_CASE_TIMEOUT_MS: "1" })).toBe(1);
    for (const bad of [undefined, "", "0", "-5", "1.5", "abc"]) expect(timeoutOf({ CONTRACT_CASE_TIMEOUT_MS: bad })).toBe(CONTRACT_CASE_TIMEOUT_MS);
  });
});
