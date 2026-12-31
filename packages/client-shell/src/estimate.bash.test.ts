/**
 * The readers of `estimate.ts` against the real `bash` of the host.
 *
 * Each generated text calls probes only. A probe is a function that writes its own name to a file in a temporary folder.
 * The `PATH` holds an empty folder, so a text can start no program of the host. One `bash` process runs all the texts of
 * a test.
 * The texts come from a seed. Set `COMMAND_TEXT_SEED` to use another one.
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { random, type Random } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { execProgramSync } from "./command/exec.js";
import { maskHeredocs, maskQuotes, programCalls, readProgramCalls } from "./estimate.js";

const SEED = process.env["COMMAND_TEXT_SEED"] || "command-text-1";
const PROBES = ["p0", "p1", "p2", "p3"] as const;
/** The counts of one text: the starts of each probe, and the starts with the flag `--f` among the words. */
const COUNTED = PROBES.flatMap((probe) => [probe, `${probe}--f`]);
type Counts = Readonly<Record<string, number>>;

const DRIVER = `
cd "$1/work" || exit 1
trap '' PIPE
PATH="$1/bin"
FUNCNEST=20
T=p2
${PROBES.map((probe) => `${probe}() { builtin echo ${probe} >> "$LOG"; local a; for a; do [[ $a != --f ]] || { builtin echo ${probe}--f >> "$LOG"; break; }; done; }`).join("\n")}
for (( n = 0; n < $2; n++ )); do
  LOG="../log/$n"
  ( . "../text/$n"; wait ) < /dev/null > /dev/null 2> "../error/$n"
done
exit 0
`;

/**
 * The result of one text: the count of the starts of each probe, and true when bash wrote an error message.
 * A write to a pipe with no reader is no error here. The driver ignores its signal, so the commands after it run.
 */
interface Run {
  readonly ran: Counts;
  readonly error: boolean;
}

/** This function runs each text with bash. */
function startsOfBash(texts: readonly string[]): Run[] {
  const folder = mkdtempSync(join(tmpdir(), "command-text-"));
  try {
    for (const name of ["bin", "work", "text", "log", "error"]) mkdirSync(join(folder, name));
    for (const [n, text] of texts.entries()) writeFileSync(join(folder, "text", String(n)), text);
    execProgramSync("bash", ["--norc", "-c", DRIVER, "driver", folder, String(texts.length)], { timeout: 100_000, stdio: "ignore" });
    return texts.map((_, n) => {
      const file = join(folder, "log", String(n));
      return {
        ran: countOf(existsSync(file) ? readFileSync(file, "utf8").split("\n") : []),
        error: /(?<!write )error|unexpected/.test(readFileSync(join(folder, "error", String(n)), "utf8")),
      };
    });
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

function countOf(names: readonly string[]): Counts {
  return Object.fromEntries(COUNTED.map((counted) => [counted, names.filter((name) => name === counted).length]));
}

const callsIn = (text: string): Counts =>
  Object.fromEntries(
    PROBES.flatMap((probe) => {
      const calls = programCalls(text, probe);
      return [[probe, calls.length], [`${probe}--f`, calls.filter((words) => words.includes("--f")).length]];
    }),
  );
const seenIn = (text: string): Counts => countOf(maskQuotes(maskHeredocs(text)).match(/\bp\d\b/g) ?? []);
const tooFew = (seen: Counts, ran: Counts, counted: readonly string[] = COUNTED): boolean => counted.some((name) => seen[name]! < ran[name]!);

/** This function gives the shortest texts of a list of faults, for a short message. */
const shortest = <T extends { readonly text: string }>(faults: readonly T[]): T[] => faults.toSorted((a, b) => a.text.length - b.text.length).slice(0, 5);

/** The texts of a quote, a comment or a body that look like commands. They hold no character that ends a quote. */
const FAKES = ["a; p0", "x <<E", "| p1 #", "( p2", "p3) ;;", "<<-'E' {", "b\np0 c", "esac", "&& p1 &"] as const;

/** The forms that a generator leaves out: names with quotes, and the forms that can run a command many times after a change of the text. */
interface Without {
  readonly quotedNames?: boolean;
  /** The names that bash makes at run time, and a quote in a parameter in double quotes. */
  readonly unsure?: boolean;
  readonly repeats?: boolean;
}

/** A generator of commands that bash runs from the first to the last. Each probe of a command starts one time. */
class Commands {
  /** True after a here-document in a `$( )`. Bash 5.2 can then drop a command after a `;` of the substitution. */
  drops = false;
  private inside = 0;
  private tags = 0;
  private readonly r: Random;
  private readonly without: Without;

  constructor(r: Random, without: Without = {}) {
    this.r = r;
    this.without = without;
  }

  text(): string {
    return this.list(this.r.below(4));
  }

  private list(depth: number): string {
    return Array.from({ length: this.r.int(1, 3) }, () => this.statement(depth)).join("");
  }

  private substitution(depth: number): string {
    this.inside++;
    const text = `$(${this.list(depth)})`;
    this.inside--;
    return text;
  }

  /** A statement with its end. */
  private statement(depth: number): string {
    if (this.r.chance(0.25)) return this.document(depth);
    const command = this.command(depth);
    return command + this.r.pick(["\n", "; ", ";", " & ", "\n\n", ` # ${this.r.pick(["it's", 'a "', "x <<E", "`", "$(", "p1 )"])}\n`, ";# don't\n", " \\\n ;"]);
  }

  private probe(): string {
    const name = this.r.pick(PROBES);
    if (this.without.quotedNames) return name;
    // Braces are not here: in backticks in double quotes, bash runs the whole substitution one time for each part of them.
    if (!this.without.unsure && this.r.chance(0.2)) return this.r.pick(["$T", '"$T"', "${T}", "$(echo p1)", "`echo p3`", '"${T%2}"3']);
    return this.r.pick([name, name, name, `'${name}'`, `"${name}"`, `${name[0]}""${name[1]}`, `\\${name}`, `p\\\n${name[1]}`, `$'${name}'`]);
  }

  private argument(depth: number): string {
    const fake = this.r.pick(FAKES);
    const forms: (() => string)[] = [
      () => "a",
      () => "p2",
      () => "a#b",
      () => `'${fake} "'`,
      () => `"${fake} it's"`,
      () => `$'it\\'s ${fake}'`,
      () => `$"${fake}"`,
      () => `a\\'b\\"\\;\\#`,
      () => "$((1 << 2))",
      () => '"$(( (1 << 2) + 1 ))"',
      () => "${u:-'}' a}",
      () => '"${u:-a b}"',
      () => "$$",
    ];
    if (!this.without.unsure) forms.push(() => `"\${u:-it's}"`, () => `"\${u:-'a b'}"`, () => `"\${u#'"'}"`);
    if (depth > 0) {
      const inner = (): string => this.substitution(depth - 1);
      const ticks = (): string => `\`${this.list(depth - 1).replace(/[\\`$]/g, "\\$&")}\``;
      const nested = [inner, () => `"a ${inner()} '"`, ticks, () => `"${ticks()}"`, () => `\${u:-${inner()}}`, () => `"\${u:-"${inner()}"}"`, () => `$(( 1 + $(${this.probe()} > f; echo 1) ))`];
      forms.push(...nested, ...nested);
    }
    return this.r.pick(forms)();
  }

  private command(depth: number): string {
    const forms: (() => string)[] = [
      () => this.probe(),
      () => `${this.probe()} ${this.argument(depth)}`,
      () => `${this.probe()} ${this.argument(depth)} ${this.flag()} ${this.argument(0)}`,
      () => `${this.probe()} ${this.argument(depth)} ${this.argument(0)}`,
      () => `echo ${this.argument(depth)}`,
      () => `x=${this.argument(depth)} ${this.probe()} b`,
      () => `2>&1 ${this.probe()} >| f`,
      () => "(( y = 1 << 2 ))",
      () => "z[1 << 2]=3",
      () => `${this.probe()} <<< ${this.argument(0)}`,
      () => "[[ a < b && ab =~ ^(a|b) ]]",
      () => `x=(a ${this.argument(0)} $(${this.probe()})\n'${this.r.pick(FAKES)}' p1)`,
    ];
    if (depth > 0) {
      const inner = (): string => this.list(depth - 1);
      const nested = [
        () => `( ${inner()})`,
        () => `{ ${inner()}}`,
        () => `{ ! { ${this.command(depth - 1)}; }; }`,
        () => `if :; then ${inner()}fi`,
        () => `if (:) then ${inner()}fi`,
        () => `case a in b|c) ;; (a) ${inner()}\n;; esac`,
        () => `case a in a) ${inner()}esac`,
        () => `${this.command(depth - 1)} | ${this.command(depth - 1)}`,
        () => `: && ${this.command(depth - 1)}`,
      ];
      forms.push(...nested);
      if (!this.without.repeats) forms.push(() => `for v in p1; do ${inner()}done`, () => `{ f${depth}() { ${inner()}}; f${depth}; }`);
    }
    return this.r.pick(forms)();
  }

  /** A flag of a probe, also directly before a redirection. */
  private flag(): string {
    return this.r.pick(["--f", '"--f"', "'--f'", "--f>f", "--f 2>&1", "--f<<<a", "--f&>f"]);
  }

  /** A command with one or two here-documents, and their bodies. */
  private document(depth: number): string {
    if (this.inside > 0) this.drops = true;
    const documents = Array.from({ length: this.r.int(1, 2) }, () => {
      const tag = this.r.pick(["E", "END-", "E.F", "_x"]) + String(this.tags++);
      const strip = this.r.chance(0.3);
      const quoted = this.r.chance(0.5);
      const word = quoted ? this.r.pick([`'${tag}'`, `"${tag}"`, `\\${tag}`, `E''${tag.slice(1)}`].slice(0, tag.startsWith("E") ? 4 : 3)) : tag;
      const lines = Array.from({ length: this.r.int(0, 3) }, () => {
        if (quoted) return this.r.pick(["p0 a", "$(p1)", "`p2`", "it's", "$(", ` ${tag}`]);
        const plain = ["p0 a", "it's \"", "\\$(p1)", "\\`p2\\`", "a \\", `x${tag}`, "# $x", "$((1 << 2))", `a $(: # \\\n) p0\n${this.probe()} 'b\\\n'c)`, "a `p\\\n1`"];
        return depth > 0 && this.r.chance(0.5) ? `a ${this.substitution(depth - 1)} '` : this.r.pick(plain);
      });
      // A backslash at the end of the last line joins it with the end word.
      if (lines.at(-1)?.endsWith("\\")) lines.push("p1");
      return { word: `<<${strip ? "-" : ""}${this.r.pick(["", " "])}${word}`, body: `${lines.map((line) => `${line}\n`).join("")}${strip ? "\t" : ""}${tag}\n` };
    });
    const after = this.r.pick(["", " a", " 'x'", " # it's", ` ; ${this.probe()}`, ` | ${this.probe()}`]);
    return `${this.probe()} ${documents.map(({ word }) => word).join(" ")}${after}\n${documents.map(({ body }) => body).join("")}`;
  }
}

/** The parts of a text with no grammar. Most of the texts have a syntax error, and bash runs the lines before it. */
const PARTS = [
  ..."'\"`\\#!$;&|() \n\t{}".split(""),
  ...["p0 ", "p1 ", "p2 ", "p3 ", "\np0 ", "\np1 ", "\np2 ", "; p3 ", "\n", "\n", " ", " "],
  ...["$(", ")", "((", "))", "$((", "$[", "${u:-", "${", "}", "$'", '$"', "\\\n", "&&", "||", "|&", ";;"],
  ...["<<E", "<<-E", "<<'E'", "<< \\E", "<<''", "<<", "<\\\n<E", "\nE\n", "\n\tE\n", "\nE", "E", "<<<", "<(", ">(", ">f ", "2>&1 ", "&>f "],
  ...["case x in ", "x) ", "(x) ", " esac ", " esac\n", "[[ ", " ]] ", " =~ ", "x=(", "x=", "x[", "]", "a", "1", "@(", "$x ", '"$@" '],
  ...["echo ", ": ", "if :; then ", "; fi ", "then ", "for x in a; do ", "; done ", "do ", "{ ", "; } ", "! ", "time ", "time -p ", "coproc ", "coproc N ", "function g ", "g() ", "$T ", "\n$T ", "; $T "],
] as const;

describe.skipIf(process.platform !== "linux")("the readers of a command text against bash", () => {
  it("count each program that starts, and no other one, in the forms that they know", { timeout: 120_000 }, () => {
    const commands = Array.from({ length: 1500 }, (_, n) => new Commands(random(`${SEED}/commands/${n}`), { unsure: n % 3 > 0 }));
    const texts = commands.map((one) => one.text());
    const runs = startsOfBash(texts);
    const rows = texts.map((text, n) => ({ text, ...runs[n]!, calls: callsIn(text), exact: PROBES.every((probe) => readProgramCalls(text, probe).exact) }));
    expect(shortest(rows.filter((row) => tooFew(row.calls, row.ran)))).toEqual([]);
    // For a text that is exact, the count is the count of bash. After an error, bash does not run the rest of a text.
    const exact = rows.filter((row, n) => row.exact && !row.error && !commands[n]!.drops);
    expect(shortest(exact.filter((row) => tooFew(row.ran, row.calls, PROBES)))).toEqual([]);
    // The test says something only if most of the texts are exact, and if the probes start often.
    expect(exact.length).toBeGreaterThan(500);
    expect(rows.filter((row) => PROBES.some((probe) => row.ran[probe]! > 0)).length).toBeGreaterThan(1200);
    expect(rows.filter((row) => PROBES.some((probe) => row.ran[`${probe}--f`]! > 0)).length).toBeGreaterThan(200);
  });

  it("count each program that starts in a text with no grammar", { timeout: 120_000 }, () => {
    const texts = Array.from({ length: 3000 }, (_, n) => {
      const r = random(`${SEED}/parts/${n}`);
      const some = (max: number): string => Array.from({ length: r.int(1, max) }, () => r.pick(PARTS)).join("");
      if (n % 3 === 0) return Array.from({ length: r.int(1, 5) }, () => some(4)).join("\np0 \n");
      // A text of the grammar, with one change at one place.
      const text = new Commands(r, { repeats: true, quotedNames: n % 3 === 1, unsure: n % 3 === 1 }).text();
      const at = r.below(text.length + 1);
      return text.slice(0, at) + some(3) + text.slice(at + r.below(3));
    });
    const runs = startsOfBash(texts);
    const rows = texts.map((text, n) => ({ text, ...runs[n]!, calls: callsIn(text), seen: seenIn(text) }));
    expect(shortest(rows.filter((row) => tooFew(row.calls, row.ran, PROBES)))).toEqual([]);
    // The masks of a guard show each of these names too, when the text has each name in one piece, with no quotes and no variable.
    const plain = rows.filter((row, n) => n % 3 !== 2 && !/(?<![\w-])p(?!\d)|\$T/.test(row.text));
    expect(shortest(plain.filter((row) => tooFew(row.seen, row.ran, PROBES)))).toEqual([]);
    expect(plain.length).toBeGreaterThan(1500);
    expect(rows.filter((row) => PROBES.some((probe) => row.ran[probe]! > 0)).length).toBeGreaterThan(1000);
  });
});
