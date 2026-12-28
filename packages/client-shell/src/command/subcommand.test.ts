/**
 * The subcommand of a program from its arguments. The word comes from a closed list, so no other argument is ever a subcommand.
 */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { subcommandOf } from "./subcommand.js";

describe("the subcommand of a program", () => {
  it("is the first word after the options, also after an option with a value", () => {
    expect(subcommandOf("git", ["status", "--porcelain"])).toBe("status");
    expect(subcommandOf("git", ["-C", "/work/log", "-c", "a.b=c", "--no-pager", "rev-parse", "HEAD"])).toBe("rev-parse");
    expect(subcommandOf("git", ["--git-dir=/work/.git", "fetch"])).toBe("fetch");
    expect(subcommandOf("gh", ["pr", "view", "12"])).toBe("pr");
    expect(subcommandOf("pnpm", ["--filter", "add", "--recursive", "install"])).toBe("install");
    expect(subcommandOf("kubectl", ["--token", "get", "delete", "pod"])).toBe("delete");
  });

  it("has the name of the program of Windows", () => {
    expect(subcommandOf("git.exe", ["log"])).toBe("log");
    expect(subcommandOf("PNPM.CMD", ["install"])).toBe("install");
  });

  it("is undefined for a word with no place in the list, for no word, and for a program with no list", () => {
    expect(subcommandOf("git", ["my-alias", "status"])).toBeUndefined();
    expect(subcommandOf("git", ["--version"])).toBeUndefined();
    expect(subcommandOf("git", ["-C"])).toBeUndefined();
    expect(subcommandOf("git", [])).toBeUndefined();
    expect(subcommandOf("node", ["status"])).toBeUndefined();
  });

  it("is never a value of the caller, at any place among the arguments", () => {
    const argument = fc.constantFrom("-C", "-c", "--bare", "status", "log", "s3cr3t-fixture", "ghp_fixture", "/work/tree");
    fc.assert(
      fc.property(fc.array(argument, { maxLength: 6 }), (args) => {
        const found = subcommandOf("git", args);
        return found === undefined || found === "status" || found === "log";
      }),
      { seed: 1227, numRuns: 2_000 },
    );
  });
});
