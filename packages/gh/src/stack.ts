/**
 * The stacks of pull requests: the pure part. This module has no I/O, and it imports only the record check.
 *
 * A stack is a chain of open pull requests. The base of each child is the head branch of its parent. This module reads the list of
 * the open pull requests of a repository and builds the chains. It also plans the steps after the parent merges. First each child
 * moves to the base of the parent. Then the child gets a rebase onto that base. The rebase starts at the old head of the parent,
 * because a squash merge leaves the commits of the parent in the child.
 */

import { isRecord } from "@mark1russell7/optional/read";

/** One open PR, as `gh pr list --json` gives it. */
export interface StackRow {
  readonly number: number;
  readonly headRefName: string;
  readonly baseRefName: string;
  readonly title: string;
  readonly isDraft: boolean;
  /** True for a PR from a fork: its head branch is not a branch of the repository. */
  readonly isCrossRepository: boolean;
}

/** One node of a stack: a PR and its children. */
export interface StackNode {
  readonly row: StackRow;
  readonly children: readonly StackNode[];
}

/** The fields that `openPrListArgs` asks gh for. */
export const STACK_FIELDS: string = "number,headRefName,baseRefName,title,isDraft,isCrossRepository";

/** The most open PRs that one read lists. A list of this many PRs can be cut, so it is no read. */
export const STACK_READ_LIMIT = 1000;

/** The arguments of the one read of the open PRs of a repository. `repo` is `owner/name`, or undefined for the repository of the folder. */
export function openPrListArgs(repo: string | undefined): string[] {
  return ["pr", "list", ...(repo === undefined ? [] : ["-R", repo]), "--state", "open", "--limit", String(STACK_READ_LIMIT), "--json", STACK_FIELDS];
}

/**
 * This function reads the JSON of `gh pr list`. It gives the rows, or a line that tells why the list is no read. A row with no number or no
 * branches is no read: without it, the children of that PR look like stacks of their own.
 */
export function parseOpenPrs(stdout: string): { readonly rows: readonly StackRow[] } | { readonly problem: string } {
  let json: unknown;
  try {
    json = JSON.parse(stdout);
  } catch {
    return { problem: "gh pr list gave an answer that is not JSON" };
  }
  if (!Array.isArray(json)) return { problem: "gh pr list gave no list" };
  if (json.length >= STACK_READ_LIMIT) return { problem: `gh pr list gave ${json.length} open PRs, its cap: the list can be cut` };
  const rows: StackRow[] = [];
  for (const [at, value] of json.entries()) {
    const r: Record<string, unknown> = isRecord(value) ? value : {};
    const { number, headRefName, baseRefName } = r;
    if (typeof number !== "number" || typeof headRefName !== "string" || typeof baseRefName !== "string") return { problem: `gh pr list gave a row with no number or no branches (row ${at + 1})` };
    rows.push({
      number,
      headRefName,
      baseRefName,
      title: typeof r["title"] === "string" ? r["title"] : "",
      isDraft: r["isDraft"] === true,
      isCrossRepository: r["isCrossRepository"] === true,
    });
  }
  return { rows };
}

/** The PRs whose base is the head branch of `parent`, by number. A PR from a fork has a head branch that is not in the repository, so it is no parent. */
export function childrenOf(rows: readonly StackRow[], parent: StackRow): StackRow[] {
  if (parent.isCrossRepository) return [];
  return rows.filter((r) => r.number !== parent.number && r.baseRefName === parent.headRefName).sort((a, b) => a.number - b.number);
}

/** The open PR whose head branch is `branch`, or undefined. A PR from a fork does not count. */
export function parentOf(rows: readonly StackRow[], branch: string): StackRow | undefined {
  return rows.find((r) => r.headRefName === branch && !r.isCrossRepository);
}

/**
 * This function builds the stacks: one tree for each open PR that is not a child of another open PR. A PR on main with no child is a stack of one.
 * Each open PR is in the trees one time. GitHub permits a cycle of bases (two PRs that name the branch of each other). No PR of a cycle is a
 * root, so the PR of the cycle with the lowest number starts its tree.
 */
export function stackTrees(rows: readonly StackRow[]): StackNode[] {
  const heads = new Set(rows.filter((r) => !r.isCrossRepository).map((r) => r.headRefName));
  const seen = new Set<number>();
  const build = (row: StackRow): StackNode => {
    seen.add(row.number);
    return { row, children: buildNew(childrenOf(rows, row)) };
  };
  // A branch can have two PRs, so a PR can be the child of two rows. The check is at the time of each step, and not before the walk.
  const buildNew = (list: readonly StackRow[]): StackNode[] => list.flatMap((r) => (seen.has(r.number) ? [] : [build(r)]));
  const sorted = [...rows].sort((a, b) => a.number - b.number);
  const roots = buildNew(sorted.filter((r) => !heads.has(r.baseRefName) || r.baseRefName === r.headRefName));
  return [...roots, ...buildNew(sorted)];
}

/** This function gives the depth of a branch in its stack. A branch with no open PR has 0. A PR on main has 1, and its child has 2. */
export function stackDepth(rows: readonly StackRow[], branch: string): number {
  let depth = 0;
  let at: string = branch;
  const seen = new Set<string>();
  for (let row = parentOf(rows, at); row !== undefined && !seen.has(at); row = parentOf(rows, at)) {
    seen.add(at);
    depth++;
    at = row.baseRefName;
  }
  return depth;
}

/** The text lines of the stacks: one line for each PR, a child indented under its parent. A stack of one PR is listed too. */
export function stackLines(trees: readonly StackNode[], repo?: string): string[] {
  const prefix = repo === undefined ? "#" : `${repo}#`;
  const lines: string[] = [];
  const walk = (node: StackNode, depth: number): void => {
    const r = node.row;
    lines.push(`${"  ".repeat(depth)}${prefix}${r.number} ${r.headRefName} -> ${r.baseRefName}${r.isDraft ? " (draft)" : ""} ${r.title}`.trimEnd());
    for (const child of node.children) walk(child, depth + 1);
  };
  for (const tree of trees) walk(tree, 0);
  return lines;
}

/** The line of the child body that names its parent. */
export function parentLine(parent: Pick<StackRow, "number" | "headRefName">): string {
  return `Stacked on #${parent.number} (\`${parent.headRefName}\`). Merge the parent first. This PR moves to the base of the parent when the parent merges.`;
}

/** The body of a child PR: the line that names the parent, then the text of the caller. */
export function childBody(parent: Pick<StackRow, "number" | "headRefName">, body: string): string {
  return `${parentLine(parent)}\n\n${body.trim()}\n`;
}

/** The arguments of `gh pr create` for a child: a draft on the branch of its parent. */
export function childCreateArgs(input: { readonly repo: string | undefined; readonly parent: string; readonly child: string; readonly title: string; readonly body: string }): string[] {
  return ["pr", "create", "--draft", ...(input.repo === undefined ? [] : ["-R", input.repo]), "--base", input.parent, "--head", input.child, "--title", input.title, "--body", input.body];
}

/** The arguments of `gh pr edit` that move a PR to a new base. */
export function moveBaseArgs(repo: string | undefined, number: number, base: string): string[] {
  return ["pr", "edit", String(number), ...(repo === undefined ? [] : ["-R", repo]), "--base", base];
}

/** The fields of the read of one parent PR. */
export const PARENT_FIELDS: string = "number,state,headRefName,baseRefName,headRefOid";

/** The arguments of the read of the parent PR (a number, a branch or a URL). */
export function parentViewArgs(repo: string | undefined, parent: string): string[] {
  return ["pr", "view", parent, ...(repo === undefined ? [] : ["-R", repo]), "--json", PARENT_FIELDS];
}

/** The parent PR as `gh pr view` gives it. `state` is `OPEN`, `MERGED` or `CLOSED`. */
export interface ParentPr {
  readonly number: number;
  readonly state: string;
  readonly headRefName: string;
  readonly baseRefName: string;
  /** The head commit of the parent when it merged. A squash merge leaves its commits in each child. */
  readonly headRefOid: string;
}

/** This function reads the JSON of `gh pr view` of the parent. It gives the parent, or a line that tells why not. */
export function parseParent(stdout: string): { readonly parent: ParentPr } | { readonly problem: string } {
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(stdout) as Record<string, unknown>;
  } catch {
    return { problem: "gh pr view gave an answer that is not JSON" };
  }
  const { number, state, headRefName, baseRefName, headRefOid } = json ?? {};
  if (typeof number !== "number" || typeof state !== "string" || typeof headRefName !== "string" || typeof baseRefName !== "string" || typeof headRefOid !== "string") {
    return { problem: "gh pr view gave no number, state, branches or head of the PR" };
  }
  return { parent: { number, state, headRefName, baseRefName, headRefOid } };
}

/** The steps for one child after or before the parent merges. */
export interface ChildStep {
  readonly number: number;
  readonly branch: string;
  /** The `gh pr edit` arguments that move the child to the base of the parent. */
  readonly move: readonly string[];
  /** The git arguments of the rebase, or null while the parent is open: a rebase waits for the merge. A child from a fork has null also. */
  readonly rebase: readonly string[] | null;
  /** The git arguments of the push after the rebase, or null with the rebase. */
  readonly push: readonly string[] | null;
  /** The reason why a child gets no rebase and no push after the merge. Absent for each other child. */
  readonly reason?: string;
}

/**
 * This function plans the move of each child of a parent. The move to the base of the parent is the same before and after the
 * merge. Before the merge it keeps the child open when the branch of the parent goes. After a merge, each
 * child needs a rebase: `git rebase --onto origin/<base> <old head of the parent> <child>`, then a push with the lease.
 * The lease alone passes after a fetch of the shared clone. `--force-if-includes` refuses the push while the child lacks a commit of origin.
 * A parent that is closed with no merge gives no rebase: its commits are not on the base.
 * A child from a fork gets no rebase and no push, with the reason: its branch is not on origin, and a push makes a new branch there.
 */
export function retargetPlan(rows: readonly StackRow[], parent: ParentPr, repo?: string): ChildStep[] {
  const self: StackRow = { number: parent.number, headRefName: parent.headRefName, baseRefName: parent.baseRefName, title: "", isDraft: false, isCrossRepository: false };
  const merged = parent.state === "MERGED";
  return childrenOf(rows, self).map((c) => {
    const step = { number: c.number, branch: c.headRefName, move: moveBaseArgs(repo, c.number, parent.baseRefName) };
    if (!merged) return { ...step, rebase: null, push: null };
    if (c.isCrossRepository) return { ...step, rebase: null, push: null, reason: "the branch is in a fork: its owner does the rebase" };
    return {
      ...step,
      rebase: ["rebase", "--onto", `origin/${parent.baseRefName}`, parent.headRefOid, c.headRefName],
      push: ["push", "--force-with-lease", "--force-if-includes", "origin", `${c.headRefName}:refs/heads/${c.headRefName}`],
    };
  });
}

/** The text of a git command for a person to run: the words joined. */
export function commandText(program: string, args: readonly string[]): string {
  return [program, ...args].join(" ");
}
