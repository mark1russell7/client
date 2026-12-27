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
 * This entry has no Node built-in and registers nothing. It reads text, and it starts no program.
 */

/** The bash builtins and keywords: a command with one of these names starts no program. */
export const BASH_BUILTINS: ReadonlySet<string> = new Set([
  ".", ":", "[", "[[", "]]", "alias", "bg", "bind", "break", "builtin", "caller", "case", "cd", "command", "compgen", "complete",
  "compopt", "continue", "declare", "dirs", "disown", "do", "done", "echo", "elif", "else", "enable", "esac", "eval", "exec",
  "exit", "export", "false", "fc", "fg", "fi", "for", "function", "getopts", "hash", "help", "history", "if", "in", "jobs",
  "kill", "let", "local", "logout", "mapfile", "popd", "printf", "pushd", "pwd", "read", "readarray", "readonly", "return",
  "select", "set", "shift", "shopt", "source", "suspend", "test", "then", "time", "times", "trap", "true", "type", "typeset",
  "ulimit", "umask", "unalias", "unset", "until", "wait", "while", "{", "}", "!",
]);

/** The words that can come before the name of a command in a simple command. */
const LEAD_WORDS: ReadonlySet<string> = new Set(["!", "{", "then", "do", "else", "elif", "if", "while", "until", "time"]);

/** The estimate of a command: the starts, the programs that are not builtins, and the forks of builtins only. */
export interface StartEstimate {
  readonly starts: number;
  readonly programs: number;
  readonly forks: number;
}

/**
 * This function blanks the body of each here-document, so that its lines do not read as commands. The lines stay, as empty
 * lines. The body ends at the line that is the same as the tag, with or without leading tabs.
 */
export function maskHeredocs(cmd: string): string {
  const lines = cmd.split("\n");
  const out: string[] = [];
  const tags: string[] = [];
  for (const line of lines) {
    if (tags.length > 0) {
      if (line.replace(/^\t+/, "").trimEnd() === tags[0]) tags.shift();
      out.push("");
      continue;
    }
    out.push(line);
    for (const m of line.matchAll(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/g)) if (!line.slice(Math.max(0, m.index - 1), m.index).includes("<")) tags.push(m[2]!);
  }
  return out.join("\n");
}

/**
 * This function masks the quoted text of a command. Single-quoted text becomes spaces. Double-quoted text keeps its $( ) and
 * backtick parts, because bash runs them, and loses the rest. A backslash escapes the next character outside single quotes.
 * A comment becomes spaces. The result has the length of the command, so an index of one is an index of the other (`commandWords`).
 */
export function maskQuotes(cmd: string): string {
  let out = "";
  let mode: "plain" | "single" | "double" = "plain";
  let depth = 0; // the $( ) depth inside a double-quoted text
  let ticks = false; // inside the backticks of a double-quoted text
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i]!;
    if (mode === "single") {
      if (c === "'") mode = "plain";
      out += c === "\n" ? "\n" : " ";
      continue;
    }
    if (c === "\\" && i + 1 < cmd.length) {
      out += mode === "double" && depth === 0 && !ticks ? "  " : c + cmd[i + 1]!;
      i++;
      continue;
    }
    if (mode === "double") {
      if (c === "$" && cmd[i + 1] === "(") { depth++; out += "$("; i++; continue; }
      if (depth > 0) { if (c === ")") depth--; out += c; continue; }
      if (c === "`") ticks = !ticks;
      if (c === "`" || ticks) { out += c; continue; }
      if (c === '"') mode = "plain";
      out += c === "\n" ? "\n" : " ";
      continue;
    }
    if (c === "'") { mode = "single"; out += " "; continue; }
    if (c === '"') { mode = "double"; out += " "; continue; }
    if (c === "#" && (i === 0 || /\s/.test(cmd[i - 1]!))) {
      out += " ";
      while (i + 1 < cmd.length && cmd[i + 1] !== "\n") { i++; out += " "; }
      continue;
    }
    out += c;
  }
  return out;
}

/**
 * This function gives the words of a command call from the index `start`, the end of the name of its program.
 * `raw` is the text of `maskHeredocs`, and `masked` is the text of `maskQuotes` for it. A guard finds the program in `masked`.
 * - The words end at an operator, a line end, a comment, or the end of the substitution that holds the call. An operator in quotes is text.
 * - The quotes of a word go away, also in the middle of a word. A quote or a substitution with no end takes the rest of the text.
 * - A substitution among the words is text of its word, with its spaces, quotes and operators: `$(a b)`, `<(a | b)` or backticks.
 * - A backslash stays, and the next character starts no quote and ends no word. A backslash before a line end joins the two lines.
 */
export function commandWords(raw: string, masked: string, start: number): string[] {
  // With an odd count of backticks before the call, the call is inside them, and the next one ends its words.
  const inTicks = (masked.slice(0, start).replace(/\\[\s\S]/g, "").match(/`/g) ?? []).length % 2 === 1;
  const words: string[] = [];
  let word: string | undefined;
  for (let i = start; i < raw.length; i++) {
    const c = raw[i]!;
    if (c === "\\" && i + 1 < raw.length) {
      const pair = joinLines(raw.slice(i, i + 2));
      if (pair !== "") word = (word ?? "") + pair;
      i++;
    } else if (c === "'" || c === '"' || c === "(" || (c === "`" && !inTicks)) {
      const end = groupEnd(raw, i);
      const text = c === "'" || c === '"' ? raw.slice(i + 1, end) : raw.slice(i, end + 1);
      word = (word ?? "") + (c === "'" ? text : joinLines(text));
      i = end;
    } else if (isWordsEnd(raw, i) || (c === "#" && word === undefined)) {
      break;
    } else if (/\s/.test(c)) {
      if (word !== undefined) words.push(word);
      word = undefined;
    } else word = (word ?? "") + c;
  }
  return word === undefined ? words : [...words, word];
}

/** This function removes each backslash that is before a line end, with the line end. Each other escaped character stays. */
function joinLines(text: string): string {
  return text.replace(/\\[\s\S]/g, (pair) => (pair === "\\\n" ? "" : pair));
}

/** This function gives the index of the end of the quote, the bracket or the backtick at `from`. With no end, it gives the length of the text. */
function groupEnd(raw: string, from: number): number {
  const ends: string[] = [];
  for (let i = from; i < raw.length; i++) {
    const c = raw[i]!;
    const top = ends.at(-1);
    if (c === "\\" && top !== "'") i++;
    else if (c === top) {
      ends.pop();
      if (ends.length === 0) return i;
    } else if (top === "'") continue;
    else if (c === "(" && (top !== '"' || raw[i - 1] === "$")) ends.push(")");
    else if (c === '"' || c === "`" || (c === "'" && top !== '"')) ends.push(c);
  }
  return raw.length;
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
 * The name of the program is a base name. A path before it, a lead word, an assignment and `.exe` do not hide a call.
 * - A name that is an argument, is in quotes or is in a here-document is no call. So `"git" log` is no call of `git`.
 * - The name after the end of a substitution reads as a call, because `x=$(a) git log` is one. A guard then sees too many calls, not too few.
 */
export function programCalls(cmd: string, program: string): string[][] {
  const raw = maskHeredocs(cmd);
  const masked = maskQuotes(raw);
  const name = nameOf(program);
  const calls: string[][] = [];
  // Two joined lines are one command. The length stays.
  for (const part of masked.replace(/\\[\s\S]/g, (pair) => (pair === "\\\n" ? "  " : pair)).matchAll(/[^;&|\n()`]+/g)) {
    const words = [...part[0].matchAll(/\S+/g)];
    const word = words[programIndex(words.map((match) => match[0]))];
    if (word !== undefined && nameOf(word[0]) === name) calls.push(commandWords(raw, masked, part.index + word.index + word[0].length));
  }
  return calls;
}

/** This function gives the index of the program in the words of a simple command, after the assignments, the lead words and the redirections. */
function programIndex(words: readonly string[]): number {
  let k = 0;
  while (k < words.length) {
    const w = words[k]!;
    if (/^[A-Za-z_][A-Za-z0-9_]*(\[[^\]]*\])?\+?=/.test(w) || LEAD_WORDS.has(w)) k++;
    // The word `function` goes with the name of the function. The body comes after it.
    else if (w === "function" || /^\d*[<>]+$/.test(w)) k += 2;
    else if (/^\d*[<>]/.test(w)) k++;
    else break;
  }
  return k;
}

/** This function gives the program name of a word: its base name, in lower case, with no .exe. A leading backslash is no alias. */
function nameOf(word: string): string {
  return word.replace(/^\\/, "").split(/[\\/]/).pop()!.toLowerCase().replace(/\.exe$/, "");
}

/** This function estimates the process starts of a bash command from its text. A value that is not a string gives 0. */
export function estimateStarts(cmd: unknown): StartEstimate {
  if (typeof cmd !== "string") return { starts: 0, programs: 0, forks: 0 };
  const masked = maskQuotes(maskHeredocs(cmd))
    // Arithmetic starts no process.
    .replace(/\$?\(\([^()]*\)\)/g, " ")
    // Redirections with & or | are no operators: 2>&1, >&2, &>file, >|file.
    .replace(/\d*>&\d*-?|&>>?|>\|/g, " > ")
    // The & of |& starts no background job.
    .replace(/\|&/g, "|");
  const subs = (masked.match(/\$\(|<\(|>\(/g) ?? []).length + Math.floor((masked.match(/`/g) ?? []).length / 2);
  // A ( ) subshell, but not the () of a function definition.
  const subshells = (masked.match(/(^|[;&|\s])\((?!\s*\))/g) ?? []).length;
  // A single & (not part of &&) runs a background job.
  const background = (masked.match(/(^|[^&])&(?!&)/g) ?? []).length;
  // A call of a function of the command starts no program.
  const functions = new Set<string>();
  for (const m of masked.matchAll(/(?:^|[\s;&|{])(?:function\s+([A-Za-z_][\w-]*)|([A-Za-z_][\w-]*)\s*\(\s*\))/g)) functions.add((m[1] ?? m[2])!);
  let programs = 0;
  let pipeForks = 0;
  for (const list of masked.split(/&&|\|\||;;?|\n|&|[()`]|\$\(|[<>]\(/)) {
    const stages = list.split("|");
    for (const stage of stages) {
      const words = stage.trim().split(/\s+/).filter((w) => w !== "");
      const first = words[programIndex(words)];
      if (first === undefined || first === "}" || first.startsWith(")")) continue;
      if (BASH_BUILTINS.has(nameOf(first)) || functions.has(first)) {
        if (stages.length > 1) pipeForks++;
      } else programs++;
    }
  }
  const forks = subs + subshells + background + pipeForks;
  return { starts: 2 * programs + forks, programs, forks };
}
