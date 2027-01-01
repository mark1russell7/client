/**
 * The programs and builtins that start the program in their arguments: `sudo -u me git push` starts `git`. A guard that looks for
 * `git` must see this call. The reader of `estimate.ts` uses this table. It reads text, and it starts no program.
 */

/** The arguments of one wrapper before the program that it starts. */
interface Wrapper {
  /** The options that take their value from the next word. */
  readonly values: ReadonlySet<string>;
  /** The options with which the wrapper starts no program: `command -v git` only looks for it. */
  readonly stops: ReadonlySet<string>;
  /** The options whose value is a text of a shell: `flock x.lock -c 'git push'`. */
  readonly texts: ReadonlySet<string>;
  /** The count of the words before the program that are no options: the time of `timeout`. */
  readonly positional: number;
}

const set = (text: string): ReadonlySet<string> => new Set(text.split(" ").filter((each) => each !== ""));

const wrapper = (values = "", positional = 0, stops = "", texts = ""): Wrapper => ({ values: set(values), positional, stops: set(stops), texts: set(texts) });

// An option with an optional value, for example `--max-lines[=N]` of `xargs`, takes no word, so it is not here
const WRAPPERS: ReadonlyMap<string, Wrapper> = new Map([
  ["builtin", wrapper()],
  ["chrt", wrapper("-T -P -D --sched-runtime --sched-period --sched-deadline", 1, "-p -m --pid --max")],
  ["command", wrapper("", 0, "-v -V")],
  ["doas", wrapper("-a -C -u")],
  ["env", wrapper("-a --argv0 -u --unset -C --chdir", 0, "", "-S --split-string")],
  ["exec", wrapper("-a")],
  ["flock", wrapper("-w --wait --timeout -E --conflict-exit-code", 1, "", "-c --command")],
  ["ionice", wrapper("-c --class -n --classdata", 0, "-p -P -u --pid --pgid --uid")],
  ["nice", wrapper("-n --adjustment")],
  ["nohup", wrapper()],
  ["setsid", wrapper()],
  ["stdbuf", wrapper("-i --input -o --output -e --error")],
  // The words after the options are the user and the parameters of the shell, so only the text of `-c` is a command
  ["su", wrapper("-g --group -G --supp-group -s --shell -w --whitelist-environment", Number.POSITIVE_INFINITY, "", "-c --command --session-command")],
  ["sudo", wrapper("-a -C -D -g -h -p -R -r -T -t -U -u --auth-type --close-from --chdir --group --host --prompt --chroot --role --command-timeout --type --other-user --user", 0, "-e -l -v --edit --list --validate")],
  ["taskset", wrapper("", 1, "-p --pid")],
  ["time", wrapper("-f --format -o --output")],
  ["timeout", wrapper("-k --kill-after -s --signal", 1)],
  ["xargs", wrapper("-a --arg-file -d --delimiter -E -I -L -n --max-args -P --max-procs --process-slot-var -s --max-chars")],
]);

/** The shells. With `-c`, the first word after the options is a text of commands. */
const SHELLS: ReadonlySet<string> = set("ash bash dash ksh mksh sh zsh");
const SHELL_VALUES: ReadonlySet<string> = set("-o +o -O +O --rcfile --init-file");

/** What a wrapper starts: the program at the word of an index, or the commands of a text. */
export type Wrapped =
  | { readonly kind: "program"; readonly word: number }
  /** The text is the words from `word` to before `to`, without the first `cut` characters: the option of `-S'git push'`. */
  | { readonly kind: "text"; readonly word: number; readonly to: number; readonly cut: number };

const REDIRECTION = /^(?:\d+|\{\w+\})?(?:<<<|<<-?|<>|>>|>\||<&|>&|&>>?|<|>)/;
const ASSIGNMENT = /^[A-Za-z_]\w*=/;

/** This function tells if a word starts with an expansion with no quotes. Bash makes no word, one word or many words of it. */
export const isOpenExpansion = (raw: string): boolean => /^(?:\$(?!['"])|`)/.test(raw);

/** This function tells if the words of a call of this program can name one more program. */
export const isWrapper = (name: string): boolean => WRAPPERS.has(name) || SHELLS.has(name) || name === "eval";

/**
 * This function gives what the wrapper `name` starts with these words, or undefined when it starts nothing that the text names.
 * @param words The words after the name, as bash gives them to the program.
 * @param raws The same words as they are in the text, with their quotes. A redirection has no quote before its sign: `'>log git push'` is an argument.
 * @param empty True when each word that starts with an expansion with no quotes, for example `$OPTS`, counts as no word and as options that are complete.
 */
export function wrappedBy(name: string, words: readonly string[], raws: readonly string[], empty = false): Wrapped | undefined {
  const program = (word: number): Wrapped | undefined => (word < words.length ? { kind: "program", word } : undefined);
  const text = (word: number, cut = 0, to = words.length): Wrapped | undefined => (word < words.length ? { kind: "text", word, to, cut } : undefined);
  // `eval > f git a` has the redirection in its text, and the read of the text finds the call
  if (name === "eval") return text(words[0] === "--" ? 1 : 0);
  const shell = SHELLS.has(name);
  const { values, stops, texts, positional } = shell ? { values: SHELL_VALUES, stops: set(""), texts: set(""), positional: 0 } : WRAPPERS.get(name)!;
  let commands = false;
  let skips = positional;
  let options = true;
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const raw = raws[i]!.trimEnd();
    const redirection = REDIRECTION.exec(raw)?.[0];
    if (redirection !== undefined) {
      // The target of `> file` is the next word
      if (redirection === raw) i++;
    } else if (empty && isOpenExpansion(raw)) {
      continue;
    } else if (options && word === "--") {
      options = false;
    } else if (options && /^[-+]./.test(word) && !(word.startsWith("+") && !shell)) {
      // The letters of `-nu me` are options, and the value of the last one is the next word or the rest of this one
      const long = word.startsWith("--");
      const names = long ? [word.replace(/=[\s\S]*$/, "")] : Array.from(word.slice(1), (letter) => word[0]! + letter);
      for (const [at, option] of names.entries()) {
        if (stops.has(option)) return undefined;
        if (shell && option === "-c") commands = true;
        if (shell && !long) {
          // A shell takes the value of `-o` from the next word, and the other letters of `-oe pipefail` are options
          if (values.has(option)) i++;
          continue;
        }
        const joined = long ? (word.includes("=") ? word.slice(option.length + 1) : "") : word.slice(at + 2);
        // `env -S` joins its text with the words after it. The text of `-c` is one word.
        const to = (place: number): number => (name === "env" ? words.length : place + 1);
        if (texts.has(option)) return joined === "" ? text(i + 1, 0, to(i + 1)) : text(i, word.length - joined.length, to(i));
        if (!values.has(option)) continue;
        if (joined === "") i++;
        break;
      }
    } else if (word === "-" || (!shell && ASSIGNMENT.test(word))) {
      continue;
    } else if (shell) {
      // The words after the text are the parameters of the text, not commands
      return commands ? text(i, 0, i + 1) : undefined;
    } else if (skips > 0) {
      skips--;
    } else {
      return program(i);
    }
  }
  return undefined;
}
