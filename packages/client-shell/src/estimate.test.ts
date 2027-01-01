import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { BASH_BUILTINS, commandWords, estimateStarts, maskHeredocs, maskQuotes, programCalls, readCommandText, readProgramCalls } from "./estimate.js";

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
    expect(estimateStarts(cmd)).toEqual({ starts: 2 * programs + forks, programs, forks, exact: true });
  });

  it("masks quoted text and comments, and keeps each new line", () => {
    expect(maskQuotes("a 'b|c' d")).toBe("a       d");
    expect(maskQuotes("a 'b\nc' d")).toBe("a   \n   d");
    expect(maskQuotes('a "b\nc" d')).toBe("a   \n   d");
    // A substitution inside double quotes runs, so its text stays. Inside single quotes it is text.
    expect(maskQuotes('"x $(a "b" $(c)) y"')).toBe("   $(a     $(c))   ");
    expect(maskQuotes("'$(a)'")).toBe("      ");
    expect(maskQuotes('"x `a` y"')).toBe("   `a`   ");
    // The backticks hold a quote with no end. After it, the text stays.
    expect(maskQuotes('"`a \\"b` c"')).toBe(' `a \\"b` c"');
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
    ["git push x$(a $(b) \")\" ')' `c` \\))y -f", ["push", "x$(a $(b) \")\" ')' `c` \\))y", "-f"]],
    ['git push "$(a ")"; (b) \')\') (" -f', ["push", "$(a \")\"; (b) ')') (", "-f"]],
    // After a form that is not known, the words of a bracket come one more time.
    ['git push "$(a ")" (b)) (" -f', ["push", '$(a ")" (b)) (', "-f", "$", "a", "b"]],
    // A call inside a substitution can have one too.
    ['echo "$(git log $(a) -3) y"', ["log", "$(a)", "-3"]],
    ['echo "`git log $(a) -3` y"', ["log", "$(a)", "-3"]],
    ["echo \\` `a`; git log `b c` -3", ["log", "`b c`", "-3"]],
    // Single quotes keep a backslash before a line end.
    ["git log 'a\\\nb' \"c\\\nd\"", ["log", "a\\\nb", "cd"]],
    // A quote or a substitution with no end takes the rest.
    ["git log 'a b", ["log", "a b", "a", "b"]],
    ["git log $(a b", ["log", "$(a b", "$", "a", "b"]],
    // A redirection ends the word before it, but the number of a file goes with it.
    ["git push --force>log a>&2 3>f 2>&1", ["push", "--force", ">log", "a", ">&2", "3>f", "2>&1"]],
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
    // In the body of a here-document, a joined line continues the comment or the quote of a substitution.
    ["cat <<E\n$(: # \\\n) git a\ngit 'b\\\nc' $'d\\\ne')\nE\ngit f", [["bc", "de"], ["f"]]],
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
    expect(estimateStarts(undefined)).toEqual({ starts: 0, programs: 0, forks: 0, exact: true });
  });

  it("blanks a here-document body and keeps its lines", () => {
    // A here-string has no body. Two here-documents of one line have their bodies in sequence.
    expect(maskHeredocs("cat <<<EOF\nls")).toBe("cat <<<EOF\nls");
    expect(maskHeredocs("cat <<A <<'B'\n1\nA\n2\nB\nls")).toBe("cat <<A <<'B'\n \nA\n \nB\nls");
    expect(maskHeredocs("cat <<-EOF\n\ta | b\n\tEOF\nls")).toBe("cat <<-EOF\n      \n\tEOF\nls");
  });
});

describe("a form that hides no call", () => {
  /** The calls of git in a text that has the call `git b` in its last line. */
  const LAST = "\ngit b";

  it.each([
    // Two less-than signs that start no here-document.
    "grep -n '<<EOF' f",
    'grep -n "<<EOF" f',
    "ls # writes with <<EOF",
    "echo $((1 << n))",
    "(( x = 1 <<n ))",
    "x[1 << n]=2",
    "cat <<< EOF",
    // The end word of a here-document can have each character, and quotes in it.
    "cat <<END-1\na\nEND-1",
    "cat <<E.F\na\nE.F",
    "cat <<'A B'\ngit a\nA B",
    'cat <<E"O"F\n$(git a)\nEOF',
    "cat <<\\E\n$(git a)\nE",
    "cat <<A <<-'B' # it's\ngit a\nA\ngit a\n\tB",
    "cat <<E\na \\\nE\ngit a\nE",
    "x=$(cat <<E\nit's )\nE\n)",
    // Quotes, and a comment directly after an operator.
    "echo $'it\\'s'",
    "echo $'\\''",
    'echo $"a; git a"',
    "echo a;# don't",
    "(# don't\n:)",
    "echo \"$(echo ')' \"it's )\")\"",
    "echo \"`echo \\\"it's\\\"`\"",
    // A bracket that closes no substitution.
    "echo $(case x in a) ls;; (b) ls;; esac)",
    "[[ a < b && ab =~ ^(a|b) ]]",
    "x=(a # don't\n'b)' )",
  ])("sees the call after %j, and no other one", (text) => {
    expect(readProgramCalls(text + LAST, "git")).toEqual({ calls: [["b"]], exact: true });
    expect(readCommandText(text + LAST)).toMatchObject({ exact: true, masked: expect.stringMatching(/\ngit b$/) });
    expect(maskQuotes(text + LAST).match(/\bgit\b/g)).toHaveLength(1);
  });

  it.each<[string, string[][]]>([
    // Bash runs the substitutions of a body whose end word has no quotes.
    ["cat <<E\n$(git a)\n`git b`\n\\$(git c)\n${x:-$(git d)}\nE", [["a"], ["b"], ["d"]]],
    ["cat <<'E'\n$(git a)\nE", []],
    // A name in quotes is a name.
    [`"git" a; 'git' b; g""it c; $'\\x67it' d; "/usr/bin/git" e`, [["a"], ["b"], ["c"], ["d"], ["e"]]],
    // The other forms of a start.
    ["function f { git a; }; g() { git b; }", [["a"], ["b"]]],
    ["time -p git a; coproc git b; coproc N { git c; }; if (:) then git d; fi; for v do git e; done", [["a"], ["b"], ["c"], ["d"], ["e"]]],
    ["{fd}>f git a; 2>&1 git b; <(git c) d", [["a"], ["b"], ["c"]]],
    ["git -m $'a\\tb\\u0041\\101\\cA\\q' \"c $'d'\"", [["-m", "a\tbAA\x01\\q", "c $'d'"]]],
    ["git ${x:-a b} $[1 + 2] c", [["${x:-a b}", "$[1 + 2]", "c"]]],
  ])("gives the calls of git in %j", (text, calls) => {
    expect(readProgramCalls(text, "git")).toEqual({ calls, exact: true });
  });

  it.each<[string, string[][]]>([
    // A name that bash makes at run time can be the program, and so can the word after a name that goes away.
    ["$TOOL a", [["a"]]],
    ["$SUDO git a", [["git", "a"], ["a"]]],
    ['"$@" git a', [["git", "a"], ["a"]]],
    ["gi? a", [["a"]]],
    ["{git,a} b", [["b"]]],
    ['"$BIN"it a', [["a"]]],
    // A form with no end, or a form that the tokenizer does not know. Each name after it counts.
    ["echo 'a\ngit b", [["b"]]],
    ["cat <<E\ngit b", [["b"]]],
    ["echo 'a\n\"git\" b", [["b"]]],
    ["echo $((ls); git b)", [["b"]]],
    ["ls @(a|b)\ngit b", [["b"]]],
    ["echo ${ git b; }", [["b"]]],
    ["echo )\ngit b", [["b"]]],
    // A name that bash makes at run time, after such a form.
    [`echo "\${x:-it's}"; $TOOL b`, [["b"]]],
    [`echo "\${x:-it's}"; gi? b; {git,a} c; $(echo git) d; \`echo git\` e`, [["b"], ["c"], ["d"], ["e"]]],
    // An expansion with no quotes can make many words: the first one can be each program.
    ["$DIR/run.sh b", [["b"]]],
  ])("counts a call that it is not sure of in %j", (text, calls) => {
    const read = readProgramCalls(text, "git");
    expect(read.exact).toBe(false);
    for (const call of calls) expect(read.calls.map((words) => words.slice(0, call.length))).toContainEqual(call);
  });

  it("does not count a name that cannot be the program", () => {
    expect(readProgramCalls('"$DIR"/build.sh a; "$DIR/gitk" b; ./*.sh c', "git")).toEqual({ calls: [], exact: true });
  });

  it.each(["/", "bin/", ".exe"])("gives no call of a program with the empty base name %j", (program) => {
    expect(readProgramCalls("echo 'a", program)).toEqual({ calls: [], exact: false });
  });

  it.each([
    `git commit -m "\${MSG:-don't}" --f`,
    `echo "\${x:-it's}"; git push 'a b' --f`,
    `git push "\${x#'"'}" 'a b' --f`,
    `git push "\${x:-'"'}" 'a b' --f`,
    `echo "\${x:-'"'}"; git push "a b" --f`,
  ])("gives each flag of a call after a form that it does not know: %j", (text) => {
    const { calls, exact } = readProgramCalls(text, "git");
    expect(exact).toBe(false);
    expect(calls.some((words) => words.includes("--f"))).toBe(true);
    const { raw, masked } = readCommandText(text);
    expect(commandWords(raw, masked, masked.indexOf("git") + 3)).toContain("--f");
  });

  it.each([
    ["git push \\--force", ["push", "--force"]],
    ["git push --fo\\rce", ["push", "--force"]],
    ["git push -u\\f \\-n", ["push", "-uf", "-n"]],
    ["git log --output=C:\\a\\b C:\\c", ["log", "--output=C:\\a\\b", "C:\\c"]],
    ["git log a\\-b", ["log", "a\\-b"]],
  ])("gives the name of a flag as bash reads it, and keeps a path: %j", (text, words) => {
    expect(wordsOf(text, "git")).toEqual(words);
    expect(programCalls(text, "git")).toEqual([words]);
  });

  it("counts the fork of a coprocess", () => {
    expect(estimateStarts("coproc { read x; }")).toEqual({ starts: 1, programs: 0, forks: 1, exact: true });
    expect(estimateStarts("echo 'a\ncoproc { read x; }").forks).toBeGreaterThan(0);
  });

  it("gives each call after a form that it does not know, also in a long command", () => {
    const { calls } = readProgramCalls(`echo "\${x:-it's}" ${"git a ".repeat(300)}`, "git");
    expect(calls.filter((words) => words[0] === "a")).toHaveLength(300);
  });

  it.each([
    [": it's; echo a | read b; echo a | read b", 4],
    [": it's; function f { git a; }", 2],
    [": it's; for v do git a; done", 2],
    [": it's; (echo a) & x=`echo b`; x=$(echo c); { echo a; } | read b", 6],
  ])("counts no less than the starts of %j", (text, starts) => {
    const read = estimateStarts(text);
    expect(read.exact).toBe(false);
    expect(read.starts).toBeGreaterThanOrEqual(starts);
  });

  it("hides no text after a form that it does not know", () => {
    expect(readCommandText("echo 'a' 'b\ngit c # d")).toEqual({ raw: "echo 'a' 'b\ngit c # d", masked: "echo     'b\ngit c # d", exact: false });
    expect(readCommandText("cat <<E\ngit c")).toEqual({ raw: "cat <<E\ngit c", masked: "cat <<E\ngit c", exact: false });
    expect(estimateStarts("cat <<E\ngit c\n[ d ]")).toEqual({ starts: 4, programs: 2, forks: 0, exact: false });
  });

  it("gives the same mask for a command and for its text of `maskHeredocs`, with the length of the command", () => {
    const parts = ["a", " ", "\n", "'", '"', "\\", "#", "$(", ")", "`", "|", "<<E", "<<'E'", "\nE\n", "<<-E", "\n\tE\n", "$((", "))", "${x"];
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...parts), { maxLength: 30 }), (chosen) => {
        const cmd = chosen.join("");
        const { raw, masked, exact } = readCommandText(cmd);
        expect([raw.length, masked.length]).toEqual([cmd.length, cmd.length]);
        if (exact) expect(maskQuotes(raw)).toBe(masked);
      }),
      { seed: 1227, numRuns: 2000 },
    );
  });

  // The time grows with the length of the text and not faster. The mutation lane runs the code with a counter at each branch, and there this test
  // needs more than the 5 seconds of the default.
  it("reads a deep text and a long text to the end", () => {
    const long = ["$(", "(", "((", "$((", "`", '"$(', "${x:-", "case a in b) ", "<<E ", "git ", "git;", "a=", "'", "{ ", "[[ ", "x=(", "\\", "<<E\n", "$'", "$x ", "$x;", "git ' ", "git $("].map((part) => part.repeat(20_000 / part.length));
    for (const text of long) {
      const read = readProgramCalls(`${text}\ngit b`, "git");
      expect(read.calls.length, text.slice(0, 10)).toBeGreaterThan(0);
      estimateStarts(text);
      maskQuotes(maskHeredocs(text));
    }
  }, 60_000);
});

describe("a program that a wrapper starts", () => {
  // Each read of a nested command costs its characters, so the count of the characters is the work. A clock would depend on the load of the computer
  it.each([["sudo", "sudo a $(", ")"], ["sh -c", 'sh -c "$(', ')"']])("has a limit for the work of many %s in substitutions", (_name, open, close) => {
    for (const depth of [18, 60, 2_000]) {
      const text = `${open.repeat(depth)}git a${close.repeat(depth)}`;
      const calls = readProgramCalls(text, "git").calls;
      expect(calls.length, String(depth)).toBeLessThanOrEqual(150_000);
      expect(readProgramCalls(`git b; ${text}`, "git").calls[0]).toEqual(["b"]);
    }
  });

  it("gives a program in a substitution of a wrapper one time", () => {
    expect(readProgramCalls("sudo a $(sudo b $(sudo git x))", "git")).toEqual({ calls: [["x"]], exact: true });
  });

  it.each<[string, string[][]]>([
    ["env git a; exec git b; nohup git c; command git d", [["a"], ["b"], ["c"], ["d"]]],
    // The options of the wrapper, their values, an assignment and a redirection come before the program.
    ["sudo -nu me -g x git a", [["a"]]],
    ["sudo --user=me -- git a", [["a"]]],
    ["env -i -u HOME X=1 git a", [["a"]]],
    ["timeout -k 5 --signal KILL 10 git a", [["a"]]],
    ["nice -n 5 2>f git a; ionice -c3 git b; stdbuf -oL git c; setsid > f git d", [["a"], ["b"], ["c"], ["d"]]],
    ["flock -w 3 x.lock git a; flock x.lock -c 'git b'", [["a"], ["b"]]],
    ["ls | xargs -n 1 -I {} git add {}", [["add", "{}"]]],
    // An option with an optional value takes no word, and the long names have the rule of the short ones.
    ["ls | xargs --max-lines git a; ls | xargs --max-lines=2 git b", [["a"], ["b"]]],
    ["env -a x git a; env --argv0 x git b; flock --wait 3 x.lock git c; chrt -d --sched-runtime 5 --sched-period 9 0 git d", [["a"], ["b"], ["c"], ["d"]]],
    ["chrt --pid 10 git; chrt --max git", []],
    // A sign of a redirection in quotes is a part of an argument.
    ["sh -c '>log git a'; bash -c '2>/dev/null git b --force'; eval '>f git c'", [["a"], ["b", "--force"], ["c"]]],
    ['sh -c ">log git a" 2>f; sh > f -c "git b"; sudo >"a b" git c; sudo > "a b" git d', [["a"], ["b"], ["c"], ["d"]]],
    // A shell takes the value of `-o` from the next word.
    ["bash -oe pipefail -c 'git a'; bash -oec pipefail 'git b'; bash -eo pipefail -c 'git c'", [["a"], ["b"], ["c"]]],
    ["su me -c 'git a'; su -c 'git b' me; su - me --command='git c'; su -s /bin/sh me -c 'git d' x", [["a"], ["b"], ["c"], ["d"]]],
    ["su git; su me git", []],
    // A wrapper in a wrapper.
    ["sudo env X=1 timeout 5 git a 'b c'", [["a", "b c"]]],
    // The text of a shell and of `eval` is a command.
    ["bash -c 'git a; ls | git b'", [["a"], ["b"]]],
    ['sh -ec "git commit -m \\"a b\\"" name git', [["commit", "-m", "a b"]]],
    ["bash -O extglob -lc $'git a\\ngit b'", [["a"], ["b"]]],
    ["eval git a; eval 'git b' -f", [["a"], ["b", "-f"]]],
    ["env -S 'git a' b; env -S'git c'", [["a", "b"], ["c"]]],
    ["sudo sh -c \"env git a\" && git b", [["a"], ["b"]]],
    // A substitution in the words of a wrapper is one call.
    ["sudo ls $(git a)", [["a"]]],
  ])("gives the calls of git in %j", (text, calls) => {
    expect(readProgramCalls(text, "git")).toEqual({ calls, exact: true });
  });

  it.each([
    "command -v git",
    "command -V git",
    "sudo -l git",
    "ionice -p 12 git",
    "sudo -u git ls",
    "timeout git ls",
    "flock git ls",
    "env git=1 ls",
    "bash x.sh git",
    "bash -c 'ls' git",
    "echo sudo git",
    "exec > git",
    "sudo",
    "eval",
    "sh -c",
  ])("gives no call for %j", (text) => {
    expect(readProgramCalls(text, "git")).toEqual({ calls: [], exact: true });
  });

  it("gives the call of the wrapper too, when a guard looks for the wrapper", () => {
    expect(programCalls("sudo env git a", "env")).toEqual([["git", "a"]]);
  });

  it.each(["env $TOOL a", 'sh -c "$TOOL a"', "sudo 'git' \"$X\"; eval \"git a 'b\""])("is not sure of a run-time name or a text with no end in %j", (text) => {
    const { calls, exact } = readProgramCalls(text, "git");
    expect(calls.length).toBeGreaterThan(0);
    expect(exact).toBe(false);
  });

  it.each<[string, string[]]>([
    ["timeout $OPTS 5 git a", ["a"]],
    ["flock $(opts) x.lock git a", ["a"]],
    ["bash $FLAGS -c 'git a'", ["a"]],
    ["sudo $OPTS git a", ["a"]],
  ])("finds the call after an expansion that can have no words or many words in %j, and it is not sure", (text, call) => {
    const { calls, exact } = readProgramCalls(text, "git");
    expect(calls).toContainEqual(call);
    expect(exact).toBe(false);
  });

  it.each(['eval "$COMMAND"', 'eval "$(ssh-agent -s)"', 'sh -c "$COMMAND"'])("reads %j as a possible call of each program, and it is not sure", (text) => {
    expect(readProgramCalls(text, "git")).toEqual({ calls: [[]], exact: false });
  });

  it("is sure of a wrapper whose expansion is the value that it needs", () => {
    expect(readProgramCalls('timeout $TIME git a; timeout "$TIME" git b; env X=1 git $ARGS', "git")).toEqual({ calls: [["a"], ["b"], ["$ARGS"]], exact: true });
  });

  it("tells that it stops after 8 wrappers", () => {
    expect(readProgramCalls(`${"sudo ".repeat(8)}git a`, "git")).toEqual({ calls: [["a"]], exact: true });
    expect(readProgramCalls(`${"sudo ".repeat(9)}git a`, "git")).toEqual({ calls: [], exact: false });
  });

  it("gives each call of a long text with many wrappers one time", () => {
    const text = "sudo -u me env X=1 git push a; sh -c 'git log'\n".repeat(2000);
    expect(readProgramCalls(text, "git").calls).toHaveLength(4000);
  });
});
