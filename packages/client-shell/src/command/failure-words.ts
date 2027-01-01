/**
 * The words of a failed command for its span: the first line of its error output, with the known secrets removed.
 *
 * A program can write its arguments and its environment into an error. The known secrets are these:
 * - The value of each variable, flag and parameter with the name of a secret, for example `GH_TOKEN` or `--password`.
 * - The password that a client of a database gets in one word with its option, for example `-pSECRET` of `mysql`.
 * - The password of a URL and of a `user:password` in the arguments and the environment.
 * - The same in a text of the standard input, and an input that is one word, for example the input of `--password-stdin`.
 * - Each text with the form of a token of a known service, and each long text with the form of a token.
 * - The secrets that the caller names.
 *
 * The words also have no name of a home folder. They can hold another part of an argument, for example the name of a branch.
 */

import type { Readable } from "node:stream";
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
  /** The program. Its name tells which short options hold a password. */
  readonly command?: string | undefined;
  /** The arguments of the command */
  readonly args?: readonly string[] | undefined;
  /** The variables that the caller gives to the command. The variables of the host are also a source. */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  /** The standard input of the command. A stream is no source, because this module does not read it. */
  readonly input?: string | Buffer | Readable | undefined;
  /** More secrets that the caller knows, for example a password in a stream that goes to the standard input */
  readonly secrets?: readonly string[] | undefined;
}

/** This function gives the text of each match of a shape. */
function shapeValues(text: string): string[] {
  const read = text.slice(0, SCAN_MAX);
  return findSecretShapes(read, SHAPES).map(({ start, end }) => read.slice(start, end));
}

/** This function gives the secrets of a standard input: its shapes, each quoted value after the name of a secret, and an input that is one word. */
function inputSecrets(input: CommandSecrets["input"]): string[] {
  if (typeof input !== "string" && !Buffer.isBuffer(input)) return [];
  const text = (typeof input === "string" ? input.slice(0, SCAN_MAX) : input.subarray(0, SCAN_MAX).toString("utf8")).trim();
  // For example `ALTER USER app PASSWORD '...'` of SQL
  const quoted = [...text.matchAll(/([\w-]{1,64})\s{1,8}(?:'([^'\n]+)'|"([^"\n]+)")/g)].flatMap(([, name, single, double]) => (isSecretName(name!) ? [(single ?? double)!] : []));
  return [...shapeValues(text), ...quoted, ...(/\s/.test(text) ? [] : [text])];
}

/** The programs whose option `-p` has the password in the same word. Each name can have `.exe`. */
const JOINED_PASSWORD = /(?:^|[\\/\s])(?:mysql|mysql(?:admin|binlog|check|dump|import|pump|sh|show|slap)|mariadb(?:-[a-z]+)?|mongo|mongosh|mongo(?:dump|export|import|restore|stat|top))(?:\.exe)?$/i;

/** This function gives the passwords that a client of a database has in one word with `-p`. The client can come after other words, for example after `docker exec db`. */
function joinedPasswords(command: string, args: readonly string[]): string[] {
  const line = [command, ...args];
  const client = line.findIndex((word) => JOINED_PASSWORD.test(word));
  // A command in one text, for example of `sh -c`: the words of the text, with no quotes
  const texts = line.filter((word) => /\s/.test(word)).flatMap((word) => {
    const text = word.slice(0, SCAN_MAX);
    if (!text.split(/[\s;&|()"'\x60]+/).some((each) => JOINED_PASSWORD.test(each))) return [];
    return [...text.matchAll(/(?<=\s)["']?-p=?(?:'([^'\n]+)'|"([^"\n]+)"|([^\s;&|)"']+))/g)].map(([, single, double, plain]) => (single ?? double ?? plain)!);
  });
  return client < 0 ? texts : [...texts, ...line.slice(client + 1).flatMap((arg) => (/^-p./.test(arg) ? [arg.slice(2).replace(/^=/, "")] : []))];
}

/** This function gives the known secrets of a command: from its arguments, its environment, its input and its caller. */
export function knownSecrets({ command = "", args = [], env = {}, input, secrets = [] }: CommandSecrets): string[] {
  const found: string[] = [...inputSecrets(input), ...joinedPasswords(command, args)];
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

/** This function gives a text with the known secrets and the names of home folders removed, and with no codes of a terminal. */
function safeText(output: string, sources: CommandSecrets): string {
  // A colour code can divide a secret, so the codes go first
  return redactHomeFolders(redactSecretShapes(redactSecrets(stripVTControlCharacters(output), knownSecrets(sources)), { shapes: SHAPES }));
}

/**
 * This function gives the last lines of an output that are not empty, at most `count`, with the known secrets and the names of
 * home folders removed. It gives undefined for an output with no words. An error of a process that did not get ready has them.
 */
export function lastWords(output: string, sources: CommandSecrets = {}, count = 5): string | undefined {
  const lines = safeText(output, sources).split(/[\r\n]+/).filter((each) => each.trim() !== "");
  return lines.length === 0 ? undefined : lines.slice(-count).map((line) => truncate(line.trimEnd(), FAILURE_WORDS_MAX)).join("\n");
}

/**
 * This function gives the words of an error output: its first line that is not empty, with the known secrets and the
 * names of home folders removed. It gives undefined for an output with no words.
 */
export function failureWords(output: string, sources: CommandSecrets = {}): string | undefined {
  // A secret can go over a line, so the cut of the line is last
  if (stripVTControlCharacters(output).trim() === "") return undefined;
  const line = safeText(output, sources).split(/[\r\n]+/).find((each) => each.trim() !== "");
  return line === undefined ? undefined : truncate(line.trim(), FAILURE_WORDS_MAX);
}
