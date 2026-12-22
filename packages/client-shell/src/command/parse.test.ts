/**
 * The reader of a command line gives the words that `sh` gives, or no words.
 *
 * The oracle is the real `sh` of the host: a function `p` prints the count of its arguments and each
 * argument with a mark after it. One `sh` process answers for many lines, so the test starts few programs.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { execProgramSync } from "./exec.js";
import { readCommandLine, type CommandLineReason } from "./parse.js";

/** This function gives the reason of a line with no read, or undefined. */
const reasonOf = (line: string): CommandLineReason | undefined => {
  const result = readCommandLine(line);
  return result.read ? undefined : result.reason;
};

/** This function gives the words that `sh` gives for each line, where each command starts with the word `p`. */
function wordsOfSh(shell: string, lines: readonly string[]): string[][][] {
  // The end mark of a line has a control character that no generated line has
  const script = ["p() { printf '%s\\002' \"$#\" \"$@\"; printf '\\003'; }", ...lines.flatMap((line) => [line, "printf '\\004'"])].join("\n");
  // In the folder `/`, a glob that the reader let through gives other words: `/tmp` is there
  const printed = String(execProgramSync(shell, ["-c", script], { cwd: "/" }));
  return printed
    .split("\u0004")
    .slice(0, -1)
    .map((ofLine) =>
      ofLine
        .split("\u0003")
        .slice(0, -1)
        .map((ofCommand) => {
          const [count, ...words] = ofCommand.split("\u0002").slice(0, -1);
          expect(words).toHaveLength(Number(count));
          return words;
        }),
    );
}

describe("readCommandLine", () => {
  it.each<[string, string[][]]>([
    ["tsc -b", [["tsc", "-b"]]],
    ["  tsc\t-b  ", [["tsc", "-b"]]],
    ["tsc -b && node dist/bin.js", [["tsc", "-b"], ["node", "dist/bin.js"]]],
    ["a&&b", [["a"], ["b"]]],
    ["node 'my script.js' \"a b\"", [["node", "my script.js", "a b"]]],
    ["echo a'b c'\"d e\"f\\ g", [["echo", "ab cd ef g"]]],
    ["echo '' \"\"", [["echo", "", ""]]],
    ["echo '$HOME `x` * \\'", [["echo", "$HOME `x` * \\"]]],
    ['echo "\\$HOME \\` \\" \\\\ \\n"', [["echo", '$HOME ` " \\ \\n']]],
    ["echo \\$HOME \\* \\&\\& \\'", [["echo", "$HOME", "*", "&&", "'"]]],
    ["echo 'a && b' a#b 'c\nd'", [["echo", "a && b", "a#b", "c\nd"]]],
    ["env A=1 --x=y if", [["env", "A=1", "--x=y", "if"]]],
    ["'if' x && \\time y", [["if", "x"], ["time", "y"]]],
    ["'' x", [["", "x"]]],
    ["echo é 😀 ,:%@^]!", [["echo", "é", "😀", ",:%@^]!"]]],
  ])("reads %j", (line, commands) => {
    expect(readCommandLine(line)).toEqual({ read: true, commands });
  });

  it.each<[string, CommandLineReason, number]>([
    ["echo $HOME", "expansion", 5],
    ['echo "a $HOME"', "expansion", 8],
    ["echo `date`", "expansion", 5],
    ['echo "`date`"', "expansion", 6],
    ["ls ~/x", "expansion", 3],
    ["echo {a,b}", "expansion", 5],
    ["ls *.ts", "glob", 3],
    ["ls a?", "glob", 4],
    ["[ -f x ]", "glob", 0],
    ["a | b", "operator", 2],
    ["a || b", "operator", 2],
    ["a ; b", "operator", 2],
    ["a & b", "operator", 2],
    ["a &", "operator", 2],
    ["a &&& b", "operator", 4],
    ["(a)", "operator", 0],
    ["a > b", "redirect", 2],
    ["a 2>&1", "redirect", 3],
    ["a < b", "redirect", 2],
    ["A=1 b", "assignment", 0],
    ["a && B='x y' c", "assignment", 5],
    ["if a", "reserved-word", 0],
    ["a && ! b", "reserved-word", 5],
    ["time a", "reserved-word", 0],
    ["a # b", "comment", 2],
    ["a\nb", "line-end", 1],
    ["a 'b", "open-quote", 2],
    ['a "b', "open-quote", 2],
    ['a "b\\', "open-quote", 2],
    ["a \\", "escape", 2],
    ["a \\\nb", "escape", 2],
    ['a "b\\\nc"', "escape", 4],
    ["", "empty-command", 0],
    ["  ", "empty-command", 2],
    ["&& a", "empty-command", 0],
    ["a &&", "empty-command", 4],
    ["a && && b", "empty-command", 5],
    ["a 'b\u0000'", "character", 4],
    ["a\r", "character", 1],
    ["a \ud800", "character", 2],
  ])("gives no read for %j", (line, reason, at) => {
    expect(readCommandLine(line)).toEqual({ read: false, reason, at, message: expect.stringMatching(/^[A-Z].*\.$/) });
  });

  it("puts no part of the line in the message", () => {
    const messages = ["s3cr3t $A", "a 's3cr3t", "s3cr3t=1 a", "a s3cr3t* b"].map((line) => JSON.stringify(readCommandLine(line)));
    for (const message of messages) expect(message).not.toContain("s3cr3t");
  });

  it("gives no read for each character that a shell can read in another way, when it is outside quotes", () => {
    for (const character of "$`~{}*?[|;()<>\n") expect(reasonOf(`a b${character}c`), character).toBeDefined();
  });
});

/** The parts of a generated line: each form that the reader knows, and each form that it must refuse. */
const PART = fc.oneof(
  { weight: 6, arbitrary: fc.constantFrom("a", "b", "tmp", "é", "😀", "-x", "--k=v", "a:b", "%", "]", "^", "!", "@", "+", ",", ".", "/") },
  { weight: 4, arbitrary: fc.constantFrom("'", '"', "\\", " ", "\t") },
  { weight: 3, arbitrary: fc.constantFrom("'a b'", '"a b"', '"\\$"', '"\\a"', "\\ ", "\\\\", "''", '""', "'#'", "\\'", '\\"') },
  { weight: 2, arbitrary: fc.constantFrom(" && p ", "&&p ", "&&", "&") },
  { weight: 1, arbitrary: fc.constantFrom("$", "$HOME", "`", "*", "?", "[a-z]", "{a,b}", "~", "#", "\n", "=") },
);

/** A line where each command that the generator makes starts with the printing function `p`. */
const LINE = fc.array(PART, { maxLength: 14 }).map((parts) => `p ${parts.join("")}`);

describe.skipIf(process.platform === "win32")("readCommandLine against a real shell", () => {
  it.each(["/bin/sh", "bash"])("gives the words of %s for each line that it reads", (shell) => {
    if (shell === "bash" && process.platform !== "linux") return;
    let read = 0;
    let refused = 0;
    fc.assert(
      fc.property(fc.array(LINE, { minLength: 60, maxLength: 60 }), (lines) => {
        const known: string[] = [];
        const expected: string[][][] = [];
        for (const line of lines) {
          const result = readCommandLine(line);
          // A line that starts another word than `p` is a program of the host: the oracle must not start it
          if (!result.read || !result.commands.every((words) => words[0] === "p")) {
            refused++;
            continue;
          }
          read++;
          known.push(line);
          expected.push(result.commands.map((words) => words.slice(1)));
        }
        expect(wordsOfSh(shell, known)).toEqual(expected);
      }),
      { numRuns: 20 },
    );
    // The property says something only if both kinds of line come often
    expect(read).toBeGreaterThan(100);
    expect(refused).toBeGreaterThan(100);
  });
});
