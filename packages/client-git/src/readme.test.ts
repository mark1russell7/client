/**
 * The README against the code: the examples that change a repository run as they are, in temporary repositories.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Client, createRegistry, LocalTransport } from "@procedures/client";
import { gitModule } from "./module.js";
import { git, useRepos } from "../test/repos.js";

const README = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const repos = useRepos();
const start = process.cwd();

/** The code of the first example below a heading. */
function exampleOf(heading: string): string {
  const at = README.indexOf(`${heading}\n`);
  expect(at, heading).toBeGreaterThan(-1);
  return /```typescript\n([^]*?)```/.exec(README.slice(at))![1]!;
}

/** This function runs the code of an example in a folder, as a user that copies it. */
async function run(code: string, folder: string): Promise<void> {
  process.chdir(folder);
  const AsyncFunction = (async () => undefined).constructor as new (...args: string[]) => (client: Client) => Promise<void>;
  await new AsyncFunction("client", code)(new Client(new LocalTransport({ registry: createRegistry(gitModule) })));
}

/** A commit of another clone in origin, so that the pull of the example has work. */
function commitOfOther(): void {
  const other = repos.otherClone();
  writeFileSync(join(other, "z.txt"), "from other\n");
  git(other, "add", "z.txt");
  git(other, "commit", "-q", "-m", "from other");
  git(other, "push", "-q", "origin", "main");
}

describe("the example of a stash before a pull", () => {
  const example = exampleOf("### Conditional Operations with Predicates");
  beforeEach(() => {
    commitOfOther();
    writeFileSync(join(repos.repo, "a.txt"), "an older work\n");
    git(repos.repo, "stash", "push", "-q", "-m", "older");
  });
  afterEach(() => process.chdir(start));

  it("keeps an older stash when the pull needs no stash of its own", async () => {
    writeFileSync(join(repos.repo, "new.txt"), "untracked\n");
    await run(example, repos.repo);
    expect(git(repos.repo, "stash", "list")).toContain("older");
    expect(readFileSync(join(repos.repo, "a.txt"), "utf8")).not.toBe("an older work\n");
    expect(existsSync(join(repos.repo, "z.txt"))).toBe(true);
  });

  it("gives the changes back after the pull, and keeps the older stash", async () => {
    writeFileSync(join(repos.repo, "a.txt"), "changed\n");
    await run(example, repos.repo);
    expect(readFileSync(join(repos.repo, "a.txt"), "utf8")).toBe("changed\n");
    expect(existsSync(join(repos.repo, "z.txt"))).toBe(true);
    expect(git(repos.repo, "stash", "list").trim().split("\n")).toEqual([expect.stringContaining("older")]);
  });
});

describe("the example of a clone with an upstream", () => {
  afterEach(() => process.chdir(start));

  it("puts the remote into the clone, and does not change the repository of the process", async () => {
    const code = exampleOf("### Working with Remotes").replace(/https:\/\/[^"]+/g, () => repos.origin.split("\\").join("/"));
    await run(code, repos.repo);
    expect(git(repos.repo, "remote").trim()).toBe("origin");
    expect(git(join(repos.repo, "my-repo"), "remote").trim().split("\n")).toEqual(["origin", "upstream"]);
    expect(git(join(repos.repo, "my-repo"), "branch", "-r")).toContain("upstream/main");
  });
});
