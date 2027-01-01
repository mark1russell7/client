/**
 * The process starts of a bash command, estimated from its text. A guard or a note uses it before the command starts.
 *
 * These parts of a command start a fork of the shell:
 * - a pipeline stage, a $( ) or backtick substitution, a ( ) subshell and a background job,
 * - the run of each program that is not a builtin.
 * So the estimate is 2 for each program that is not a builtin (the fork and the program). It adds 1 for each pipeline stage,
 * substitution, subshell or background job of builtins only. In Git Bash on Windows, each fork is a new Windows process.
 *
 * The estimate has two limits. A loop counts its body one time. The children of a program (a script that starts git) are
 * not in the text.
 *
 * Each function reads the tokens of `command-text.ts`. For a form that the tokenizer does not know, the functions hide no text and
 * count too many calls, not too few. The field `exact` of a result is then false. It is also false when the limit of the nested
 * wrappers ends the read. Only then can a call be absent from a result that is not exact.
 *
 * This entry has no Node built-in and registers nothing. It reads text, and it starts no program.
 */

import { escapeRegExp } from "@mark1russell7/text";
import { ansiText, LEAD_WORDS, scanCommand, type CommandScan, type CommandWord } from "./command-text.js";
import { isOpenExpansion, isWrapper, wrappedBy } from "./wrapper-words.js";

/** The bash builtins and keywords: a command with one of these names starts no program. */
export const BASH_BUILTINS: ReadonlySet<string> = new Set([
  ".", ":", "[", "[[", "]]", "alias", "bg", "bind", "break", "builtin", "caller", "case", "cd", "command", "compgen", "complete",
  "compopt", "continue", "declare", "dirs", "disown", "do", "done", "echo", "elif", "else", "enable", "esac", "eval", "exec",
  "exit", "export", "false", "fc", "fg", "fi", "for", "function", "getopts", "hash", "help", "history", "if", "in", "jobs",
  "kill", "let", "local", "logout", "mapfile", "popd", "printf", "pushd", "pwd", "read", "readarray", "readonly", "return",
  "select", "set", "shift", "shopt", "source", "suspend", "test", "then", "time", "times", "trap", "true", "type", "typeset",
  "ulimit", "umask", "unalias", "unset", "until", "wait", "while", "{", "}", "!",
]);

/** The estimate of a command: the starts, the programs that are not builtins, and the forks of builtins only. */
export interface StartEstimate {
  readonly starts: number;
  readonly programs: number;
  readonly forks: number;
  /** False when the text has a form that the tokenizer does not know. The counts can then be too high. */
  readonly exact: boolean;
}

/** The parts of a command text that a guard reads. */
export interface CommandText {
  /** The text of `maskHeredocs`. */
  readonly raw: string;
  /** The text of `maskQuotes`. */
  readonly masked: string;
  /** False when the text has a form that the tokenizer does not know. From that form on, the texts hide nothing. */
  readonly exact: boolean;
}

/** The calls of one program in a command text. */
export interface ProgramCalls {
  /** The words of each call after the name of the program, in the order of the text. */
  readonly calls: string[][];
  /** False when the text has a form that the tokenizer does not know, or a name that bash makes at run time. Some of the calls are then no call of the program. It is also false after too many nested wrappers, and then a call can be absent. */
  readonly exact: boolean;
}

/** This function changes the hidden parts of a text to spaces. Each line end stays, and so does each text after a form that is not known. */
function mask(cmd: string, scan: CommandScan, kinds: ReadonlySet<string>): string {
  const limit = scan.unsureAt ?? cmd.length;
  const out: string[] = [];
  let done = 0;
  for (const [from, to, kind] of scan.hidden) {
    if (from >= limit || !kinds.has(kind)) continue;
    const end = Math.min(to, limit);
    out.push(cmd.slice(done, from), cmd.slice(from, end).replace(/[^\n]/g, " "));
    done = end;
  }
  out.push(cmd.slice(done));
  return out.join("");
}

const BODIES: ReadonlySet<string> = new Set(["body"]);
const ALL_TEXT: ReadonlySet<string> = new Set(["body", "quote"]);

/**
 * This function blanks the body of each here-document, so that its lines do not read as commands. The lines stay, as lines of spaces,
 * and the line of the end word stays as it is. Bash runs the substitutions of a body whose end word has no quotes, so they stay too.
 * The result has the length of the command. A body with no end stays.
 */
export function maskHeredocs(cmd: string): string {
  return mask(cmd, scanCommand(cmd), BODIES);
}

/**
 * This function masks the text of a command that is no command: quoted text, comments and the bodies of here-documents. They become spaces.
 * The substitutions in double quotes and in a body with no quotes in its end word stay, because bash runs them.
 * The result has the length of the command, so an index of one is an index of the other (`commandWords`).
 * After a form that the tokenizer does not know, for example a quote with no end, all the text stays.
 * A mask does not show a name that has quotes, a joined line or an expansion in it. `readProgramCalls` finds such a name.
 */
export function maskQuotes(cmd: string): string {
  return mask(cmd, scanCommand(cmd), ALL_TEXT);
}

/** This function gives the two masks of a command text, and tells if they are exact. A guard reads them with `commandWords`. */
export function readCommandText(cmd: string): CommandText {
  return { raw: maskHeredocs(cmd), masked: maskQuotes(cmd), exact: scanCommand(cmd).unsureAt === undefined };
}

/**
 * This function gives the words of a command call from the index `start`, the end of the name of its program.
 * `raw` is the text of `maskHeredocs`. A guard finds the program in the text of `maskQuotes`, the second parameter. The words come from `raw` alone.
 * - The words end at an operator, a line end, a comment, or the end of the substitution that holds the call. An operator in quotes is text.
 * - The quotes of a word go away, also in the middle of a word. A quote or a substitution with no end takes the rest of the text.
 * - A substitution among the words is text of its word, with its spaces, quotes and operators: `$(a b)`, `<(a | b)` or backticks.
 * - After a form that the tokenizer does not know, a quote or a bracket can have a wrong end. Each word in it then comes one more time, at the end of the list.
 *   The words after the operator that ends such a call come there too. Thus a guard sees each flag.
 * - A redirection with no space before it is a word of its own: `a>f` gives `a` and `>f`, and `2>&1` is one word.
 * - A backslash stays, and the next character starts no quote and ends no word. A backslash before a line end joins the two lines.
 * - A backslash in the name of a flag goes away, as in bash: `\--force` and `--fo\rce` are `--force`, and `-u\f` is `-uf`. The value after a `=` keeps its backslashes.
 */
export function commandWords(raw: string, _masked: string, start: number): string[] {
  return wordsTo(raw, start, raw.length).words;
}

/** The words of a call, the index after them, and the index of the first character of each word. The words that come one more time have no index. */
interface CallWords {
  readonly words: string[];
  readonly end: number;
  readonly froms: number[];
}

/** This function gives the words of `commandWords`, from the text before the index `to` only. */
function wordsTo(raw: string, start: number, to: number): CallWords {
  const { groups, ends, unsureAt = raw.length } = scanCommand(raw);
  const words: string[] = [];
  const more: string[] = [];
  const froms: number[] = [];
  let word: string | undefined;
  let i = start;
  while (i < to) {
    // The word is open from the index that its first character had
    if (word === undefined) froms[words.length] = i;
    const c = raw[i]!;
    const group = groups.get(i);
    if (group !== undefined) {
      const text = raw.slice(group.innerFrom, Math.min(group.innerTo, to));
      const inner = group.joined ? joinLines(text) : text;
      word = (word ?? "") + (group.kind === "raw" ? joinLines(raw.slice(i, Math.min(group.to, to))) : group.kind === "double" ? joinLines(inner) : group.kind === "ansi" ? ansiText(inner) : inner);
      if (group.to > unsureAt && /\s/.test(inner)) more.push(...plainWords(inner));
      i = Math.max(group.to, i + 1);
    } else if (ends.has(i) || (i >= unsureAt && (isWordsEnd(raw, i) || (c === "#" && word === undefined)))) {
      break;
    } else if (i >= unsureAt && (c === "'" || c === '"')) {
      // The other quote of this one is not known.
      word ??= "";
      i++;
    } else if (word !== undefined && startsRedirection(raw, i) && !/^(?:\d+|\{\w+\})$/.test(word)) {
      words.push(word);
      word = undefined;
    } else if (c === "\\" && i + 1 < raw.length) {
      const pair = joinLines(raw.slice(i, i + 2));
      if (pair !== "") word = (word ?? "") + pair;
      i += 2;
    } else {
      if (!/\s/.test(c)) word = (word ?? "") + c;
      else if (word !== undefined) {
        words.push(word);
        word = undefined;
      }
      i++;
    }
  }
  if (word !== undefined) words.push(word);
  // This operator can be text of a quote or of a substitution.
  if (i >= unsureAt && i < to && /["'`(]/.test(raw.slice(start, i))) {
    more.push(...plainWords(raw.slice(i, to)));
    i = to;
  }
  return { words: words.concat(more).map(flagName), end: i, froms: froms.slice(0, words.length) };
}

/** This function removes the backslashes from the name of a flag. A word that is no flag can be a path of Windows, so it does not change. */
function flagName(word: string): string {
  return word.replace(/^\\?-(?:\\?[\w-])*/, (name) => name.replaceAll("\\", ""));
}

/** This function gives the words of a text with no quotes, brackets and operators. */
function plainWords(text: string): string[] {
  return text.match(/[^\s;&|()<>"'`]+/g) ?? [];
}

/** This function removes each backslash that is before a line end, with the line end. Each other escaped character stays. */
function joinLines(text: string): string {
  return text.replace(/\\[\s\S]/g, (pair) => (pair === "\\\n" ? "" : pair));
}

/** This function tells if a redirection starts at the index. It ends the word before it: `--force>log` is the word `--force` and `>log`. */
function startsRedirection(raw: string, i: number): boolean {
  const c = raw[i]!;
  return (c === "<" || c === ">" || (c === "&" && raw[i + 1] === ">")) && !/[<>&]/.test(raw[i - 1] ?? "");
}

/** This function tells if the character ends the words of a call. The `&` and the `|` of a redirection (`2>&1`, `&>f`, `>|f`) do not. */
function isWordsEnd(raw: string, i: number): boolean {
  const c = raw[i]!;
  if (c === "&" && raw[i + 1] === ">") return false;
  if ((c === "&" || c === "|") && /[<>]/.test(raw[i - 1] ?? "")) return false;
  return ";&|\n)`".includes(c);
}

/**
 * This function gives the words of each call of a program in a bash command, in the order of the text. It starts no program.
 * The name of the program is a base name. A path before it, quotes, a lead word, an assignment and `.exe` do not hide a call.
 * - A name that is an argument, in the text of a quote, in a comment or in the text of a here-document is no call.
 * - A name that bash makes at run time (`$TOOL a`, `gi? a`) reads as a call when it can be the program. A guard then sees too many calls, not too few.
 * - An expansion with no quotes can make many words, so `$DIR/run.sh` can start each program. With quotes, `"$DIR"/run.sh` starts only `run.sh`.
 * - A program that a wrapper starts is a call: `env git`, `exec git`, `sudo -u me git`, `timeout 5 git`, `xargs git`, `su me -c git`. The table is in `wrapper-words.ts`.
 * - The text of `eval` and of `sh -c` is a command too. `eval "$COMMAND"` can start each program, so it reads as a call that is not sure. A substitution in such a text can come two times.
 *
 * These forms stay hidden, so a guard does not rely on this function alone:
 * - a program that a script, an alias, a function, a hook or a tool starts: `./push.sh`, `npm run push`, `git -c alias.x='!git push' x`,
 * - a program in the arguments of a tool with its own rule: `find . -exec git`, `parallel git`, `watch git`, `npx`, `ssh host git`, `runuser`, `script -c`,
 * - a text that comes from a file or a pipe: `echo git push | sh`, `bash <<< "git push"`,
 * - a wrapper with more than 8 wrappers around it, or after 100,000 characters of nested commands (or 8 times the text, when that is more). The result is then not exact.
 */
export function programCalls(cmd: string, program: string): string[][] {
  return readProgramCalls(cmd, program).calls;
}

/** This function gives the calls of `programCalls`, and tells if they are exact. A program with an empty base name has no call. */
export function readProgramCalls(cmd: string, program: string): ProgramCalls {
  const { calls, exact } = readCalls(cmd, nameOf(program), { depth: 0, base: 0, seen: new Set(), budget: { left: Math.max(READ_TEXT, MAX_WRAPPERS * cmd.length) } });
  return { calls: calls.map(({ words }) => words), exact };
}

/** The most wrappers around one program. With the limit, the time of `sudo sudo sudo ...` stays short. */
const MAX_WRAPPERS = 8;

/**
 * The most characters that the reads of the commands in wrappers share, or `MAX_WRAPPERS` times the text when that is more.
 * A substitution in the text of `sh -c` is a command of two texts, so `sh -c "$(sh -c "$(...)")"` doubles the work at each level.
 */
const READ_TEXT = 100_000;

/** The place of a text in the first text, and the limits of the reads. */
interface Nesting {
  /** The count of the wrappers around the text */
  readonly depth: number;
  /** The index of the text in the text whose names `seen` has */
  readonly base: number;
  /** The index of each name that a read had already. The command of a wrapper holds the substitutions of the outer text one more time. */
  readonly seen: Set<number>;
  /** The characters that the reads can still have */
  readonly budget: { left: number };
}

/** One call: the index after the name of the program, and its words. */
interface FoundCall {
  readonly at: number;
  readonly words: string[];
}

/** This function gives the text of the words from `from` to `to` as the program gets it: the quotes go away, and a backslash escapes the next character. */
function argumentText(raw: string, from: number, to: number): string {
  const { groups } = scanCommand(raw);
  let text = "";
  for (let i = from; i < to; ) {
    const group = groups.get(i);
    if (group !== undefined) {
      const inner = raw.slice(group.innerFrom, Math.min(group.innerTo, to));
      if (group.kind === "raw") text += raw.slice(i, Math.min(group.to, to));
      else if (group.kind === "double") text += inner.replace(/\\([\\"$`\n])/g, (_pair, next: string) => (next === "\n" ? "" : next));
      else text += group.kind === "ansi" ? ansiText(inner) : inner;
      i = Math.max(group.to, i + 1);
    } else if (raw[i] === "\\" && i + 1 < to) {
      if (raw[i + 1] !== "\n") text += raw[i + 1]!;
      i += 2;
    } else {
      text += raw[i]!;
      i++;
    }
  }
  return text;
}

/** A command in the arguments of a wrapper: its text, and the place of the text. */
interface InnerCommand {
  readonly text: string;
  readonly from: number;
  /** True when the command is a part of the outer text, so an index in it has a place in the outer text. */
  readonly same: boolean;
  /** True when the command is there only if an expansion before it has no words, for example `$OPTS` of `timeout $OPTS 5 git a`. */
  readonly maybe: boolean;
}

/**
 * This function gives the command in the arguments of a wrapper. `at` is the index after the name of the wrapper. An expansion with
 * no quotes can be the value that the wrapper needs, or only options. Then the function gives the command of each of the two cases.
 */
function innerCommands(cmd: string, wrapperName: string, at: number, limit: number): InnerCommand[] {
  const { words, end, froms } = wordsTo(cmd, at, limit);
  const raws = froms.map((from, i) => cmd.slice(from, froms[i + 1] ?? end));
  const commandOf = (empty: boolean): InnerCommand[] => {
    const wrapped = wrappedBy(wrapperName, words.slice(0, froms.length), raws, empty);
    if (wrapped === undefined) return [];
    const from = froms[wrapped.word]!;
    if (wrapped.kind === "program") return [{ text: cmd.slice(from, end), from, same: true, maybe: empty }];
    return [{ text: argumentText(cmd, from, froms[wrapped.to] ?? end).slice(wrapped.cut).trimEnd(), from, same: false, maybe: empty }];
  };
  const first = commandOf(false);
  if (!raws.some(isOpenExpansion)) return first;
  return [...first, ...commandOf(true).filter(({ from }) => from !== first[0]?.from)];
}

/** This function gives the calls in the order of their places. */
const sorted = (calls: ReadonlyMap<number, string[]>): FoundCall[] => [...calls].map(([at, words]) => ({ at, words })).sort((a, b) => a.at - b.at);

/** This function gives the calls of `readProgramCalls` with their places. */
function readCalls(cmd: string, name: string, { depth, base, seen, budget: reads }: Nesting): { readonly calls: FoundCall[]; readonly exact: boolean } {
  const scan = scanCommand(cmd);
  const limit = scan.unsureAt ?? cmd.length;
  let exact = scan.unsureAt === undefined;
  if (name === "") return { calls: [], exact };
  /** The index after the name of each call, and true for a call that is sure. */
  const found = new Map<number, boolean>();
  const inner: InnerCommand[] = [];
  for (const command of scan.commands) {
    for (const word of command.names) {
      if (seen.has(base + word.from)) continue;
      seen.add(base + word.from);
      const raw = cmd.slice(word.from, word.to);
      const wrapperName = nameOf(word.text);
      // After a form that is not known, each name is a call already
      if (word.wildAt < 0 && word.to <= limit && isWrapper(wrapperName)) {
        inner.push(...innerCommands(cmd, wrapperName, word.to, limit));
      }
      const sure = (word.wildAt < 0 && nameOf(word.text) === name) || nameOf(raw) === name;
      if (!sure && !canBe(word, name)) continue;
      found.set(word.to, sure && word.to <= limit);
      if (!sure) exact = false;
    }
  }
  if (scan.unsureAt !== undefined) {
    for (const at of namesAfter(cmd, name, scan.unsureAt)) found.set(at, found.get(at) ?? false);
    for (const at of runTimeNamesAfter(cmd, scan.unsureAt)) found.set(at, found.get(at) ?? false);
  }
  let budget = FULL_TEXT;
  const calls = new Map([...found].sort(([a], [b]) => a - b).map(([at, sure]): [number, string[]] => {
    const { words, end } = wordsTo(cmd, at, sure || budget > 0 ? cmd.length : Math.min(cmd.length, at + SHORT_TEXT));
    if (!sure) budget -= end - at;
    return [at, words];
  }));
  // The texts come last: `scanCommand` keeps the tokens of one text only
  for (const { text, from, same, maybe } of inner) {
    if (depth >= MAX_WRAPPERS || reads.left < text.length) {
      exact = false;
      continue;
    }
    reads.left -= text.length;
    const result = readCalls(text, name, { depth: depth + 1, base: same ? base + from : 0, seen: same ? seen : new Set(), budget: reads });
    if (!result.exact || (maybe && result.calls.length > 0)) exact = false;
    for (const [i, call] of result.calls.entries()) {
      // The calls of a text of its own have places between two indexes, in their order
      const at = from + (same ? call.at : (i + 1) / (result.calls.length + 1));
      if (!calls.has(at)) calls.set(at, call.words);
    }
  }
  return { calls: sorted(calls), exact };
}

/**
 * The words of a call that is not sure can go to the end of the text. These calls share a count of characters, so the time of a long text stays
 * short. When the count is at its end, each later call gets the words of the next `SHORT_TEXT` characters.
 */
const FULL_TEXT = 1_000_000;
const SHORT_TEXT = 200;

/** The quotes and the escapes that can be in the middle of a name. */
const QUOTES = String.raw`(?:\\\n|\$?["']|\\)*`;

/** This function gives the end of each word after the index `from` that is the name of the program, also with quotes. */
function* namesAfter(cmd: string, name: string, from: number): Generator<number> {
  const letters = Array.from(name, (letter) => escapeRegExp(letter) + QUOTES).join("");
  const names = new RegExp(`(?<![\\w.-])${letters}(?:\\.exe${QUOTES})?(?![\\w.-])`, "gi");
  names.lastIndex = from;
  while (names.exec(cmd) !== null) yield names.lastIndex;
}

/**
 * This function gives the end of each word after the index `from` that bash changes at run time: a variable, a pattern, braces or a substitution.
 * After a form that is not known, each such word can be the name of a program. An assignment is no name.
 */
function* runTimeNamesAfter(cmd: string, from: number): Generator<number> {
  const words = /[`)]|(?:\\[\s\S]|[^\s;&|()<>`\\])+/g;
  words.lastIndex = from;
  let substitution = false;
  for (let match = words.exec(cmd); match !== null; match = words.exec(cmd)) {
    const word = match[0];
    const end = words.lastIndex;
    if (word === "`" || (word === ")" && substitution)) yield end;
    else if (word.endsWith("$") && cmd[end] === "(") substitution = true;
    else if (/[$*?[{]/.test(word) && !/^(?:\{|\[\[?|[A-Za-z_]\w*=[\s\S]*)$/.test(word)) yield end;
  }
}

/** This function tells if bash can make the name of the program from a word with an expansion. With no quotes, the first word that it makes can be each name. */
function canBe(word: CommandWord, name: string): boolean {
  if (word.wildAt < 0) return false;
  if (word.split) return true;
  const tail = word.text.slice(word.wildAt).toLowerCase();
  return /[\\/]/.test(tail) ? nameOf(tail) === name : name.endsWith(tail) || `${name}.exe`.endsWith(tail);
}

/** This function gives the program name of a word: its base name, in lower case, with no .exe. A leading backslash is no alias. */
function nameOf(word: string): string {
  return word.replace(/^\\/, "").split(/[\\/]/).pop()!.toLowerCase().replace(/\.exe$/, "");
}

/** This function estimates the process starts of a bash command from its text. A value that is not a string gives 0. */
export function estimateStarts(cmd: unknown): StartEstimate {
  if (typeof cmd !== "string") return { starts: 0, programs: 0, forks: 0, exact: true };
  const scan = scanCommand(cmd);
  const limit = scan.unsureAt ?? cmd.length;
  let programs = 0;
  let pipeForks = 0;
  for (const { names, pipe } of scan.commands) {
    // The output of a substitution alone is no program of the text. The word after it is one.
    const first = names.find((word) => word.solid || word.expands);
    if (first === undefined || first.from >= limit) continue;
    // A call of a function of the command starts no program.
    if (first.wildAt < 0 && (BASH_BUILTINS.has(nameOf(first.text)) || scan.functions.has(first.text))) {
      if (pipe.stages > 1) pipeForks++;
    } else programs++;
  }
  const after = startsAfter(cmd.slice(limit));
  programs += after.programs;
  const forks = scan.forks.filter((at) => at < limit).length + pipeForks + after.forks;
  return { starts: 2 * programs + forks, programs, forks, exact: scan.unsureAt === undefined };
}

/** This function counts the starts of a text after a form that is not known. Each part between two operators is a command, and each bracket is a fork. */
function startsAfter(text: string): { readonly programs: number; readonly forks: number } {
  let programs = 0;
  let forks = 0;
  let ticks = 0;
  const parts = text.replace(/[<>]&|&>/g, "> ").split(/(\|\||&&|[;&|\n()`])/);
  for (let i = 0; i < parts.length; i += 2) {
    const count = programsOf(parts[i]!);
    programs += count;
    const next = parts[i + 1];
    if (count === 0 && (parts[i - 1] === "|" || next === "|")) forks++;
    if (/(?:^|\s)coproc\s/.test(parts[i]!)) forks++;
    if (next === "(" || next === "&" || (next === "`" && ticks++ % 2 === 0)) forks++;
  }
  return { programs, forks };
}

/** This function counts the programs in a text with no operator. A lead word in its middle starts one more command. */
function programsOf(part: string): number {
  let count = 0;
  let start = true;
  const words = part.split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    if (LEAD_WORDS.has(word)) start = true;
    else if (!start || word === "" || /^[A-Za-z_]\w*=/.test(word)) continue;
    else if (word === "function") i++;
    else {
      start = false;
      if (!BASH_BUILTINS.has(nameOf(word))) count++;
    }
  }
  return count;
}
