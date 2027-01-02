/**
 * The questions for missing arguments: when the program asks, what it asks, and what it does with
 * the answer. A wrong rule here is a CI job that waits for a person, or an input with a wrong value.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import * as z from "zod";
import { askMissing, canAsk, missingFields, questionOf, terminalAsker, type Answer, type Terminal } from "./ask.js";
import { extractSchemaFields, type SchemaFieldInfo } from "./fields.js";

/** The prompts of the terminal: each call goes to `shown`, and `answer` is the next answer. */
const prompts = vi.hoisted(() => ({ shown: [] as unknown[][], answer: undefined as unknown, cancel: Symbol("cancel") }));

vi.mock("@clack/prompts", () => {
  const ask = (kind: string) => async (options: unknown): Promise<unknown> => {
    prompts.shown.push([kind, options]);
    return prompts.answer;
  };
  return { confirm: ask("confirm"), select: ask("select"), text: ask("text"), isCancel: (value: unknown) => value === prompts.cancel };
});

const TERMINAL: Terminal = { stdinIsTTY: true, stdoutIsTTY: true, env: {} };

/** This function gives the fields of an object schema. */
function fieldsOfShape(shape: z.ZodRawShape): SchemaFieldInfo[] {
  return extractSchemaFields(z.object(shape));
}

describe("the program asks", () => {
  it.each<[name: string, noInput: boolean, interactive: boolean | undefined, terminal: Partial<Terminal>, asks: boolean]>([
    ["in a terminal", false, undefined, {}, true],
    ["with interactive: true", false, true, {}, true],
    ["not with --no-input", true, undefined, {}, false],
    ["not with interactive: false", false, false, {}, false],
    ["not when stdin is no terminal", false, undefined, { stdinIsTTY: false }, false],
    ["not when stdout is no terminal", false, undefined, { stdoutIsTTY: false }, false],
    ["not with CI=true", false, undefined, { env: { CI: "true" } }, false],
    ["not with CI=1", false, undefined, { env: { CI: "1" } }, false],
    ["with CI=false", false, undefined, { env: { CI: "false" } }, true],
    ["with CI=0", false, undefined, { env: { CI: "0" } }, true],
    ["with an empty CI", false, undefined, { env: { CI: "" } }, true],
  ])("%s", (_name, noInput, interactive, terminal, asks) => {
    const meta = interactive === undefined ? {} : { interactive };
    expect(canAsk(noInput, meta, { ...TERMINAL, ...terminal })).toBe(asks);
  });
});

describe("a missing field", () => {
  it("is a required field with no value and no default", () => {
    const fields = fieldsOfShape({ name: z.string(), size: z.number(), loud: z.boolean().default(false), note: z.string().optional() });
    expect(missingFields(fields, { size: 0 }).map((field) => field.name)).toEqual(["name"]);
  });

  it("is a question with its name, its type, its description and the form of a list", () => {
    const [name, tags] = fieldsOfShape({ name: z.string().describe("The name"), tags: z.array(z.string()) });
    expect(questionOf(name!)).toBe("name (string): The name");
    expect(questionOf(tags!)).toBe("tags (string[]) (separate the values with spaces)");
  });
});

describe("the answers", () => {
  /** This function asks for each field of a shape and gives the texts of `answers` in order. */
  async function asked(shape: z.ZodRawShape, answers: readonly Answer[], input: Record<string, unknown> = {}) {
    const questions: string[] = [];
    const left = [...answers];
    const result = await askMissing(fieldsOfShape(shape), input, async (_field, message) => {
      questions.push(message);
      return left.shift()!;
    });
    return { questions, result };
  }

  it("have the types of their fields, next to the given input", async () => {
    const shape = { count: z.number(), loud: z.boolean(), names: z.array(z.string()), sizes: z.array(z.number()) };
    const answers = [{ value: "3" }, { value: true }, { value: "  ada   lin " }, { value: "1 2.5" }];
    const { questions, result } = await asked(shape, answers, { kept: "yes" });
    expect(result).toEqual({ ok: true, input: { kept: "yes", count: 3, loud: true, names: ["ada", "lin"], sizes: [1, 2.5] } });
    expect(questions).toHaveLength(4);
  });

  it("stop at a wrong value, with the name of the field", async () => {
    const one = await asked({ count: z.number(), name: z.string() }, [{ value: "many" }]);
    expect(one.result).toEqual({ ok: false, cancelled: false, error: 'count needs a number, not "many"' });
    expect(one.questions).toHaveLength(1);
    const item = await asked({ sizes: z.array(z.number()) }, [{ value: "1 two" }]);
    expect(item.result).toEqual({ ok: false, cancelled: false, error: 'sizes needs a number, not "two"' });
  });

  it("stop at a cancelled question, and no more question comes", async () => {
    const { questions, result } = await asked({ name: z.string(), count: z.number() }, [{ cancelled: true }]);
    expect(result).toEqual({ ok: false, cancelled: true, error: "Cancelled" });
    expect(questions).toHaveLength(1);
  });
});

describe("the asker of the terminal", () => {
  beforeEach(() => {
    prompts.shown.length = 0;
  });

  it("gives a yes or no question, a choice or a text question by the type of the field", async () => {
    const [loud, level, name] = fieldsOfShape({ loud: z.boolean(), level: z.enum(["low", "high"]), name: z.string() });
    prompts.answer = "the answer";
    for (const field of [loud!, level!, name!]) {
      expect(await terminalAsker(field, `${field.name}?`)).toEqual({ value: "the answer" });
    }
    const options = [{ value: "low", label: "low" }, { value: "high", label: "high" }];
    expect(prompts.shown).toEqual([
      ["confirm", { message: "loud?" }],
      ["select", { message: "level?", options }],
      ["text", { message: "name?" }],
    ]);
  });

  it("gives cancelled when the person stops the question", async () => {
    const [name] = fieldsOfShape({ name: z.string() });
    prompts.answer = prompts.cancel;
    expect(await terminalAsker(name!, "name?")).toEqual({ cancelled: true });
  });
});
