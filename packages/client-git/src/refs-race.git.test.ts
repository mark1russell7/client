/** The read of the refs while another git packs them. The mock lets `git pack-refs` run right after the read of `packed-refs`. */

import { expect, it, vi } from "vitest";
import { git, useRepos } from "../test/repos.js";
import { readRefs } from "./procedures/git/files.js";

const hook = vi.hoisted(() => ({ afterPacked: undefined as (() => void) | undefined }));

vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof import("node:fs/promises")>();
  const readFile = async (path: string, ...rest: [BufferEncoding]): Promise<string> => {
    const text = await real.readFile(path, ...rest).catch((error: unknown) => error);
    if (path.endsWith("packed-refs")) hook.afterPacked?.();
    if (typeof text !== "string") throw text;
    return text;
  };
  return { ...real, readFile };
});

const repos = useRepos();

it("misses no branch that goes from its loose file to packed-refs during the read", async () => {
  git(repos.repo, "branch", "side");
  const head = git(repos.repo, "rev-parse", "HEAD").trim();
  hook.afterPacked = () => git(repos.repo, "pack-refs", "--all", "--prune");
  const refs = await readRefs(repos.repo);
  expect([refs.get("refs/heads/main"), refs.get("refs/heads/side")]).toEqual([head, head]);
});
