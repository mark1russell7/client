/**
 * Questions for missing arguments.
 *
 * When a person runs a program in a terminal and a required argument is missing, the program
 * asks for it. The question shows the name, the type and the description of the field. The
 * program does not ask when stdin or stdout is not a terminal, when the environment variable CI
 * is set, with `--no-input`, or when the procedure sets `interactive: false` in its CLI metadata.
 * Then a missing argument is an error of the input.
 */

import { convertValue, isBooleanType, itemTypeAt, ownValue, type CLIMeta, type Converted, type SchemaFieldInfo } from "./fields.js";

/** The answer to one question: the text of the person, or `cancelled` */
export type Answer = { value: unknown } | { cancelled: true };

/** The options of one question. */
export interface AskerOptions {
  /** The signal that ends the question. The asker then gives `cancelled`. */
  signal?: AbortSignal | undefined;
}

/** A function that asks one question. Tests give a fake. */
export type Asker = (field: SchemaFieldInfo, message: string, options?: AskerOptions) => Promise<Answer>;

/** The terminal state that decides if the program can ask */
export interface Terminal {
  stdinIsTTY: boolean;
  stdoutIsTTY: boolean;
  env: Record<string, string | undefined>;
}

/** This function gives the terminal state of this process. */
export function processTerminal(): Terminal {
  return {
    stdinIsTTY: process.stdin.isTTY === true,
    stdoutIsTTY: process.stdout.isTTY === true,
    env: process.env,
  };
}

/** This function gives true when the program can ask for a missing argument. */
export function canAsk(noInput: boolean, meta: CLIMeta, terminal: Terminal): boolean {
  if (noInput || meta.interactive === false) {
    return false;
  }
  const ci = terminal.env["CI"];
  if (ci !== undefined && ci !== "" && ci !== "false" && ci !== "0") {
    return false;
  }
  return terminal.stdinIsTTY && terminal.stdoutIsTTY;
}

/** The required fields that the input does not give (a field with a default is not missing) */
export function missingFields(fields: readonly SchemaFieldInfo[], input: Record<string, unknown>): SchemaFieldInfo[] {
  return fields.filter((field) => field.required && field.defaultValue === undefined && ownValue(input, field.name) === undefined);
}

/** The question of a field: its name, its type and its description */
export function questionOf(field: SchemaFieldInfo): string {
  const many = field.fieldType.kind === "array" ? " (separate the values with spaces, and put quotes around a value with a space)" : "";
  const description = field.description ? `: ${field.description}` : "";
  return `${field.name} (${field.type})${description}${many}`;
}

/** The result of the questions: the input with the answers, or the reason to stop */
export type Asked =
  | { ok: true; input: Record<string, unknown> }
  | { ok: false; cancelled: boolean; error: string };

/** The options of `askMissing()`. */
export interface AskOptions {
  /** How many times the function asks for one field when the answer is wrong. The default is 1. */
  tries?: number | undefined;
  /** The function that gets the text of a wrong answer before the next question. */
  onWrong?: ((error: string) => void) | undefined;
  /** The signal that ends the questions. The function then throws the reason of the signal. */
  signal?: AbortSignal | undefined;
}

/**
 * This function gives the result of a wait, or throws the reason of the signal when the signal
 * comes first.
 */
export async function untilAbort<T>(wait: Promise<T> | T, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return wait;
  let stop: () => void = () => {};
  const aborted = new Promise<never>((_resolve, reject) => {
    stop = () => reject(signal.reason);
    if (signal.aborted) stop();
    else signal.addEventListener("abort", stop, { once: true });
  });
  try {
    return await Promise.race([aborted, wait]);
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

/**
 * This function splits an answer into words. Single or double quotes hold a word with spaces, as
 * in a shell. A backslash is a usual character, so a path of Windows stays as it is. The function
 * gives undefined when a quote has no end.
 */
function wordsOf(text: string): string[] | undefined {
  const words: string[] = [];
  let word: string | undefined;
  let quote: string | undefined;
  for (const char of text) {
    if (quote !== undefined) {
      if (char === quote) quote = undefined;
      else word += char;
    } else if (char === "'" || char === '"') {
      quote = char;
      word ??= "";
    } else if (/\s/.test(char)) {
      if (word !== undefined) words.push(word);
      word = undefined;
    } else {
      word = (word ?? "") + char;
    }
  }
  if (quote !== undefined) return undefined;
  if (word !== undefined) words.push(word);
  return words;
}

/** This function converts an answer by the type of its field. An array field takes the words of a text. */
function convertAnswer(value: unknown, field: SchemaFieldInfo): Converted {
  if (typeof value !== "string") return { ok: true, value };
  const { name, fieldType: type } = field;
  // A JSON array is one value, as it is for a flag
  if (type.kind !== "array" || value.trimStart().startsWith("[")) return convertValue(value, type, name);
  const words = wordsOf(value);
  if (!words) return { ok: false, error: `${name} has a quote with no end` };
  const values: unknown[] = [];
  for (const [place, word] of words.entries()) {
    const converted = convertValue(word, itemTypeAt(type, place), name);
    if (!converted.ok) return converted;
    values.push(converted.value);
  }
  return { ok: true, value: values };
}

/**
 * Ask for each missing field, in order, and convert each answer by the type of its field. An
 * array field takes the words of the answer, or a JSON array. After a wrong answer the function
 * asks again, as many times as `tries` permits.
 */
export async function askMissing(
  missing: readonly SchemaFieldInfo[],
  input: Record<string, unknown>,
  ask: Asker,
  options: AskOptions = {}
): Promise<Asked> {
  const { tries = 1, onWrong, signal } = options;
  const result = { ...input };
  for (const field of missing) {
    for (let count = 1; ; count++) {
      const answer = await untilAbort(ask(field, questionOf(field), { signal }), signal);
      if ("cancelled" in answer) {
        return { ok: false, cancelled: true, error: "Cancelled" };
      }
      const converted = convertAnswer(answer.value, field);
      if (converted.ok) {
        result[field.name] = converted.value;
        break;
      }
      if (count >= tries) return { ok: false, cancelled: false, error: converted.error };
      onWrong?.(converted.error);
    }
  }
  return { ok: true, input: result };
}

/** The asker of the terminal: a yes/no question for a boolean, a choice for an enum, text otherwise */
export const terminalAsker: Asker = async (field, message, options) => {
  // The prompts load only when the program asks
  const prompts = await import("@clack/prompts");
  const signal = options?.signal;
  if (signal?.aborted) return { cancelled: true };
  // The prompts take no signal. An open prompt keeps the program alive, so the abort gives it the key Ctrl+C.
  const cancel = (): void => void process.stdin.emit("keypress", "\x03", { name: "c", ctrl: true, sequence: "\x03" });
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    let value: unknown;
    if (isBooleanType(field.fieldType)) {
      value = await prompts.confirm({ message });
    } else if (field.fieldType.kind === "enum" && field.enumValues) {
      const choices = field.enumValues.map((option) => ({ value: option, label: option }));
      value = await prompts.select({ message, options: choices } as Parameters<typeof prompts.select>[0]);
    } else {
      value = await prompts.text({ message });
    }
    return prompts.isCancel(value) ? { cancelled: true } : { value };
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
};
