/**
 * The parse of the words of one `gh api` call. A guard that reads the commands of an agent or of a script uses it: it tells the
 * endpoint, the method and the fields of the call before the command runs.
 *
 * The parse knows the flags of `gh api` that take a value: `-X`, `-H`, `-f`, `-F`, `--input`, `-q`, `-t`, `-p`, `--hostname`
 * and `--cache`. Thus the parse does not read the value of a flag as the endpoint. It reads the glued forms too:
 * `--method=PUT`, `-XPUT`, `-X=PUT`, `-fbody=x` and `-f=body=x`. This module has no I/O.
 */

/** One field of a `gh api` call: its flag (`-f` or `-F` in the long or short form), its name and its value. */
export interface GhApiField {
  readonly flag: string;
  readonly name: string;
  readonly value: string;
  /** The position of the word with the value, from 1: `api` is word 1. */
  readonly word: number;
}

/** The parts of one `gh api` call. */
export interface GhApiArgs {
  /** The first word that is not a flag or a flag value, as it is. */
  readonly endpoint: string | undefined;
  /** The value of `-X` or `--method` in upper case, or undefined when the call gives no method. */
  readonly method: string | undefined;
  readonly fields: readonly GhApiField[];
  /** The value of `--input`: a file, or `-` for stdin. */
  readonly input: string | undefined;
}

/** The short flags of `gh api` that take a value, and their long names. */
const SHORT_VALUE: Readonly<Record<string, string>> = { "-X": "--method", "-H": "--header", "-f": "--raw-field", "-F": "--field", "-q": "--jq", "-t": "--template", "-p": "--preview" };
/** The long flags of `gh api` that take a value. */
const LONG_VALUE = new Set(["--method", "--header", "--raw-field", "--field", "--input", "--jq", "--template", "--preview", "--hostname", "--cache"]);

/**
 * This function parses the words of a `gh api` call. `args` are the words after `gh`, so `args[0]` is `api`.
 * A field with no `=` gets an empty name, and its whole text is the value.
 */
export function ghApiArgs(args: readonly string[]): GhApiArgs {
  let endpoint: string | undefined;
  let method: string | undefined;
  let input: string | undefined;
  const fields: GhApiField[] = [];
  let dashes = false;
  for (let i = 1; i < args.length; i++) {
    const arg = args[i] ?? "";
    if (dashes || !arg.startsWith("-") || arg === "-") {
      endpoint ??= arg;
      continue;
    }
    if (arg === "--") {
      dashes = true;
      continue;
    }
    let flag: string;
    let value: string | undefined;
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      flag = eq > 0 ? arg.slice(0, eq) : arg;
      if (!LONG_VALUE.has(flag)) continue;
      value = eq > 0 ? arg.slice(eq + 1) : args[++i];
    } else {
      const long = SHORT_VALUE[arg.slice(0, 2)];
      if (long === undefined) continue;
      flag = arg.slice(0, 2);
      const glued = arg.slice(2);
      value = glued === "" ? args[++i] : glued.startsWith("=") ? glued.slice(1) : glued;
    }
    if (value === undefined) continue;
    const long = SHORT_VALUE[flag] ?? flag;
    if (long === "--method") method = value.toUpperCase();
    else if (long === "--input") input = value;
    else if (long === "--raw-field" || long === "--field") {
      const at = value.indexOf("=");
      fields.push({ flag, name: at > 0 ? value.slice(0, at) : "", value: at > 0 ? value.slice(at + 1) : value, word: i + 1 });
    }
  }
  return { endpoint, method, fields, input };
}

/** This function gives the method that a `gh api` call sends: the method of the call, else POST with a field or an input, else GET. */
export function ghApiMethod(call: GhApiArgs): string {
  return call.method ?? (call.fields.length > 0 || call.input !== undefined ? "POST" : "GET");
}
