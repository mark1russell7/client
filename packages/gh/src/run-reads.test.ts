/** The reads of workflow runs as reads of the REST API. A made-up client gives the answers. */
import { describe, expect, it } from "vitest";
import { readRuns, runRead } from "./run-reads.js";

const REPO = ["-R", "octo/app"];
const RUN = { id: 7, name: "a title", workflow_id: 3, status: "in_progress", conclusion: null, run_attempt: 2, created_at: "2026-12-22T10:00:00Z", html_url: "https://github.com/octo/app/actions/runs/7", head_sha: "a".repeat(40), event: "push" };

/** This function reads with fixed answers, and keeps the path of each read. An error in the answers is a failed read. */
async function read(args: readonly string[], answers: Readonly<Record<string, unknown>>): Promise<{ readonly value: unknown; readonly paths: string[] }> {
  const paths: string[] = [];
  const plan = runRead(args);
  if (plan === null) throw new Error("no read");
  const value = await readRuns(plan, async (path) => {
    paths.push(path);
    if (answers[path] instanceof Error) throw answers[path];
    return answers[path];
  });
  return { value, paths };
}
const pathOf = (args: readonly string[]): string | undefined => runRead(args)?.path;

describe("runRead", () => {
  it("puts each option of a list in the path, by its long and its short name", () => {
    expect(pathOf(["run", "list", ...REPO, "--json", "databaseId"])).toBe("repos/octo/app/actions/runs?per_page=20&exclude_pull_requests=true");
    expect(pathOf(["run", "list", ...REPO, "--workflow", "ci.yml", "--branch", "feat/a", "--event", "push", "-L", "50", "--json", "databaseId,status"])).toBe(
      "repos/octo/app/actions/workflows/ci.yml/runs?per_page=50&exclude_pull_requests=true&branch=feat%2Fa&event=push",
    );
    expect(pathOf(["run", "list", ...REPO, "-c", "abc", "-s", "queued", "--limit", "100", "--json", "url"])).toBe("repos/octo/app/actions/runs?per_page=100&exclude_pull_requests=true&head_sha=abc&status=queued");
    expect(pathOf(["run", "view", "7", ...REPO, "--json", "status"])).toBe("repos/octo/app/actions/runs/7?exclude_pull_requests=true");
  });

  it("gives null for a form that needs gh", () => {
    for (const args of [
      ["run", "list", ...REPO],
      ["run", "list", "--json", "status"],
      ["run", "list", ...REPO, "--json", "status", "--jq", ".[]"],
      ["run", "list", ...REPO, "--json", "status", "-L", "101"],
      ["run", "list", ...REPO, "--json", "status", "--workflow", "CI"],
      ["run", "list", ...REPO, "--json", "status", "--all"],
      ["run", "view", "7", ...REPO, "--json", "status,jobs"],
      ["run", "view", "7", ...REPO, "--json", "status", "--attempt", "1"],
      ["run", "view", ...REPO, "--json", "status"],
      ["run", "cancel", "7", ...REPO],
      ["run", "list", "-R", "octo/app/../x", "--json", "status"],
      ["run", "list", "-R", "octo/..", "--json", "status"],
      ["run", "list", "-R", "../app", "--json", "status"],
    ]) expect(runRead(args), args.join(" ")).toBeNull();
  });
});

describe("readRuns", () => {
  it("gives a run with the names and the values of gh, and an empty text for no conclusion", async () => {
    const { value } = await read(["run", "view", "7", ...REPO, "--json", "databaseId,status,conclusion,attempt,createdAt,url,headSha,event"], { "repos/octo/app/actions/runs/7?exclude_pull_requests=true": RUN });
    expect(value).toEqual({ databaseId: 7, status: "in_progress", conclusion: "", attempt: 2, createdAt: RUN.created_at, url: RUN.html_url, headSha: RUN.head_sha, event: "push" });
  });

  it("reads the name of a workflow one time, also for a workflow that the list does not have", async () => {
    const { value, paths } = await read(["run", "list", ...REPO, "--commit", "abc", "-L", "100", "--json", "databaseId,workflowName"], {
      "repos/octo/app/actions/runs?per_page=100&exclude_pull_requests=true&head_sha=abc": { workflow_runs: [RUN, { ...RUN, id: 8, workflow_id: 4 }, { ...RUN, id: 9, workflow_id: 5 }, { ...RUN, id: 10, workflow_id: 5 }] },
      "repos/octo/app/actions/workflows?per_page=100": { workflows: [{ id: 3, name: "CI" }] },
      "repos/octo/app/actions/workflows/4": { id: 4, name: "Old" },
      "repos/octo/app/actions/workflows/5": Object.assign(new Error("HTTP 404"), { status: 404 }),
    });
    expect(value).toEqual([{ databaseId: 7, workflowName: "CI" }, { databaseId: 8, workflowName: "Old" }, { databaseId: 9, workflowName: "" }, { databaseId: 10, workflowName: "" }]);
    expect(paths).toHaveLength(4);
  });

  it("reads no workflow for an empty list, and throws for an answer of another form and for a failed read", async () => {
    const path = "repos/octo/app/actions/runs?per_page=20&exclude_pull_requests=true";
    const args = ["run", "list", ...REPO, "--json", "workflowName"];
    expect(await read(args, { [path]: { workflow_runs: [] } })).toEqual({ value: [], paths: [path] });
    await expect(read(args, { [path]: { message: "x" } })).rejects.toThrow("no list workflow_runs");
    await expect(read(args, { [path]: new Error("HTTP 500") })).rejects.toThrow("HTTP 500");
    await expect(read(["run", "view", "7", ...REPO, "--json", "status"], {})).rejects.toThrow("not a run");
  });
});
