/** gh.pr.behind with a fake shell: the order of its reads, its decision, and the limits of its input. */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fakeShell } from "@procedures/shell/testing";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { ghModule } from "./module.js";
import { BEHIND_METRIC } from "./procedures/gh/pr/behind.js";
import type { GhPrBehindOutput } from "./types.js";

const HEAD = "a".repeat(40);
const BASE = "b".repeat(40);
const MAIN = "c".repeat(40);
const TEST_MERGE = "d".repeat(40);

/** The answers of GitHub by the end of the path. */
interface Answers {
  readonly behind?: number;
  readonly hours?: number;
  readonly files?: readonly string[];
  readonly first?: string;
  readonly pull?: unknown;
}

/** This function runs the procedure with a gh that gives `answers`, and it gives the output and the paths of the reads. */
async function behind(answers: Answers, input: Record<string, unknown> = {}): Promise<{ output: GhPrBehindOutput; paths: string[] }> {
  const paths: string[] = [];
  const shell = fakeShell((call) => {
    const path = call.args?.[1] ?? "";
    paths.push(path);
    const give = (value: unknown) => ({ stdout: JSON.stringify(value) });
    if (path.endsWith("/pulls/7")) return give(answers.pull ?? { state: "open", mergeable: true, merge_commit_sha: TEST_MERGE, head: { sha: HEAD }, base: { ref: "main" } });
    if (path.endsWith(`/compare/main...${HEAD}`)) {
      const date = new Date(Date.now() - (answers.hours ?? 2) * 3_600_000).toISOString();
      return give({ ahead_by: 3, behind_by: answers.behind ?? 4, merge_base_commit: { sha: BASE, commit: { committer: { date } } }, base_commit: { sha: MAIN } });
    }
    if (path.endsWith(`/compare/${BASE}...${MAIN}`)) return give({ files: (answers.files ?? ["src/a.ts"]).map((filename) => ({ filename })) });
    if (path.endsWith(`/commits/${TEST_MERGE}`)) return give({ parents: [{ sha: answers.first ?? MAIN }, { sha: HEAD }] });
    return { exitCode: 1, stderr: "gh: Not Found (HTTP 404)" };
  });
  const registry = createRegistry(shell.module, ghModule);
  const path = ["gh", "pr", "behind"];
  const output = await outputValue(await invokePath<GhPrBehindOutput>(path, { pr: 7, repo: "owner/name", waitMs: 0, ...input }, { registry }), path);
  return { output, paths };
}

describe("gh.pr.behind", () => {
  it("lets a branch merge when each fact holds, after the reads of the rule in their order", async () => {
    const { output, paths } = await behind({});
    expect(output).toMatchObject({ pr: 7, head: HEAD, base: "main", ahead: 3, behind: 4, verdict: { merge: true, code: "behind-merge", files: [] } });
    expect(output.baseAgeHours).toBeCloseTo(2, 1);
    expect(paths).toEqual([
      "repos/{owner}/{repo}/pulls/7",
      `repos/{owner}/{repo}/compare/main...${HEAD}`,
      `repos/{owner}/{repo}/compare/${BASE}...${MAIN}`,
      "repos/{owner}/{repo}/pulls/7",
      `repos/{owner}/{repo}/commits/${TEST_MERGE}`,
    ]);
  });

  it("names the file that stops the merge, and makes no read after it", async () => {
    const { output, paths } = await behind({ files: ["src/a.ts", "packages/b/package.json", ".github/actions/setup/action.yml"] });
    expect(output.verdict).toMatchObject({ merge: false, code: "blocked-file", files: ["packages/b/package.json", ".github/actions/setup/action.yml"] });
    expect(paths).toHaveLength(3);
  });

  it("refuses an old merge base, and takes the limit of the input", async () => {
    expect((await behind({ hours: 30 })).output.verdict).toMatchObject({ merge: false, code: "too-old" });
    expect((await behind({ hours: 30 }, { maxBaseAgeHours: 48 })).output.verdict).toMatchObject({ merge: true });
  });

  it("refuses a test merge on an older head of the base branch", async () => {
    expect((await behind({ first: BASE })).output.verdict).toMatchObject({ merge: false, code: "test-merge-stale" });
  });

  it("gives no decision for a branch that is not behind, because the rule is not for it", async () => {
    const { output, paths } = await behind({ behind: 0, hours: 90 });
    expect(output).toMatchObject({ behind: 0 });
    expect(output.verdict).toBeUndefined();
    expect(paths).toHaveLength(2);
  });

  it("throws for a pull request with no head, and for one that does not exist", async () => {
    await expect(behind({ pull: { state: "open" } })).rejects.toThrow("no head and no base branch for the pull request 7");
    await expect(behind({}, { pr: 8 })).rejects.toThrow("HTTP 404");
  });
});

describe("the telemetry of gh.pr.behind", () => {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
  });

  it("writes one record and counts one point for each decision, and the record names no file", async () => {
    await behind({});
    await behind({ files: ["packages/secret-name/package.json"] });
    await behind({ behind: 0 });
    const records = (await capture.logRecords()).filter((record) => record.attributes["gh.behind.code"] !== undefined);
    expect(records.map(({ severityText, attributes }) => [severityText, attributes["gh.pr"], attributes["gh.behind.code"], attributes["gh.behind.commits"], attributes["gh.behind.merge"], attributes["gh.behind.files"]])).toEqual([
      ["INFO", 7, "behind-merge", 4, true, 0],
      ["INFO", 7, "blocked-file", 4, false, 1],
      ["INFO", 7, "not-behind", 0, undefined, undefined],
    ]);
    expect(records[0]?.attributes["gh.behind.base_age_hours"]).toBeCloseTo(2, 1);
    expect(JSON.stringify(records.map(({ body, attributes }) => [body, attributes]))).not.toContain("secret-name");
    const points = (await capture.metricPoints()).filter((point) => point.name === BEHIND_METRIC);
    expect(points.map((point) => [point.attributes["gh.behind.code"], point.value]).sort()).toEqual([["behind-merge", 1], ["blocked-file", 1], ["not-behind", 1]]);
  });
});
