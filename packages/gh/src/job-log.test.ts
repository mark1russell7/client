/**
 * The reader of a job log: the stamps, the echo of the scripts, the groups and the step spans.
 */
import { describe, expect, it } from "vitest";
import { firstOutput, jobLogErrors, jobLogGroups, jobLogLines, jobLogSteps, outputLines, stampOf, logLineText } from "./job-log.js";

const LOG = [
  "\uFEFF2026-12-01T10:00:00.0000000Z Current runner version: '2.0.0'",
  "2026-12-01T10:00:01.0000000Z ##[group]Runner Image",
  "2026-12-01T10:00:01.0000000Z Image: ubuntu-24.04",
  "2026-12-01T10:00:01.0000000Z ##[endgroup]",
  "2026-12-01T10:00:02.0000000Z ##[group]Run if exists; then",
  "2026-12-01T10:00:02.0000000Z \u001b[36;1mif exists; then\u001b[0m",
  '2026-12-01T10:00:02.0000000Z \u001b[36;1m  echo "The tag exists: no second version."\u001b[0m',
  "2026-12-01T10:00:02.0000000Z shell: /usr/bin/bash -e {0}",
  "2026-12-01T10:00:02.0000000Z ##[endgroup]",
  "2026-12-01T10:00:07.5000000Z   \u001b[32mPushed\u001b[39m registry/app",
  "2026-12-01T10:00:08.0000000Z Post job cleanup.",
  "2026-12-01T10:00:09.0000000Z Cleaning up orphan processes",
  "",
].join("\r\n");

describe("the lines of a job log", () => {
  it("have the stamp of GitHub and the text with no color code, and keep their spaces", () => {
    const lines = jobLogLines(LOG);
    expect(lines).toHaveLength(12);
    expect(lines[0]).toEqual({ index: 0, at: "2026-12-01T10:00:00.0000000Z", text: "Current runner version: '2.0.0'" });
    expect(lines[9]).toEqual({ index: 9, at: "2026-12-01T10:00:07.5000000Z", text: "  Pushed registry/app" });
    expect(stampOf("no stamp")).toBeNull();
    expect(stampOf("text 2026-12-01T10:00:00Z")).toBeNull();
    expect(logLineText("2026-12-01T10:00:00Z")).toBe("");
    expect(jobLogLines("")).toEqual([]);
    expect(jobLogLines("a\n\nb").map((line) => line.text)).toEqual(["a", "", "b"]);
  });
});

describe("the text of a line", () => {
  it("has no byte order mark, also when the first line has no time", () => {
    expect(jobLogLines("\uFEFFfirst\nsecond").map((line) => line.text)).toEqual(["first", "second"]);
    expect(jobLogGroups(jobLogLines("\uFEFF##[group]a\n##[endgroup]"))).toHaveLength(1);
  });

  it.each([
    ["a color", "\u001b[38;5;208ma\u001b[0m"],
    ["a clear of the line and a move of the cursor", "\u001b[2K\u001b[1Aa\u001b[?25h"],
    ["a link", "\u001b]8;;https://example.com\u001b\\a\u001b]8;;\u0007"],
    ["a character set and a reset", "\u001b(Ba\u001bc"],
  ])("has no control sequence of a terminal: %s", (_, text) => {
    expect(logLineText(`2026-12-01T10:00:00Z ${text}`)).toBe("a");
  });

  it("finds an error line behind a control sequence", () => {
    expect(jobLogErrors(jobLogLines("\u001b[2K##[error]no disk space"))).toMatchObject([{ text: "no disk space", marked: true }]);
  });
});

describe("the echo of a run step", () => {
  it("is not output: the text of a command that did not run is not found", () => {
    const lines = jobLogLines(LOG);
    expect(firstOutput(lines, /exists/)).toBeNull();
    expect(firstOutput(lines, /Pushed (\S+)/)).toMatchObject({ line: { index: 9 }, match: { 1: "registry/app" } });
    expect(outputLines(lines).map((line) => line.index)).toEqual([0, 1, 2, 3, 9, 10, 11]);
  });

  it("stays output when the log has no end of the group", () => {
    const lines = jobLogLines("##[group]Run x\nError: boom");
    expect(outputLines(lines)).toEqual(lines);
    expect(firstOutput(lines, /boom/)?.line.index).toBe(1);
  });

  it("does not depend on the last place of a global pattern", () => {
    const pattern = /a/g;
    const lines = jobLogLines("a");
    expect(firstOutput(lines, pattern)?.line.index).toBe(0);
    expect(firstOutput(lines, pattern)?.line.index).toBe(0);
  });
});

describe("the groups and the steps", () => {
  it("give each group with its first and its last line", () => {
    expect(jobLogGroups(jobLogLines(LOG))).toEqual([
      { title: "Runner Image", from: 1, to: 3, echo: false },
      { title: "Run if exists; then", from: 4, to: 8, echo: true },
    ]);
    expect(jobLogGroups(jobLogLines("##[group]a\n##[group]b\n##[endgroup]\n##[endgroup]\n##[group]c"))).toEqual([
      { title: "a", from: 0, to: null, echo: false },
      { title: "b", from: 1, to: 2, echo: false },
      { title: "c", from: 4, to: null, echo: false },
    ]);
  });

  it("give each step, also after a group that stays open", () => {
    const log = ["##[group]Setup", "Error: the install stopped", "##[group]Run pnpm test", "pnpm test", "shell: bash", "##[endgroup]", "Error: a test failed"].join("\n");
    expect(jobLogSteps(jobLogLines(log)).map(({ title, from, to }) => [title, from, to])).toEqual([["Set up job", 0, 2], ["pnpm test", 2, 7]]);
    expect(jobLogErrors(jobLogLines(log)).map(({ text, step }) => [text, step])).toEqual([["Error: the install stopped", 0], ["Error: a test failed", 1]]);
  });

  it("take a group of a script with the title `Run ...` as output, and keep its errors", () => {
    const log = [
      "##[group]Run ./check.sh",
      "\u001b[36;1m./check.sh\u001b[0m",
      "shell: /usr/bin/bash -e {0}",
      "##[endgroup]",
      "##[group]Run the slow tests",
      "Error: two tests failed",
      "##[endgroup]",
      "##[error]Process completed with exit code 1.",
    ].join("\n");
    const lines = jobLogLines(log);
    expect(jobLogGroups(lines).map(({ title, echo }) => [title, echo])).toEqual([["Run ./check.sh", true], ["Run the slow tests", false]]);
    expect(jobLogSteps(lines).map(({ title, from, to }) => [title, from, to])).toEqual([["./check.sh", 0, 8]]);
    expect(jobLogErrors(lines).map(({ index, step, text }) => [index, step, text])).toEqual([[5, 0, "Error: two tests failed"]]);
    expect(outputLines(lines).map((line) => line.index)).toEqual([4, 5, 6, 7]);
    // A group of a script at the start of a log is in the first step.
    expect(jobLogSteps(jobLogLines("##[group]Run a\nb\n##[endgroup]\nc")).map(({ title, from, to }) => [title, from, to])).toEqual([["Set up job", 0, 4]]);
  });

  it.each([
    ["an action with inputs", "Run actions/checkout@v6", ["with:", "  fetch-depth: 0"]],
    ["an action with an environment only", "Run actions/checkout@v6", ["env:", "  CI: true"]],
    ["an action with no input", "Run ./.github/actions/set-up", []],
    ["a script with an empty first line", "Run pnpm test", ["", "pnpm test", "shell: /usr/bin/bash -e {0}"]],
    ["a script of a small log", "Run pnpm test", ["pnpm test"]],
  ])("know the echo of %s", (_, title, inner) => {
    expect(jobLogGroups(jobLogLines([`##[group]${title}`, ...inner, "##[endgroup]"].join("\n")))).toEqual([{ title, from: 0, to: inner.length + 1, echo: true }]);
  });

  it("give the span and the seconds of each step", () => {
    expect(jobLogSteps(jobLogLines(LOG)).map(({ title, from, to, seconds }) => ({ title, from, to, seconds }))).toEqual([
      { title: "Set up job", from: 0, to: 4, seconds: 1 },
      { title: "if exists; then", from: 4, to: 10, seconds: 5.5 },
      { title: "Post job cleanup.", from: 10, to: 12, seconds: 1 },
    ]);
    expect(jobLogSteps(jobLogLines("plain"))).toEqual([{ title: "Set up job", from: 0, to: 1, startedAt: null, endedAt: null, seconds: null }]);
    expect(jobLogSteps([])).toEqual([]);
  });
});

describe("each log of at most 6 lines of the 5 kinds", () => {
  // The line `x` is the script of the step `Run x`, so a group with it at its start is an echo.
  const KINDS = ["##[group]Run x", "##[group]other", "##[endgroup]", "Post job cleanup.", "x"];
  const logs = (size: number): string[][] => (size === 0 ? [[]] : logs(size - 1).flatMap((head) => KINDS.map((kind) => [...head, kind])));

  it("has steps that cover each line one time, and no output line in a closed echo", () => {
    let count = 0;
    for (let size = 1; size <= 6; size++) {
      for (const texts of logs(size)) {
        const lines = jobLogLines(texts.join("\n"));
        const steps = jobLogSteps(lines);
        const covered = steps.flatMap((step) => lines.slice(step.from, step.to).map((line) => line.index));
        if (covered.join() !== lines.map((line) => line.index).join()) expect.fail(`the steps do not cover ${JSON.stringify(texts)}`);
        // The model: one pass that is in a group or not, with the lines of an open echo in a buffer.
        const kept: number[] = [];
        let open: { echo: boolean; at: number[] } | undefined;
        for (const [i, text] of texts.entries()) {
          if (text.startsWith("##[group]")) {
            if (open) kept.push(...open.at);
            open = { echo: text === KINDS[0], at: [i] };
            continue;
          }
          if (!open) {
            kept.push(i);
            continue;
          }
          open.at.push(i);
          if (open.at.length === 2 && text !== "x" && text !== "##[endgroup]") open.echo = false;
          if (text === "##[endgroup]") {
            if (!open.echo) kept.push(...open.at);
            open = undefined;
          }
        }
        if (open) kept.push(...open.at);
        if (outputLines(lines).map((line) => line.index).join() !== kept.join()) expect.fail(`the output is wrong for ${JSON.stringify(texts)}`);
        count++;
      }
    }
    expect(count).toBe(19_530);
  });
});
