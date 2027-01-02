/**
 * The reader of a job log in chunks, and the error lines. A log that is cut at each position gives the same result as the whole log.
 */
import { readFileSync } from "node:fs";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  JOB_LOG_ERROR_RULE,
  jobLogErrors,
  jobLogGroups,
  jobLogLineReader,
  jobLogLines,
  jobLogSteps,
  outputLines,
  readJobLog,
  type JobLogLine,
  type JobLogRead,
} from "./job-log.js";

const SEED = seedOf("gh job log in chunks");
const RECORDED = (JSON.parse(readFileSync(new URL("../test/fixtures/recorded-answers.json", import.meta.url), "utf8")) as { readonly jobLog: { readonly answer: string } }).jobLog.answer;

/** A small log with each form that a cut can break: the byte order mark, a stamp, a color, a CRLF, a group mark and a text of 4 bytes. */
const LOG = [
  "\uFEFF2026-12-01T10:00:00.0000000Z Current runner version: '2.0.0'",
  "2026-12-01T10:00:02.0000000Z ##[group]Run node check.ts || echo 'Error: no'",
  "2026-12-01T10:00:02.0000000Z \u001b[36;1mnode check.ts || echo 'Error: no'\u001b[0m",
  "2026-12-01T10:00:02.0000000Z ##[endgroup]",
  "2026-12-01T10:00:07.5000000Z \u001b[31mTypeError\u001b[39m: x \u{1F600} is not a function",
  "",
  "2026-12-01T10:00:08.0000000Z ##[error]Process completed with exit code 1.",
  "2026-12-01T10:00:08.5000000Z Post job cleanup.",
  "",
].join("\r\n");

/** The read of a whole log through the functions that take all its lines. */
function whole(log: string): JobLogRead {
  const lines = jobLogLines(log);
  return { lines: lines.length, groups: jobLogGroups(lines), steps: jobLogSteps(lines), errors: jobLogErrors(lines) };
}

/** This function gives the lines that a line reader gives for some chunks. */
function linesOf(chunks: readonly (string | Uint8Array)[]): JobLogLine[] {
  const reader = jobLogLineReader();
  return [...chunks.flatMap((chunk) => reader.push(chunk)), ...reader.end()];
}

/** This function cuts a text or its bytes at some places. */
function cut<T extends string | Uint8Array>(all: T, places: readonly number[]): T[] {
  const sorted = [0, ...[...places].sort((a, b) => a - b), all.length];
  return sorted.slice(1).map((to, i) => all.slice(sorted[i], to) as T);
}

describe("a job log in chunks", () => {
  it("gives the same lines and the same read for a cut at each character", async () => {
    const lines = jobLogLines(LOG);
    const read = whole(LOG);
    expect(lines).toHaveLength(8);
    for (let at = 0; at <= LOG.length; at++) {
      expect(linesOf(cut(LOG, [at]))).toEqual(lines);
      expect(await readJobLog(cut(LOG, [at]))).toEqual(read);
    }
  });

  it("gives the same read for a cut at each byte, also in a character of 4 bytes", async () => {
    const bytes = new TextEncoder().encode(LOG);
    const lines = jobLogLines(LOG);
    for (let at = 0; at <= bytes.length; at++) expect(linesOf(cut(bytes, [at]))).toEqual(lines);
    expect(await readJobLog(Array.from(bytes, (_, at) => bytes.slice(at, at + 1)))).toEqual(whole(LOG));
  });

  it("gives the same read for each log and each list of cuts", async () => {
    const part = fc.constantFrom("##[group]", "Run x", "##[endgroup]", "##[error]", "Post job cleanup.", "Error: a", "\r", "\n", "\r\n", "\uFEFF", "2026-12-01T10:00:00.5Z ", "\u001b[31m", "\u{1F600}", "a");
    const log = fc.array(part, { maxLength: 24 }).map((parts) => parts.join(""));
    await fc.assert(
      fc.asyncProperty(log, fc.array(fc.nat(200), { maxLength: 6 }), fc.boolean(), async (text, places, asBytes) => {
        const all = asBytes ? new TextEncoder().encode(text) : text;
        expect(await readJobLog(cut<string | Uint8Array>(all, places.map((place) => place % (all.length + 1))))).toEqual(whole(text));
      }),
      { seed: SEED, numRuns: 2_000 },
    );
  });

  it("reads a stream, and it gives no result when the stream breaks before its end", async () => {
    const broken = new Error("the link closed");
    const stream = (chunks: readonly string[], error?: Error): ReadableStream<string> =>
      new ReadableStream({
        start(controller) {
          for (const chunk of chunks) controller.enqueue(chunk);
          if (error) controller.error(error);
          else controller.close();
        },
      });
    expect(await readJobLog(stream(cut(LOG, [40, 41, 200])))).toEqual(whole(LOG));
    await expect(readJobLog(stream(cut(LOG, [200]), broken))).rejects.toBe(broken);
    const half = async function* () {
      yield LOG.slice(0, 200);
      throw broken;
    };
    await expect(readJobLog(half())).rejects.toBe(broken);
    expect(await readJobLog([])).toEqual({ lines: 0, groups: [], steps: [], errors: [] });
  });

  it("gives each line of a push at once, and keeps only the line with no end", () => {
    const reader = jobLogLineReader();
    expect(reader.push("a\nb\r")).toEqual([{ index: 0, at: null, text: "a" }]);
    expect(reader.push("")).toEqual([]);
    expect(reader.push("\nc")).toEqual([{ index: 1, at: null, text: "b" }]);
    expect(reader.end()).toEqual([{ index: 2, at: null, text: "c" }]);
    expect(reader.end()).toEqual([]);
  });
});

describe("the error lines", () => {
  const texts = (log: string, rule?: Parameters<typeof jobLogErrors>[1]): string[] => jobLogErrors(jobLogLines(log), rule).map((error) => error.text);

  it("have the place, the step and the time of the line, with no mark of GitHub and no exit line", () => {
    expect(jobLogErrors(jobLogLines(LOG))).toEqual([{ index: 4, at: "2026-12-01T10:00:07.5000000Z", text: "TypeError: x \u{1F600} is not a function", step: 1, marked: false }]);
    expect(jobLogErrors(jobLogLines("##[error] The operation was canceled."))).toEqual([{ index: 0, at: null, text: "The operation was canceled.", step: 0, marked: true }]);
  });

  it("are the lines of a compiler, a test, npm and GitHub, one time each", () => {
    const found = ["npm ERR! code ELIFECYCLE", "TypeError: no", "ERROR in x", "ERR_PNPM_OUTDATED_LOCKFILE x", "FAIL src/a.test.ts", "not ok 3 - adds", "\u00d7 adds", "\u2716 adds", "\u2717 adds"];
    expect(texts([...found, "  TypeError: no  ", "0 errors, 2 warnings", "ok 3", "a \u00d7 b", "##[error]", "Process completed with exit code 12"].join("\n"))).toEqual(found);
  });

  it("hold no line of a closed echo, and each line of an echo with no end", () => {
    const echo = "##[group]Run node x || echo 'Error: one'\necho 'Error: two'\nshell: bash";
    expect(texts(`${echo}\n##[endgroup]\nError: three`)).toEqual(["Error: three"]);
    expect(texts(`${echo}\nError: three`)).toEqual(["##[group]Run node x || echo 'Error: one'", "echo 'Error: two'", "Error: three"]);
    // The echo of a line does not hide the same line of the output.
    expect(texts("##[group]Run x\nError: one\nshell: bash\n##[endgroup]\nError: one")).toEqual(["Error: one"]);
    expect(texts("Error: one\n##[group]Run x\nError: one\nError: two")).toEqual(["Error: one", "Error: two"]);
  });

  it("stop at the most lines of the rule, and take the patterns of the caller", () => {
    const log = Array.from({ length: 150 }, (_, i) => `Error: ${i}`).join("\n");
    expect(texts(log)).toHaveLength(JOB_LOG_ERROR_RULE.most);
    expect(texts(log, { most: 2 })).toEqual(["Error: 0", "Error: 1"]);
    expect(texts(log, { most: 0 })).toEqual([]);
    expect(texts(log, { most: undefined, error: undefined, noise: undefined } as object)).toHaveLength(JOB_LOG_ERROR_RULE.most);
    expect(texts(`##[group]Run x\n${log}`, { most: 2 })).toEqual(["Error: 0", "Error: 1"]);
    expect(texts("warn a\nwarn b\nError: c", { error: /warn/g, noise: /b$/g })).toEqual(["warn a"]);
  });

  it("agree with a filter of the output lines, for each log", () => {
    const line = fc.constantFrom("##[group]Run Error", "shell: bash", "##[group]a", "##[endgroup]", "Error: a", "##[error]Error: a", "Error: b", "FAIL c", "text", "Process completed with exit code 1.", "Post job cleanup.");
    fc.assert(
      fc.property(fc.array(line, { maxLength: 12 }), fc.nat(5), (all, most) => {
        const lines = jobLogLines(all.join("\n"));
        const model = [...new Set(outputLines(lines).filter(({ text }) => /Error|FAIL/.test(text)).map(({ text }) => text.replace("##[error]", "")))];
        expect(jobLogErrors(lines, { most }).map(({ text }) => text)).toEqual(model.slice(0, most));
        const steps = jobLogSteps(lines);
        for (const { index, step } of jobLogErrors(lines)) expect(index >= steps[step]!.from && index < steps[step]!.to).toBe(true);
      }),
      { seed: SEED, numRuns: 3_000 },
    );
  });
});

describe("the recorded log of a red job", () => {
  it("has its steps, its time stamps and the one line that tells the cause", async () => {
    const { lines, steps, errors, groups } = await readJobLog(cut(RECORDED, [1, 700, 9_000, 20_001]));
    expect(lines).toBe(422);
    expect(steps.map(({ title }) => title.replace(/@.*/, ""))).toEqual([
      "Set up job",
      "actions/checkout",
      "actions/checkout",
      "actions/setup-node",
      "./.shared-actions/.github/actions/merge-parents",
      'object=$(git -C "$CHECKOUT" cat-file commit HEAD) || exit 1',
      "./.shared-actions/.github/actions/changeset-check",
      'node "$CHECK"',
      "Post job cleanup.",
      "Post job cleanup.",
    ]);
    expect(steps[7]).toMatchObject({ from: 373, to: 391, startedAt: "2026-12-29T06:52:35.7389032Z", endedAt: "2026-12-29T06:52:36.7047762Z", seconds: 0.966 });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ index: 388, step: 7, marked: true, at: "2026-12-29T06:52:36.6844495Z" });
    expect(errors[0]!.text).toMatch(/^These published packages change and have no changeset: /);
    expect(groups.filter((group) => group.echo)).toHaveLength(7);
  });
});
