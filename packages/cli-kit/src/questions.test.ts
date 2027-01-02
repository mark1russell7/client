/** The questions for missing arguments: a wrong answer, quotes, a JSON array, and an abort. */

import { describe, expect, it } from "vitest";
import * as z from "zod";
import { askMissing, missingFields, terminalAsker, untilAbort, type Answer, type AskOptions } from "./ask.js";
import { extractSchemaFields } from "./fields.js";

/** The result of the questions for a schema, with these answers in order. */
async function answers(schema: z.ZodTypeAny, texts: readonly string[], options: AskOptions = {}) {
  const left = [...texts];
  const fields = extractSchemaFields(schema);
  return askMissing(missingFields(fields, {}), {}, async (): Promise<Answer> => ({ value: left.shift() }), options);
}

describe("an answer", () => {
  it("is asked again with the error text while it is wrong", async () => {
    const wrong: string[] = [];
    const schema = z.object({ count: z.number() });
    expect(await answers(schema, ["many", "3"], { tries: 3, onWrong: (error) => wrong.push(error) })).toEqual({ ok: true, input: { count: 3 } });
    expect(wrong).toEqual(['count needs a number, not "many"']);
    expect(await answers(schema, ["a", "b", "3"], { tries: 2 })).toEqual({ ok: false, cancelled: false, error: 'count needs a number, not "b"' });
    expect(await answers(schema, ["a", "3"])).toMatchObject({ ok: false });
  });

  it("holds a value with spaces in quotes, and keeps a backslash", async () => {
    const schema = z.object({ names: z.array(z.string()) });
    expect(await answers(schema, [` "ada lovelace"  'x "y"' C:\\dir "" a"b c"d `])).toEqual({ ok: true, input: { names: ["ada lovelace", 'x "y"', "C:\\dir", "", "ab cd"] } });
    expect(await answers(schema, ['"ada'])).toEqual({ ok: false, cancelled: false, error: "names has a quote with no end" });
    expect(await answers(schema, ["  "])).toEqual({ ok: true, input: { names: [] } });
  });

  it("is one JSON array when it starts with a bracket", async () => {
    const schema = z.object({ names: z.array(z.string()) });
    expect(await answers(schema, ['["ada lovelace", "bo"]'])).toEqual({ ok: true, input: { names: ["ada lovelace", "bo"] } });
  });

  it("converts each word by the type of its place in a tuple", async () => {
    expect(await answers(z.object({ size: z.tuple([z.string(), z.number()]) }), ["01 02"])).toEqual({ ok: true, input: { size: ["01", 2] } });
  });
});

describe("an abort", () => {
  it("ends a question that waits, with the reason of the signal", async () => {
    const abort = new AbortController();
    const fields = extractSchemaFields(z.object({ name: z.string() }));
    const signals: (AbortSignal | undefined)[] = [];
    const wait = askMissing(fields, {}, (_field, _message, options) => {
      signals.push(options?.signal);
      return new Promise<Answer>(() => {});
    }, { signal: abort.signal });
    abort.abort(new Error("stop"));
    await expect(wait).rejects.toThrow("stop");
    expect(signals).toEqual([abort.signal]);
  });

  it("lets a wait end that comes first, and refuses a wait after the abort", async () => {
    const abort = new AbortController();
    expect(await untilAbort(Promise.resolve(1), abort.signal)).toBe(1);
    expect(await untilAbort(2, undefined)).toBe(2);
    abort.abort(new Error("late"));
    await expect(untilAbort(Promise.resolve(1), abort.signal)).rejects.toThrow("late");
  });

  it("closes the prompt of the terminal", async () => {
    const abort = new AbortController();
    const field = extractSchemaFields(z.object({ name: z.string() }))[0]!;
    const before = process.stdin.listenerCount("keypress");
    const wait = terminalAsker(field, "name", { signal: abort.signal });
    await expect.poll(() => process.stdin.listenerCount("keypress")).toBeGreaterThan(before);
    abort.abort();
    expect(await wait).toEqual({ cancelled: true });
    expect(await terminalAsker(field, "name", { signal: abort.signal })).toEqual({ cancelled: true });
  });
});
