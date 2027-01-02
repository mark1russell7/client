/**
 * The guards of git.push run before the first git call. `git rev-list` reads the
 * names too, so a remote or a branch that starts with "-" does not reach git.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const calls = vi.hoisted(() => [] as string[][]);

vi.mock("./run.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./run.js")>();
  return {
    ...actual,
    git: vi.fn(async (args: string[]) => {
      calls.push(args);
      return "To origin\n \trefs/heads/main:refs/heads/main\t1111111..2222222\nDone\n";
    }),
    gitTry: vi.fn(async (args: string[]) => {
      calls.push(args);
      return { exitCode: 0, stdout: "3\n", stderr: "", success: true, aborted: false, timedOut: false, truncated: false };
    }),
  };
});

const { gitPush } = await import("./push.js");

describe("git.push guards", () => {
  beforeEach(() => {
    calls.length = 0;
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
    expect(await gitPush({ remote: "origin", branch: "main" } as Parameters<typeof gitPush>[0])).toEqual({ remote: "origin", branch: "main", commits: 3 });
    expect(calls).toEqual([
      ["rev-list", "--count", "main", "--not", "--remotes=origin"],
      ["push", "--porcelain", "origin", "main"],
      ["rev-list", "--count", "2222222", "^1111111"],
    ]);
  });
});
