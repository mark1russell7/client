/**
 * The argument helpers of a CLI tool (dedupe review F2). A wrapper starts its program with argv,
 * never through a shell, so these helpers only keep a value from becoming an option.
 */

/**
 * This function gives a value that the program reads as an argument (a package, a branch, a
 * path). It throws when the value starts with "-", because the program then reads it as an option.
 */
export function cliArg(name: string, value: string): string {
  if (value.startsWith("-")) {
    throw new Error(`Invalid ${name} (starts with "-"): ${value}`);
  }
  return value;
}

/** The value of a named argument of `buildArgv()`. */
export type ArgValue = string | number | boolean | readonly string[];

/** A flag name: lowercase letters, digits and hyphens. */
export const FLAG_NAME: RegExp = /^[a-z][a-z0-9-]*$/;

/**
 * This function gives the argv: the path, then each named argument, then `--` and the positional
 * arguments. `true` gives `--key`, `false` gives nothing, a list gives `--key=value` for each
 * value, and another value gives `--key=value`.
 */
export function buildArgv(input: {
  readonly path: readonly string[];
  readonly args?: Readonly<Record<string, ArgValue>> | undefined;
  readonly positional?: readonly string[] | undefined;
  readonly flags?: readonly string[] | undefined;
}): string[] {
  const argv = [...input.path, ...(input.flags ?? [])];
  for (const [key, value] of Object.entries(input.args ?? {})) {
    if (!FLAG_NAME.test(key)) throw new Error(`The argument name "${key}" is not a flag name (lowercase letters, digits, hyphens)`);
    if (value === false) continue;
    if (value === true) argv.push(`--${key}`);
    else if (Array.isArray(value)) for (const item of value) argv.push(`--${key}=${item}`);
    else argv.push(`--${key}=${String(value)}`);
  }
  if (input.positional && input.positional.length > 0) argv.push("--", ...input.positional);
  return argv;
}

/** This function reads one JSON document from a standard output. Output that is not JSON gives undefined. */
export function parseJsonDocument(stdout: string): unknown {
  const text = stdout.trim();
  if (text === "") return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * This function reads JSON output: one document, or one document on each line. One line gives its value, and more lines give a
 * list. For a program that writes one document on each line (NDJSON), use `parseNdjson`, which always gives a list.
 */
export function parseJsonOutput(stdout: string): unknown {
  const text = stdout.trim();
  if (text.length === 0) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
    try {
      return lines.map((line) => JSON.parse(line) as unknown);
    } catch {
      return undefined;
    }
  }
}

/** The documents of an output with one JSON document on each line. */
export interface NdjsonRead {
  /** The value of each line that is JSON, in order. */
  readonly items: readonly unknown[];
  /** The count of the lines that are not JSON, for example the last line of a cut output. An empty line does not count. */
  readonly bad: number;
}

/** This function reads an output with one JSON document on each line (NDJSON). One line also gives a list. */
export function parseNdjson(stdout: string): NdjsonRead {
  const items: unknown[] = [];
  let bad = 0;
  for (const line of stdout.split("\n")) {
    if (line.trim() === "") continue;
    try {
      items.push(JSON.parse(line));
    } catch {
      bad++;
    }
  }
  return { items, bad };
}
