/**
 * The form of a tool of the copilot, and the form of the data in a prompt.
 *
 * - A tool writes nothing: it reads, or it proposes a change that the person keeps or drops.
 * - The text of a record is data from a person. `dataText` writes it as JSON with no `<`, so a record cannot close a block of the prompt.
 */
import type { z } from "zod";

/** The ids of the records that a session showed to its model, for example `project:<id>`. The host gives them their form. */
export type SeenIds = Set<string>;

/** A tool of the copilot. The engine gives it to the model. */
export interface CopilotTool {
  readonly name: string;
  readonly description: string;
  readonly input: z.ZodType;
  readonly run: (input: unknown) => Promise<string>;
}

/** This function writes data for a prompt: JSON with no `<`, so a text cannot look like a tag of the prompt. */
export function dataText(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

/** The most characters of one tool answer that `answerText` gives to the model. */
export const TOOL_ANSWER_MAX = 20_000;

/** This function writes the answer of a tool as data, with at most `TOOL_ANSWER_MAX` characters. A longer answer gives its start and a hint. */
export function answerText(value: unknown): string {
  const text = dataText(value ?? null);
  return text.length <= TOOL_ANSWER_MAX ? text : dataText({ cut: true, hint: "The answer is too long. Ask for less, for example with a path or a filter", start: text.slice(0, TOOL_ANSWER_MAX / 2) });
}

/**
 * This function makes a tool that reads. `question` gives the current question, or throws between two questions.
 * A wrong input gives the model the problems in the place of an answer.
 */
export function readTool<T, Q>(name: string, description: string, input: z.ZodType<T>, question: () => Q, run: (value: T, question: Q) => unknown): CopilotTool {
  return {
    name, description, input,
    run: async (value) => {
      const now = question();
      const parsed = input.safeParse(value);
      return answerText(parsed.success ? await run(parsed.data, now) : { problem: parsed.error.issues.map((issue) => issue.message).join(" ") });
    },
  };
}
