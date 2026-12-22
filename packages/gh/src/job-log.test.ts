/**
 * The reader of a job log: the stamps, the echo of the scripts, the groups and the step spans.
 */
import { describe, expect, it } from "vitest";
import { firstOutput, jobLogGroups, jobLogLines, jobLogSteps, outputLines, stampOf, logLineText } from "./job-log.js";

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
      { title: "a", from: 0, to: 2, echo: false },
      { title: "c", from: 4, to: null, echo: false },
    ]);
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
  const KINDS = ["##[group]Run x", "##[group]other", "##[endgroup]", "Post job cleanup.", "text"];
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
          if (!open && text.startsWith("##[group]")) open = { echo: text === KINDS[0], at: [] };
          if (open) open.at.push(i);
          else kept.push(i);
          if (open && text === "##[endgroup]") {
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
