/**
 * The guards of git.push run before the first git call. `git rev-list` reads the range
 * `<remote>/<branch>..HEAD` too, so a remote or a branch that starts with "-" does not reach git.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const calls = vi.hoisted(() => [] as string[][]);
const local = vi.hoisted(() => ({ branch: true }));

vi.mock("./run.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./run.js")>();
  return {
    ...actual,
    git: vi.fn(async (args: string[]) => {
      calls.push(args);
      return "0\n";
    }),
    gitTry: vi.fn(async () => ({ exitCode: local.branch ? 0 : 1, stdout: "", stderr: "", success: local.branch, aborted: false, timedOut: false, truncated: false })),
  };
});

const { gitPush } = await import("./push.js");

describe("git.push guards", () => {
  beforeEach(() => {
    calls.length = 0;
    local.branch = true;
  });

  it("refuses a remote that starts with - before any git call", async () => {
    await expect(gitPush({ remote: "--all", branch: "main" } as Parameters<typeof gitPush>[0])).rejects.toThrow("Invalid remote");
    await expect(gitPush({ remote: "--all" } as Parameters<typeof gitPush>[0])).rejects.toThrow("Invalid remote");
    expect(calls).toEqual([]);
  });

  it("refuses a branch that starts with - before any git call", async () => {
    await expect(gitPush({ branch: "--receive-pack=x" } as Parameters<typeof gitPush>[0])).rejects.toThrow("Invalid branch");
    expect(calls).toEqual([]);
  });

  it("gives the checked remote and branch to git rev-list and git push", async () => {
    expect(await gitPush({ remote: "origin", branch: "main" } as Parameters<typeof gitPush>[0])).toEqual({ remote: "origin", branch: "main", commits: 0 });
    expect(calls).toEqual([
      ["rev-list", "--count", "origin/main..HEAD"],
      ["push", "origin", "refs/heads/main:refs/heads/main"],
    ]);
  });

  it("gives a name that is no local branch, for example a tag, as it is", async () => {
    local.branch = false;
    await gitPush({ remote: "origin", branch: "v1.0.0" } as Parameters<typeof gitPush>[0]);
    expect(calls.at(-1)).toEqual(["push", "origin", "v1.0.0"]);
  });
});
