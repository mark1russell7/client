/**
 * The whole argument list that each simple procedure gives to gh, and the text inputs that gh must not read as an
 * option. A table has one row for each procedure, so a wrong order, a lost option or an added option fails.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeShell } from "@procedures/shell/testing";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { ghModule } from "./module.js";

beforeEach(() => vi.stubEnv("TZ", "UTC"));
afterEach(() => vi.unstubAllEnvs());

/** This function runs one procedure with a gh that answers `stdout`, and it gives the argument list of each call of gh. */
async function argsOf(key: string, input: unknown, stdout = "[]"): Promise<(readonly string[])[]> {
  const shell = fakeShell(() => ({ stdout }));
  const registry = createRegistry(shell.module, ghModule);
  const path = key.split(".");
  await outputValue(await invokePath(path, input, { registry }), path);
  expect(shell.calls.every((call) => call.command === "gh")).toBe(true);
  return shell.calls.map((call) => call.args);
}

const repo = "owner/name";
const PR_LIST = "number,title,state,url,author,headRefName,baseRefName,isDraft,createdAt,updatedAt";
const PR_VIEW = "number,title,state,url,body,author,headRefName,baseRefName,isDraft,mergeable,reviewDecision,additions,deletions,changedFiles,createdAt,updatedAt";
const RUN_LIST = "databaseId,workflowName,displayTitle,headBranch,headSha,event,status,conclusion,url,createdAt,updatedAt";
const ISSUE_LIST = "number,title,state,url,author,labels,assignees,createdAt,updatedAt";
const ISSUE_VIEW = "number,title,state,url,body,author,labels,assignees,comments,createdAt,updatedAt";
const RELEASE_LIST = "tagName,name,isDraft,isPrerelease,isLatest,publishedAt,createdAt";
const RELEASE_VIEW = "tagName,name,body,url,isDraft,isPrerelease,publishedAt,createdAt,author,assets";

/** The name of the procedure, its input, the argument list of gh, and the output of gh. */
const rows: [key: string, input: Record<string, unknown>, args: string[], stdout?: string][] = [
  ["gh.pr.list", {}, ["pr", "list", "--json", PR_LIST, "--state", "open", "--limit", "31"]],
  [
    "gh.pr.list",
    { repo, state: "all", author: "me", base: "main", head: "topic", search: "-label:wip", limit: 5 },
    ["pr", "list", "--json", PR_LIST, "--state", "all", "--repo", repo, "--author", "me", "--base", "main", "--head", "topic", "--limit", "6", "--search", "-label:wip"],
  ],
  ["gh.pr.view", { repo, pr: "12" }, ["pr", "view", "12", "--json", PR_VIEW, "--repo", repo], "{}"],
  ["gh.pr.checks", { repo, pr: "12" }, ["pr", "checks", "12", "--json", "name,state,bucket,link,workflow", "--repo", repo]],
  ["gh.pr.create", { title: "t", body: "b" }, ["pr", "create", "--title", "t", "--body", "b"], "https://github.com/owner/name/pull/5"],
  [
    "gh.pr.create",
    { repo, title: "-t", body: "- one", base: "main", head: "topic", draft: true },
    ["pr", "create", "--title", "-t", "--body", "- one", "--repo", repo, "--base", "main", "--head", "topic", "--draft"],
    "https://github.com/owner/name/pull/5",
  ],
  ["gh.issue.list", {}, ["issue", "list", "--json", ISSUE_LIST, "--state", "open", "--limit", "31"]],
  [
    "gh.issue.list",
    { repo, state: "closed", label: "bug", author: "me", search: "-crash", limit: 7 },
    ["issue", "list", "--json", ISSUE_LIST, "--state", "closed", "--repo", repo, "--label", "bug", "--author", "me", "--limit", "8", "--search", "-crash"],
  ],
  ["gh.issue.view", { repo, issue: "3" }, ["issue", "view", "3", "--json", ISSUE_VIEW, "--repo", repo], "{}"],
  [
    "gh.issue.create",
    { repo, title: "-t", body: "- one", labels: ["bug", "ci"] },
    ["issue", "create", "--title", "-t", "--body", "- one", "--repo", repo, "--label", "bug", "--label", "ci"],
    "https://github.com/owner/name/issues/6",
  ],
  ["gh.issue.comment", { repo, issue: "6", body: "- one" }, ["issue", "comment", "6", "--body", "- one", "--repo", repo], "https://github.com/owner/name/issues/6#issuecomment-1"],
  ["gh.run.list", {}, ["run", "list", "--json", RUN_LIST, "--limit", "21"]],
  [
    "gh.run.list",
    { repo, workflow: "ci.yml", branch: "main", status: "failure", limit: 9 },
    ["run", "list", "--json", RUN_LIST, "--repo", repo, "--workflow", "ci.yml", "--branch", "main", "--status", "failure", "--limit", "10"],
  ],
  ["gh.run.view", { repo, run: 99 }, ["run", "view", "99", "--json", `${RUN_LIST},jobs`, "--repo", repo], "{}"],
  ["gh.run.rerun", { repo, run: 8 }, ["run", "rerun", "8", "--repo", repo]],
  ["gh.run.rerun", { repo, run: 8, failedOnly: true }, ["run", "rerun", "8", "--repo", repo, "--failed"]],
  [
    "gh.run.download",
    { repo, run: 8, names: ["a", "b"], patterns: ["c-*"], dir: "out" },
    ["run", "download", "8", "--repo", repo, "--name", "a", "--name", "b", "--pattern", "c-*", "--dir", "out"],
  ],
  ["gh.release.list", { repo }, ["release", "list", "--json", RELEASE_LIST, "--repo", repo, "--limit", "31"]],
  ["gh.release.list", { limit: 3 }, ["release", "list", "--json", RELEASE_LIST, "--limit", "4"]],
  ["gh.release.view", { repo }, ["release", "view", "--json", RELEASE_VIEW, "--repo", repo], "{}"],
  ["gh.release.view", { repo, tag: "v1.2.0" }, ["release", "view", "v1.2.0", "--json", RELEASE_VIEW, "--repo", repo], "{}"],
  ["gh.workflow.run", { repo, workflow: "ci.yml" }, ["workflow", "run", "ci.yml", "--repo", repo]],
  ["gh.workflow.run", { repo, workflow: "ci.yml", ref: "main", inputs: { a: "1", b: "-2" } }, ["workflow", "run", "ci.yml", "--repo", repo, "--ref", "main", "-f", "a=1", "-f", "b=-2"]],
];

/** The name of the procedure, an input that it takes, and the text inputs that must not start with a hyphen. */
const texts: [key: string, input: Record<string, unknown>, names: string[]][] = [
  ["gh.pr.list", {}, ["author", "base", "head"]],
  ["gh.pr.view", {}, ["pr"]],
  ["gh.pr.checks", {}, ["pr"]],
  ["gh.pr.verdict", {}, ["pr"]],
  ["gh.pr.restack", {}, ["pr"]],
  ["gh.pr.hot-spots", {}, ["base"]],
  ["gh.pr.create", { title: "t", body: "b" }, ["base", "head"]],
  ["gh.issue.list", {}, ["label", "author"]],
  ["gh.issue.view", {}, ["issue"]],
  ["gh.issue.create", { title: "t", body: "b" }, ["labels"]],
  ["gh.issue.comment", { body: "b" }, ["issue"]],
  ["gh.run.list", {}, ["workflow", "branch", "status"]],
  ["gh.run.skips", { workflow: "ci.yml" }, ["workflow", "branch"]],
  ["gh.run.waiting", { repo }, ["workflow"]],
  ["gh.run.download", { run: 8 }, ["names", "patterns", "dir"]],
  ["gh.release.view", {}, ["tag"]],
  ["gh.workflow.run", { workflow: "ci.yml" }, ["workflow", "ref"]],
  ["gh.api", {}, ["endpoint"]],
];
/** These inputs are lists of texts. */
const LISTS = new Set(["labels", "names", "patterns"]);

describe("the arguments of gh", () => {
  it.each(rows)("%s with %j gives its whole argument list", async (key, input, args, stdout) => {
    expect(await argsOf(key, input, stdout)).toEqual([args]);
  });

  it.each(texts.flatMap(([key, input, names]) => names.map((name) => [key, name, input] as const)))("%s refuses a %s that starts with a hyphen", async (key, name, input) => {
    const shell = fakeShell(() => ({ stdout: "[]" }));
    const registry = createRegistry(shell.module, ghModule);
    await expect(invokePath(key.split("."), { ...input, [name]: LISTS.has(name) ? ["--web"] : "--web" }, { registry })).rejects.toThrow('starts with "-"');
    expect(shell.calls).toEqual([]);
  });
});
