/** The stacks of pull requests: the trees, the depth, and the plan after the parent merges. */
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { childBody, childCreateArgs, childrenOf, commandText, moveBaseArgs, openPrListArgs, parentLine, parentOf, parseOpenPrs, parseParent, parentViewArgs, retargetPlan, STACK_READ_LIMIT, stackDepth, stackLines, stackTrees, type StackRow } from "./stack.js";

const row = (number: number, headRefName: string, baseRefName = "main", extra: Partial<StackRow> = {}): StackRow => ({ number, headRefName, baseRefName, title: `t${number}`, isDraft: false, isCrossRepository: false, ...extra });
/** This function gives the fields of `--json` only, as gh does: the other fields of the row are not in its answer. */
const fieldsAsked = (args: readonly string[], full: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries((args[args.indexOf("--json") + 1] ?? "").split(",").flatMap((field) => (field in full ? [[field, full[field]]] : [])));
// 902 and 907 are stacked on 901, and 903 is stacked on 902.
const ROWS = [row(901, "serves"), row(902, "kit", "serves"), row(903, "more", "kit"), row(905, "width"), row(907, "kit-two", "serves")];

describe("the stacks of the open PRs", () => {
  it("builds one tree for each PR that is not a child, a child under its parent", () => {
    const trees = stackTrees(ROWS);
    expect(trees.map((t) => t.row.number)).toEqual([901, 905]);
    expect(trees[0]?.children.map((c) => [c.row.number, c.children.map((g) => g.row.number)])).toEqual([[902, [903]], [907, []]]);
    expect(stackLines(trees.filter((t) => t.children.length > 0), "o/r")).toEqual([
      "o/r#901 serves -> main t901",
      "  o/r#902 kit -> serves t902",
      "    o/r#903 more -> kit t903",
      "  o/r#907 kit-two -> serves t907",
    ]);
    expect(stackLines([{ row: row(5, "a", "main", { isDraft: true, title: "" }), children: [] }])).toEqual(["#5 a -> main (draft)"]);
  });

  it("gives a command as one line for a person", () => {
    expect(commandText("git", ["rebase", "--onto", "origin/main", "abc", "kit"])).toBe("git rebase --onto origin/main abc kit");
  });

  it("does not take a PR from a fork as a parent, and finds the open PR of a branch", () => {
    const fork = [row(1, "feature", "main", { isCrossRepository: true }), row(2, "child", "feature")];
    expect(childrenOf(fork, fork[0]!)).toEqual([]);
    expect(parentOf(fork, "feature")).toBeUndefined();
    expect(stackTrees(fork).map((t) => t.row.number)).toEqual([1, 2]);
    expect(parentOf(ROWS, "kit")?.number).toBe(902);
  });

  it("gives each PR of a cycle of bases one time, also when a branch has two PRs", () => {
    const numbers = (rows: readonly StackRow[]): number[] => stackLines(stackTrees(rows)).map((line) => Number(/#(\d+)/.exec(line)?.[1]));
    const cycle = [row(3, "b", "a"), row(2, "a", "b"), row(4, "c", "b"), row(9, "x")];
    expect(numbers(cycle)).toEqual([9, 2, 3, 4]);
    expect(numbers([row(1, "a", "a")])).toEqual([1]);
    expect(numbers([row(1, "a"), row(2, "a", "a"), row(3, "b", "a")])).toHaveLength(3);
  });

  it("gives the depth of a branch in its stack", () => {
    expect(stackDepth(ROWS, "width")).toBe(1);
    expect(stackDepth(ROWS, "kit")).toBe(2);
    expect(stackDepth(ROWS, "more")).toBe(3);
    expect(stackDepth(ROWS, "no-pr")).toBe(0);
  });

  it("reads the list of gh, and gives a problem for text that is no list, or a list full to its cap", () => {
    const good = { number: 1, headRefName: "a", baseRefName: "main", title: "x", isDraft: true, isCrossRepository: false };
    expect(parseOpenPrs(JSON.stringify([good]))).toEqual({ rows: [row(1, "a", "main", { title: "x", isDraft: true })] });
    // A row with a hole is no read: its children become stacks of their own with no word.
    for (const bad of [{ number: "bad" }, { ...good, headRefName: undefined }, { ...good, baseRefName: null }, null, 1]) {
      expect(parseOpenPrs(JSON.stringify([good, bad]))).toEqual({ problem: "gh pr list gave a row with no number or no branches (row 2)" });
    }
    expect(parseOpenPrs("nope")).toEqual({ problem: "gh pr list gave an answer that is not JSON" });
    expect(parseOpenPrs("{}")).toEqual({ problem: "gh pr list gave no list" });
    const full = JSON.stringify(Array.from({ length: STACK_READ_LIMIT }, (_, i) => ({ number: i + 1, headRefName: `b${i}`, baseRefName: "main" })));
    expect(parseOpenPrs(full)).toEqual({ problem: `gh pr list gave ${STACK_READ_LIMIT} open PRs, its cap: the list can be cut` });
    expect(openPrListArgs("o/r").slice(0, 4)).toEqual(["pr", "list", "-R", "o/r"]);
    expect(openPrListArgs(undefined)).not.toContain("-R");
  });

  it("asks gh for each field that the reader needs", () => {
    const full = { number: 1, headRefName: "a", baseRefName: "b", title: "x", isDraft: true, isCrossRepository: true, state: "MERGED", headRefOid: "c".repeat(40), body: "not asked" };
    expect(parseOpenPrs(JSON.stringify([fieldsAsked(openPrListArgs("o/r"), full)]))).toEqual({ rows: [row(1, "a", "b", { title: "x", isDraft: true, isCrossRepository: true })] });
    expect(parseParent(JSON.stringify(fieldsAsked(parentViewArgs("o/r", "1"), full)))).toEqual({ parent: { number: 1, state: "MERGED", headRefName: "a", baseRefName: "b", headRefOid: "c".repeat(40) } });
  });
});

describe("the plan after the parent merges", () => {
  const parent = { number: 901, state: "MERGED", headRefName: "serves", baseRefName: "main", headRefOid: "a".repeat(40) };

  it("moves each child to the base of the parent, and rebases it from the old head of the parent after a merge", () => {
    expect(retargetPlan(ROWS, parent, "o/r")).toEqual([
      { number: 902, branch: "kit", move: ["pr", "edit", "902", "-R", "o/r", "--base", "main"], rebase: ["rebase", "--onto", "origin/main", "a".repeat(40), "kit"], push: ["push", "--force-with-lease", "--force-if-includes", "origin", "kit:refs/heads/kit"] },
      { number: 907, branch: "kit-two", move: ["pr", "edit", "907", "-R", "o/r", "--base", "main"], rebase: ["rebase", "--onto", "origin/main", "a".repeat(40), "kit-two"], push: ["push", "--force-with-lease", "--force-if-includes", "origin", "kit-two:refs/heads/kit-two"] },
    ]);
  });

  it("moves the children of an open parent with no rebase, and moves a grandchild to the base of its own parent", () => {
    const plan = retargetPlan(ROWS, { ...parent, state: "OPEN" });
    expect(plan.map((s) => [s.number, s.rebase, s.push])).toEqual([[902, null, null], [907, null, null]]);
    const child = retargetPlan(ROWS, { number: 902, state: "OPEN", headRefName: "kit", baseRefName: "serves", headRefOid: "b".repeat(40) });
    expect(child.map((s) => [s.number, s.move.at(-1)])).toEqual([[903, "serves"]]);
    // A parent closed with no merge: its commits are not on the base, so nothing to rebase.
    expect(retargetPlan(ROWS, { ...parent, state: "CLOSED" }).every((s) => s.rebase === null)).toBe(true);
    expect(retargetPlan([row(905, "width")], parent)).toEqual([]);
  });

  it("gives no rebase and no push for a child of a fork, with the reason", () => {
    const rows = [...ROWS, row(908, "patch-1", "serves", { isCrossRepository: true })];
    const step = retargetPlan(rows, parent, "o/r").find((s) => s.number === 908);
    expect(step).toEqual({ number: 908, branch: "patch-1", move: ["pr", "edit", "908", "-R", "o/r", "--base", "main"], rebase: null, push: null, reason: "the branch is in a fork: its owner does the rebase" });
    expect(retargetPlan(rows, { ...parent, state: "OPEN" }).map((s) => "reason" in s)).toEqual([false, false, false]);
  });

  it("reads the parent PR of gh pr view, and writes the body and the arguments of a child", () => {
    expect(parseParent(JSON.stringify(parent))).toEqual({ parent });
    expect(parseParent("x")).toEqual({ problem: "gh pr view gave an answer that is not JSON" });
    expect(parseParent("{}")).toEqual({ problem: "gh pr view gave no number, state, branches or head of the PR" });
    expect(parseParent("null")).toEqual({ problem: "gh pr view gave no number, state, branches or head of the PR" });
    expect(parentLine({ number: 9, headRefName: "p" })).toBe("Stacked on #9 (`p`). Merge the parent first. This PR moves to the base of the parent when the parent merges.");
    expect(childBody({ number: 9, headRefName: "p" }, "  text \n")).toBe(`${parentLine({ number: 9, headRefName: "p" })}\n\ntext\n`);
    expect(childCreateArgs({ repo: "o/r", parent: "p", child: "c", title: "T", body: "B" })).toEqual(["pr", "create", "--draft", "-R", "o/r", "--base", "p", "--head", "c", "--title", "T", "--body", "B"]);
    expect(moveBaseArgs(undefined, 3, "main")).toEqual(["pr", "edit", "3", "--base", "main"]);
  });
});

const SEEDS = [seedOf("gh: stack/1"), seedOf("gh: stack/2")];

/** A list of PRs where the PR n has a base that is the head of a lower PR, or main: a forest, as GitHub makes it. */
const forest = fc.array(fc.nat({ max: 99 }), { minLength: 0, maxLength: 12 }).map((picks) =>
  picks.map((pick, i) => row(i + 1, `b${i + 1}`, i === 0 || pick % 3 === 0 ? "main" : `b${(pick % i) + 1}`)),
);

describe("the stacks, by property", () => {
  it("list each open PR once in the trees, and a depth of at least 1 for the branch of each PR", () => {
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(forest, (rows) => {
          const seen: number[] = [];
          const walk = (nodes: ReturnType<typeof stackTrees>): void => nodes.forEach((n) => (seen.push(n.row.number), walk([...n.children])));
          walk(stackTrees(rows));
          expect(seen.slice().sort((a, b) => a - b)).toEqual(rows.map((r) => r.number));
          for (const r of rows) expect(stackDepth(rows, r.headRefName)).toBeGreaterThanOrEqual(1);
        }),
        { seed, numRuns: 100 },
      );
    }
  });

  it("move each child of a parent to the base of the parent, and give a rebase for each child exactly when the parent merged", () => {
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(forest, fc.boolean(), (rows, merged) => {
          for (const p of rows) {
            const plan = retargetPlan(rows, { number: p.number, state: merged ? "MERGED" : "OPEN", headRefName: p.headRefName, baseRefName: p.baseRefName, headRefOid: "c".repeat(40) });
            expect(plan.map((s) => s.number)).toEqual(rows.filter((r) => r.baseRefName === p.headRefName).map((r) => r.number));
            for (const s of plan) {
              expect(s.move.at(-1)).toBe(p.baseRefName);
              expect(s.rebase !== null).toBe(merged);
            }
          }
        }),
        { seed, numRuns: 100 },
      );
    }
  });
});
