/**
 * The words of a failed command for its span: the first line of its error output, with the known secrets removed.
 *
 * A program can write its arguments and its environment into an error. The known secrets are these:
 * - The value of each variable, flag and parameter with the name of a secret, for example `GH_TOKEN` or `--password`.
 * - The password of a URL and of a `user:password` in the arguments and the environment.
 * - Each text with the form of a token of a known service, and each long text with the form of a token.
 * - The secrets that the caller names.
 *
 * The words also have no name of a home folder. They can hold another part of an argument, for example the name of a branch.
 */

import { stripVTControlCharacters } from "node:util";
import { truncate } from "@mark1russell7/text/length";
import { CONTEXT_SHAPES, findSecretShapes, isSecretName, redactHomeFolders, redactSecrets, redactSecretShapes, REFUSE_SHAPES, SECRET_SHAPES, type SecretShape } from "@mark1russell7/text/redact";

/** The most characters of the words of a failed command. */
export const FAILURE_WORDS_MAX = 300;

/** The most bytes of the error output that the span reads: the first line and the secrets that go over its end. */
export const FAILURE_BYTES_MAX: number = 8 * 1024;

/** The most characters of one text that the search for secrets reads. The time of a shape can grow with the square of the length. */
const SCAN_MAX = 8 * 1024;

/** A shorter value is no secret, for example `GIT_AUTH=1`. Its removal makes the words unreadable. */
const SECRET_MIN = 4;

const SHAPES: readonly SecretShape[] = [...SECRET_SHAPES, ...CONTEXT_SHAPES, ...REFUSE_SHAPES];

/** The sources of the known secrets of a command. */
export interface CommandSecrets {
  /** The arguments of the command */
  readonly args?: readonly string[] | undefined;
  /** The variables that the caller gives to the command. The variables of the host are also a source. */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  /** More secrets that the caller knows, for example a password that goes to the standard input */
  readonly secrets?: readonly string[] | undefined;
}

/** This function gives the text of each match of a shape. */
function shapeValues(text: string): string[] {
  const read = text.slice(0, SCAN_MAX);
  return findSecretShapes(read, SHAPES).map(({ start, end }) => read.slice(start, end));
}

/** This function gives the known secrets of a command: from its arguments, its environment and its caller. */
export function knownSecrets({ args = [], env = {}, secrets = [] }: CommandSecrets): string[] {
  const found: string[] = [];
  // The line has a flag next to its value, for example `-u user:password`
  found.push(...shapeValues(args.join(" ")));
  args.forEach((arg, at) => {
    found.push(...shapeValues(arg));
    // A value with a space is whole only in its own argument
    if (at > 0 && /^--?[^=]+$/.test(args[at - 1]!) && isSecretName(args[at - 1]!.replace(/^-+/, ""))) found.push(arg);
  });
  for (const [name, value] of [...Object.entries(process.env), ...Object.entries(env)]) {
    if (value === undefined) continue;
    if (isSecretName(name)) found.push(value);
    found.push(...shapeValues(value));
  }
  return [...new Set([...found.filter((secret) => secret.length >= SECRET_MIN), ...secrets])];
}

/**
 * This function gives the words of an error output: its first line that is not empty, with the known secrets and the
 * names of home folders removed. It gives undefined for an output with no words.
 */
export function failureWords(output: string, sources: CommandSecrets = {}): string | undefined {
  // A colour code can divide a secret, so the codes go first. A secret can go over a line, so the cut of the line is last.
  const plain = stripVTControlCharacters(output);
  if (plain.trim() === "") return undefined;
  const safe = redactHomeFolders(redactSecretShapes(redactSecrets(plain, knownSecrets(sources)), { shapes: SHAPES }));
  const line = safe.split(/[\r\n]+/).find((each) => each.trim() !== "");
  return line === undefined ? undefined : truncate(line.trim(), FAILURE_WORDS_MAX);
}
