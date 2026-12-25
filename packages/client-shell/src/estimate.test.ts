import { describe, expect, it } from "vitest";
import { BASH_BUILTINS, estimateStarts, maskHeredocs, maskQuotes } from "./estimate.js";

describe("estimateStarts", () => {
  it.each([
    ["git status", 2],
    ["cd x && echo hi", 0],
    ["a | b | c", 6],
    ["echo $(git rev-parse HEAD)", 3],
    ["echo 'a | b; c'", 0],
    ['echo "$(date) x"', 3],
    ["for f in *.ts; do wc -l $f; done", 2],
    ["X=1 node a.ts", 2],
    ["grep a f 2>&1 | head -3", 4],
    ["echo a | read b", 2],
    ["# a | b\ntrue", 0],
    ["echo $((1 + 2))", 0],
    ["cat <<'EOF'\nx | y | z\nEOF\n", 2],
    ["node a.ts >&2", 2],
    ["sleep 1 &", 3],
    ["git log >| f", 2],
    ["( cd a && make )", 3],
    ["f() { :; }; f", 0],
    ["`git x`", 3],
    ["C:/tools/node.exe a.ts", 2],
  ])("%j starts %i", (cmd, want) => {
    expect(estimateStarts(cmd).starts).toBe(want);
  });

  // Each part of the estimate alone: the programs, and the forks of bash with no program.
  it.each([
    // A built-in of bash starts no program. In a pipeline it needs a fork.
    ["cd a; export X=1; [ -f x ]; printf x; true", 0, 0],
    ["echo a | grep a", 1, 1],
    ["git log | while read -r l; do echo $l; done", 1, 1],
    // A built-in name is a name, not a part of one.
    ["echoes x", 1, 0],
    // Each stage of a pipeline is a program, also with |&.
    ["a | b |& c", 3, 0],
    ["a |& read b", 1, 1],
    ["a || b && c; d", 4, 0],
    // A substitution is one fork, in each of its forms and also inside another one.
    ["x $(a $(b))", 3, 2],
    ["diff <(a) <(b)", 3, 2],
    ["tee >(a)", 2, 1],
    ['echo "$(a | b)" "`c`"', 3, 2],
    // Quoted text is no command.
    ['echo "a | b; c && d"', 0, 0],
    ["git commit -m 'a; b | c'", 1, 0],
    ['git commit -m "it\'s a | b"', 1, 0],
    ['echo "a \\" | b" ', 0, 0],
    // A lead word, an assignment and a redirection come before the program.
    ["if ! a; then b; else c; fi", 3, 0],
    ["X[1]+=2 > out 2>err a b", 1, 0],
    ["X=1", 0, 0],
    ["X[1]+=2", 0, 0],
    ["function g { a; }; g; g", 1, 0],
    ["\\GIT.EXE status", 1, 0],
  ])("%j starts %i programs and %i forks", (cmd, programs, forks) => {
    expect(estimateStarts(cmd)).toEqual({ starts: 2 * programs + forks, programs, forks });
  });

  it("masks quoted text and comments, and keeps each new line", () => {
    expect(maskQuotes("a 'b|c' d")).toBe("a       d");
    expect(maskQuotes("a 'b\nc' d")).toBe("a   \n   d");
    expect(maskQuotes('a "b\nc" d')).toBe("a   \n   d");
    // A substitution inside double quotes runs, so its text stays. Inside single quotes it is text.
    expect(maskQuotes('"x $(a "b" $(c)) y"')).toBe('   $(a "b" $(c))   ');
    expect(maskQuotes("'$(a)'")).toBe("      ");
    expect(maskQuotes('"x `a` y"')).toBe("   `a`   ");
    expect(maskQuotes('"`a \\"b` c"')).toBe(' `a \\"b`   ');
    // A backslash keeps the next character out of the scan.
    expect(maskQuotes('a\\"b|c')).toBe('a\\"b|c');
    expect(maskQuotes('"a\\"|b" c')).toBe("        c");
    expect(maskQuotes('"$(a \\" b)"')).toBe(' $(a \\" b) ');
    // A comment starts at the start of a word only.
    expect(maskQuotes("a # b | c\nd#e")).toBe("a  \nd#e");
  });

  it("starts no program for a command of a builtin alone", () => {
    for (const name of BASH_BUILTINS) expect([name, estimateStarts(`${name} x`).programs]).toEqual([name, ["!", "{", "do", "elif", "else", "if", "then", "time", "until", "while"].includes(name) ? 1 : 0]);
  });

  it("gives 0 for a value that is not a string", () => {
    expect(estimateStarts(undefined)).toEqual({ starts: 0, programs: 0, forks: 0 });
  });

  it("blanks a here-document body and keeps its lines", () => {
    // A here-string has no body. Two here-documents of one line have their bodies in sequence.
    expect(maskHeredocs("cat <<<EOF\nls")).toBe("cat <<<EOF\nls");
    expect(maskHeredocs("cat <<A <<'B'\n1\nA\n2\nB\nls")).toBe("cat <<A <<'B'\n\n\n\n\nls");
    expect(maskHeredocs("cat <<-EOF\n\ta | b\n\tEOF\nls")).toBe("cat <<-EOF\n\n\nls");
  });
});
