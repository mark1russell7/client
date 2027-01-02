/**
 * The tests of the questions for missing arguments. The asker is a fake. The tests of the asker of the terminal replace
 * the prompt library, so no test needs a terminal.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { askMissing, canAsk, missingFields, processTerminal, questionOf, terminalAsker, type Answer, type Asker } from "./ask.js";
import { extractSchemaFields, type SchemaFieldInfo } from "./fields.js";

const prompts = vi.hoisted(() => ({ confirm: vi.fn(), select: vi.fn(), text: vi.fn(), isCancel: vi.fn() }));
vi.mock("@clack/prompts", () => prompts);

const fields = extractSchemaFields({
  required: ["name", "sizes", "loud", "mode", "count"],
  properties: {
    name: { type: "string", description: "The name" },
    sizes: { type: "array", items: { type: "number" } },
    loud: { type: "boolean" },
    mode: { enum: ["fast", "slow"] },
    count: { type: "number", default: 1 },
    note: { type: "string" },
  },
});
const field = (name: string): SchemaFieldInfo => fields.find((one) => one.name === name)!;

describe("the choice to ask", () => {
  const terminal = (env: Record<string, string> = {}, stdinIsTTY = true, stdoutIsTTY = true) => ({ stdinIsTTY, stdoutIsTTY, env });

  it("needs a terminal on both sides", () => {
    expect(canAsk(false, {}, terminal())).toBe(true);
    expect(canAsk(false, {}, terminal({}, false, true))).toBe(false);
    expect(canAsk(false, {}, terminal({}, true, false))).toBe(false);
  });

  it("stops with the flag, with the metadata and in CI", () => {
    expect(canAsk(true, {}, terminal())).toBe(false);
    expect(canAsk(false, { interactive: false }, terminal())).toBe(false);
    expect(canAsk(false, { interactive: true }, terminal())).toBe(true);
    for (const ci of ["true", "1", "yes"]) expect(canAsk(false, {}, terminal({ CI: ci }))).toBe(false);
    for (const ci of ["", "false", "0"]) expect(canAsk(false, {}, terminal({ CI: ci }))).toBe(true);
  });

  it("reads the terminal of this process", () => {
    expect(processTerminal()).toEqual({ stdinIsTTY: process.stdin.isTTY === true, stdoutIsTTY: process.stdout.isTTY === true, env: process.env });
  });
});

describe("the missing fields", () => {
  it("are the required fields with no value and no default", () => {
    expect(missingFields(fields, {}).map(({ name }) => name)).toEqual(["name", "sizes", "loud", "mode"]);
    expect(missingFields(fields, { name: "", sizes: [], loud: false }).map(({ name }) => name)).toEqual(["mode"]);
    expect(missingFields([{ ...field("name"), defaultValue: "x" }], {})).toEqual([]);
  });

  it("have a question with the name, the type and the description", () => {
    expect(questionOf(field("name"))).toBe("name (string): The name");
    expect(questionOf(field("sizes"))).toBe("sizes (number[]) (separate the values with spaces, and put quotes around a value with a space)");
  });
});

describe("the answers", () => {
  /** This function gives an asker that takes its answers from a list, and the questions that it got. */
  const fake = (...answers: Answer[]) => {
    const asked: string[] = [];
    const ask: Asker = async (_field, message) => {
      asked.push(message);
      return answers.shift()!;
    };
    return { ask, asked };
  };

  it("go into a copy of the input, by the type of each field", async () => {
    const input = { note: "kept" };
    const { ask, asked } = fake({ value: "7" }, { value: " 1  2 " }, { value: true });
    const result = await askMissing([field("name"), field("sizes"), field("loud")], input, ask);
    expect(result).toEqual({ ok: true, input: { note: "kept", name: "7", sizes: [1, 2], loud: true } });
    expect(input).toEqual({ note: "kept" });
    expect(asked).toEqual([field("name"), field("sizes"), field("loud")].map(questionOf));
  });

  it("give no item for an empty answer to a list", async () => {
    expect(await askMissing([field("sizes")], {}, fake({ value: "  " }).ask)).toEqual({ ok: true, input: { sizes: [] } });
    const open = { ...field("sizes"), fieldType: { kind: "array" as const } };
    expect(await askMissing([open], {}, fake({ value: "1 a" }).ask)).toEqual({ ok: true, input: { sizes: [1, "a"] } });
  });

  it("stop at the first cancelled question and at the first wrong value", async () => {
    const cancelled = fake({ cancelled: true }, { value: "no" });
    expect(await askMissing([field("name"), field("loud")], {}, cancelled.ask)).toEqual({ ok: false, cancelled: true, error: "Cancelled" });
    expect(cancelled.asked).toHaveLength(1);
    expect(await askMissing([field("sizes")], {}, fake({ value: "1 x" }).ask)).toEqual({ ok: false, cancelled: false, error: 'sizes needs a number, not "x"' });
    expect(await askMissing([field("loud")], {}, fake({ value: "yes" }).ask)).toEqual({ ok: false, cancelled: false, error: 'loud needs true or false, not "yes"' });
  });
});

describe("the asker of the terminal", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    prompts.isCancel.mockReturnValue(false);
  });

  it("asks yes or no for a boolean, a choice for an enum and text otherwise", async () => {
    prompts.confirm.mockResolvedValue(false);
    prompts.select.mockResolvedValue("slow");
    prompts.text.mockResolvedValue("a");
    expect(await terminalAsker(field("loud"), "q1")).toEqual({ value: false });
    expect(await terminalAsker(field("mode"), "q2")).toEqual({ value: "slow" });
    expect(await terminalAsker(field("name"), "q3")).toEqual({ value: "a" });
    expect(prompts.confirm.mock.calls).toEqual([[{ message: "q1" }]]);
    expect(prompts.select.mock.calls).toEqual([[{ message: "q2", options: [{ value: "fast", label: "fast" }, { value: "slow", label: "slow" }] }]]);
    expect(prompts.text.mock.calls).toEqual([[{ message: "q3" }]]);
  });

  it("asks for text when an enum has no list of values", async () => {
    prompts.text.mockResolvedValue("a");
    expect(await terminalAsker({ ...field("mode"), enumValues: undefined }, "q")).toEqual({ value: "a" });
    expect(prompts.select).not.toHaveBeenCalled();
  });

  it("tells that the person cancelled", async () => {
    prompts.text.mockResolvedValue(Symbol("cancel"));
    prompts.isCancel.mockReturnValue(true);
    expect(await terminalAsker(field("name"), "q")).toEqual({ cancelled: true });
  });
});
