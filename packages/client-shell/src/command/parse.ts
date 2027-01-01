/**
 * The words of a POSIX shell command line, with no shell.
 *
 * `shell.run` and `runCommand` take an argument list. A script of a `package.json` or a step of a
 * workflow is one text for `sh`. This reader turns such a text into the argument lists that `sh`
 * gives to its programs. It reads only the forms with one exact reading: plain words, quoted words
 * and lists with `&&`. For each other form it gives the position and the reason, and no words.
 */

/** The reasons of {@link readCommandLine} for no words. */
export const COMMAND_LINE_REASONS = [
  "expansion",
  "glob",
  "operator",
  "redirect",
  "assignment",
  "reserved-word",
  "comment",
  "line-end",
  "open-quote",
  "escape",
  "empty-command",
  "character",
] as const;

/** Why {@link readCommandLine} gives no words for a command line. */
export type CommandLineReason = (typeof COMMAND_LINE_REASONS)[number];

/** The words of a command line, or the reason why there are none. */
export type CommandLineRead =
  | {
      /** True: `commands` has each word that the shell gives. */
      read: true;
      /** One argument list for each command of the `&&` list, in order. The first word is the program. */
      commands: string[][];
    }
  | {
      /** False: the line has a form with no exact reading here. */
      read: false;
      /** The form that stopped the reader. */
      reason: CommandLineReason;
      /** The index of the first character of that form, in UTF-16 code units. */
      at: number;
      /** The reason as a sentence. It holds no part of the line, because a line can hold a secret. */
      message: string;
    };

/** The sentence of each reason. */
const MESSAGES: Readonly<Record<CommandLineReason, string>> = {
  expansion: "The shell expands this character: a variable, a command, a home folder or a list in braces.",
  glob: "The shell can replace this pattern with file names.",
  operator: "Only the operator && is read. This one is a pipe, a list, a group or a job in the background.",
  redirect: "The shell reads or writes a file for this redirect.",
  assignment: "The first word of a command sets a variable.",
  "reserved-word": "The first word of a command is a reserved word of the shell.",
  comment: "The shell reads the rest of the line as a comment.",
  "line-end": "A line end outside quotes starts a new command.",
  "open-quote": "The quote has no end.",
  escape: "The backslash is at a line end or at the end of the line.",
  "empty-command": "There is no command at this position.",
  character: "The shells do not agree on this character: a control character or half of a surrogate pair.",
};

/** The reason for each character that ends the read when it is outside quotes. */
const REFUSED_OUTSIDE_QUOTES: ReadonlyMap<string, CommandLineReason> = new Map<string, CommandLineReason>([
  ["$", "expansion"],
  ["`", "expansion"],
  // `~` starts a home folder at the start of a word, and in some shells after `=` and `:`
  ["~", "expansion"],
  // `{a,b}` is a list in bash and plain text in dash. A lone brace is a reserved word.
  ["{", "expansion"],
  ["}", "expansion"],
  ["*", "glob"],
  ["?", "glob"],
  ["[", "glob"],
  ["|", "operator"],
  [";", "operator"],
  ["(", "operator"],
  [")", "operator"],
  ["<", "redirect"],
  [">", "redirect"],
  ["\n", "line-end"],
]);

/** The reserved words of POSIX `sh` and of bash. The shell reads them only with no quote and no backslash. */
const RESERVED_WORDS: ReadonlySet<string> = new Set([
  "!", "case", "coproc", "do", "done", "elif", "else", "esac", "fi", "for", "function", "if", "in", "select", "then", "time", "until", "while",
]);

/** A control character except tab and line end, or half of a surrogate pair. */
const UNSAFE_CHARACTER = /[\u0000-\u0008\u000b-\u001f\u007f]|\p{Surrogate}/u;

/** The characters that a backslash escapes inside double quotes. */
const ESCAPED_IN_DOUBLE_QUOTES = '$`"\\';

/**
 * This function reads a POSIX shell command line into the argument lists that `sh` gives to its programs.
 *
 * It reads plain words, words in single or double quotes, a backslash before a character, and lists
 * with `&&`. It fails closed: a line with any other form gives `read: false`, with the position and
 * the reason, and no words. Thus a caller never acts on a guess. The function starts no program.
 *
 * The words tell what the shell starts, and not what a builtin does. After `cd a && b`, the second
 * command runs in the folder `a`.
 *
 * @param line - The command line, for example a script of a `package.json`.
 * @returns The argument list of each command, or the reason why there is none.
 *
 * @example
 * ```typescript
 * readCommandLine("tsc -b && node 'my script.js'");
 * // { read: true, commands: [["tsc", "-b"], ["node", "my script.js"]] }
 * readCommandLine("echo $HOME");
 * // { read: false, reason: "expansion", at: 5, message: "…" }
 * ```
 */
export function readCommandLine(line: string): CommandLineRead {
  const refuse = (reason: CommandLineReason, at: number): CommandLineRead => ({ read: false, reason, at, message: MESSAGES[reason] });

  const unsafe = UNSAFE_CHARACTER.exec(line);
  if (unsafe !== null) return refuse("character", unsafe.index);

  const commands: string[][] = [];
  let words: string[] = [];
  let at = 0;
  for (;;) {
    while (line[at] === " " || line[at] === "\t") at++;
    if (at === line.length) break;
    if (line[at] === "&") {
      if (line[at + 1] !== "&") return refuse("operator", at);
      if (words.length === 0) return refuse("empty-command", at);
      commands.push(words);
      words = [];
      at += 2;
      continue;
    }
    if (line[at] === "#") return refuse("comment", at);

    // One word: parts with and without quotes, up to a blank, an `&` or the end
    const start = at;
    let word = "";
    let quoted = false;
    let assigns = false;
    for (; at < line.length; at++) {
      const character = line[at]!;
      if (character === " " || character === "\t" || character === "&") break;
      const refused = REFUSED_OUTSIDE_QUOTES.get(character);
      if (refused !== undefined) return refuse(refused, at);
      if (character === "'") {
        const end = line.indexOf("'", at + 1);
        if (end === -1) return refuse("open-quote", at);
        word += line.slice(at + 1, end);
        quoted = true;
        at = end;
      } else if (character === '"') {
        const open = at;
        for (at++; line[at] !== '"'; at++) {
          if (at >= line.length) return refuse("open-quote", open);
          const inside = line[at]!;
          if (inside === "$" || inside === "`") return refuse("expansion", at);
          if (inside === "\\") {
            const next = line[at + 1];
            if (next === "\n") return refuse("escape", at);
            if (next !== undefined && ESCAPED_IN_DOUBLE_QUOTES.includes(next)) at++;
          }
          word += line[at];
        }
        quoted = true;
      } else if (character === "\\") {
        const next = line[at + 1];
        if (next === undefined || next === "\n") return refuse("escape", at);
        word += next;
        quoted = true;
        at++;
      } else {
        if (character === "=") assigns = true;
        word += character;
      }
    }
    if (words.length === 0) {
      if (assigns) return refuse("assignment", start);
      if (!quoted && RESERVED_WORDS.has(word)) return refuse("reserved-word", start);
    }
    words.push(word);
  }
  if (words.length === 0) return refuse("empty-command", line.length);
  commands.push(words);
  return { read: true, commands };
}
