import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BASH_BUILTINS, commandWords, estimateStarts, maskHeredocs, maskQuotes, programCalls } from "./estimate.js";

/** The words of the first call of `program` in a command. The caller finds the call in the masked text. */
const wordsOf = (cmd: string, program: string): string[] => {
  const raw = maskHeredocs(cmd);
  const masked = maskQuotes(raw);
  return commandWords(raw, masked, masked.indexOf(program) + program.length);
};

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
    expect(maskQuotes("a # b | c\nd#e")).toBe("a        \nd#e");
  });

  it("keeps the length of the command, so an index of the masked text is an index of the command", () => {
    const text = fc.array(fc.constantFrom("a", " ", "\n", "'", '"', "\\", "#", "$(", ")", "`", "|", "&&"), { maxLength: 40 }).map((parts) => parts.join(""));
    fc.assert(
      fc.property(text, (cmd) => {
        const masked = maskQuotes(cmd);
        expect(masked).toHaveLength(cmd.length);
        // The mask changes a character to a space only.
        for (let i = 0; i < cmd.length; i++) expect([" ", cmd[i]]).toContain(masked[i]);
      }),
      { seed: 1227, numRuns: 500 },
    );
  });

  it.each([
    // The words end at an operator, at the end of a line and at the end of a substitution.
    ["git log -3 | head", ["log", "-3"]],
    ["git log; ls", ["log"]],
    ["git log && ls", ["log"]],
    ["git log\nls -a", ["log"]],
    ["echo $(git log -3) x", ["log", "-3"]],
    ["echo `git log` x", ["log"]],
    ["git", []],
    // An operator in quotes is text, and the quotes go away, also in the middle of a word.
    ["git commit -m 'a; b | c' -q", ["commit", "-m", "a; b | c", "-q"]],
    ['git commit --message="a b"', ["commit", "--message=a b"]],
    ['git commit -m "it\'s" \'say "x"\'', ["commit", "-m", "it's", 'say "x"']],
    ["git commit -m ''", ["commit", "-m", ""]],
    // A backslash stays, and the next character starts no quote and ends no word.
    ['git add a\\ b C:\\x \\"c "d \\" e"', ["add", "a\\ b", "C:\\x", '\\"c', 'd \\" e']],
    // The call after a comment and the one after a here-document have their own words.
    ["# git a | b\ngit log # c", ["log"]],
    ["cat <<'E'\ngit a\nE\ngit log", ["log"]],
    // A comment ends the words. A "#" in a word or in quotes does not.
    ["git log a#b '#c' # d", ["log", "a#b", "#c"]],
    // A backslash before a line end joins the two lines, also inside a word.
    ["git log \\\n -3 ab\\\ncd\nls", ["log", "-3", "abcd"]],
    // A redirection is no operator.
    ["git log 2>&1 &>f >|g -3 & ls", ["log", "2>&1", "&>f", ">|g", "-3"]],
    // The quotes of a substitution inside double quotes are text of the word. A call inside such a substitution has its own quotes.
    ['git commit -m "x $(a "b c") y" -q', ["commit", "-m", 'x $(a "b c") y', "-q"]],
    ['echo "$(git log "a b" \'c;d\') y"', ["log", "a b", "c;d"]],
    // A substitution among the words is text of its word, so the words after it stay.
    ["git push $(echo origin) --force; ls", ["push", "$(echo origin)", "--force"]],
    ["git log -$((1+2)) --oneline", ["log", "-$((1+2))", "--oneline"]],
    ["git diff <(a | b) >(c; d) --stat", ["diff", "<(a | b)", ">(c; d)", "--stat"]],
    ["git push `echo a | b` --force", ["push", "`echo a | b`", "--force"]],
    ["git push x$(a $(b) \")\" ')' `c )` \\))y -f", ["push", "x$(a $(b) \")\" ')' `c )` \\))y", "-f"]],
    ['git push "$(a ")" (b) \')\') (" -f', ["push", "$(a \")\" (b) ')') (", "-f"]],
    // A call inside a substitution can have one too.
    ['echo "$(git log $(a) -3) y"', ["log", "$(a)", "-3"]],
    ['echo "`git log $(a) -3` y"', ["log", "$(a)", "-3"]],
    ["echo \\` `a`; git log `b c` -3", ["log", "`b c`", "-3"]],
    // Single quotes keep a backslash before a line end.
    ["git log 'a\\\nb' \"c\\\nd\"", ["log", "a\\\nb", "cd"]],
    // A quote or a substitution with no end takes the rest.
    ["git log 'a b", ["log", "a b"]],
    ["git log $(a b", ["log", "$(a b"]],
  ])("gives the words of the call in %j", (cmd, want) => {
    expect(wordsOf(cmd, "git")).toEqual(want);
  });

  it.each([
    ["git log -3 | head; git push $(echo origin) --force", [["log", "-3"], ["push", "$(echo origin)", "--force"]]],
    // A path, .exe, an assignment, a lead word and a redirection do not hide a call.
    ["X=1 /usr/bin/git a; if ! GIT.EXE b; then 2>f git c; fi; > f git d", [["a"], ["b"], ["c"], ["d"]]],
    // A call inside a substitution or a subshell is a call.
    ['echo "$(git a) `git b`"; (git c)', [["a"], ["b"], ["c"]]],
    ["x=$(a) git log", [["log"]]],
    // Two joined lines are one command.
    ["ls \\\n git a", []],
    ["git a \\\n git b", [["a", "git", "b"]]],
    // An argument, a longer name, a quoted text and a here-document are no call.
    ["echo git a; gitk b; echo 'x; git c' # ; git d", []],
    ["cat <<E\ngit a\nE", []],
    ["", []],
  ])("gives each call of git in %j", (cmd, want) => {
    expect(programCalls(cmd, "git")).toEqual(want);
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
