// The parts of scripts/wraps.ts that the monorepo adds to the wraps gate of @procedures/compiler:
// the checks of the pure wraps and the programs, and the list of the functions with no procedure of
// the manifests in the repository. The compiler tests the gate of one home. The check itself runs
// in CI after the build.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { coverageKey, type HomeExempt, type UnwrappedList, unwrappedProblems, wrapEntriesOf, type WrapFile } from "../packages/compiler/dist/wraps.js";
import { root, workspacePackages } from "./lib/workspace.ts";
import { callPaths, GENERATE_COMMAND, manifestSource, programUseProblems, pureProblems, runProblems, staleRatchetProblems, type WrapProgram } from "./wraps.ts";

describe("the list of the functions with no procedure of the repository", () => {
  it("has an entry for each function with no procedure of the manifests in the repository", () => {
    // The check compares each manifest with the generator after the build. This test reads the
    // manifests of the commit, so it runs with no build.
    const homes: HomeExempt[] = [];
    for (const { dir, path } of workspacePackages()) {
      if (!existsSync(join(path, "wrap.json"))) continue;
      for (const wrap of wrapEntriesOf(JSON.parse(readFileSync(join(path, "wrap.json"), "utf8")) as WrapFile)) {
        const source = readFileSync(join(path, wrap.manifest), "utf8");
        const json = source.slice(source.indexOf("= {") + 2).trim().replace(/;$/, "");
        const manifest = JSON.parse(json) as { exempt: HomeExempt["exempt"] };
        homes.push({ dir: `packages/${dir}`, key: coverageKey(wrap), exempt: manifest.exempt });
      }
    }
    assert.ok(homes.length > 0);
    const value = JSON.parse(readFileSync(join(root, "wraps.unwrapped.json"), "utf8")) as UnwrappedList;
    assert.deepEqual(unwrappedProblems(value, homes, true), []);
  });

  it("has a wrap for each ratchet of wraps.coverage.json", () => {
    const keys: string[] = [];
    for (const { path } of workspacePackages()) {
      if (!existsSync(join(path, "wrap.json"))) continue;
      for (const wrap of wrapEntriesOf(JSON.parse(readFileSync(join(path, "wrap.json"), "utf8")) as WrapFile)) keys.push(coverageKey(wrap));
    }
    const ratchet = JSON.parse(readFileSync(join(root, "wraps.coverage.json"), "utf8")) as Record<string, unknown>;
    assert.deepEqual(staleRatchetProblems(ratchet, keys), []);
  });
});

describe("staleRatchetProblems", () => {
  it("gives no problem when each ratchet has a wrap", () => {
    assert.deepEqual(staleRatchetProblems({ "@scope/home": {}, "@scope/home/part": {} }, ["@scope/home", "@scope/home/part", "@scope/other"]), []);
  });

  it("gives one problem for each ratchet with no wrap: an entry that left its wrap.json", () => {
    const problems = staleRatchetProblems({ "@scope/home": {}, "@scope/home/bm25": {}, "@scope/gone": {} }, ["@scope/home"]);
    assert.equal(problems.length, 2);
    assert.match(problems[0]!, /^wraps\.coverage\.json: @scope\/home\/bm25 has a ratchet and no wrap/);
    assert.match(problems[1]!, /@scope\/gone/);
  });
});

describe("manifestSource", () => {
  it("names the command of this script in the header", () => {
    const source = manifestSource({ package: "@scope/home", version: "1.2.3", procedures: [], exempt: [] });
    assert.equal(source.split("\n")[0],"// The manifest of @scope/home 1.2.3, made from its types by `" + GENERATE_COMMAND + "`. Do not edit it.");
  });
});

describe("pureProblems", () => {
  const browser = { client: { browser: [".", "./module", "./register"] } };

  it("gives no problem for procedures with no effects and the three browser entries", () => {
    assert.deepEqual(pureProblems("p", { procedures: [{ name: "a", effects: { reads: [], writes: [] } }] }, browser), []);
  });

  it("gives a problem for a procedure that reads, writes or declares no effects", () => {
    const procedures = [
      { name: "reads", effects: { reads: ["fs"], writes: [] } },
      { name: "writes", effects: { reads: [], writes: ["net"] } },
      { name: "unknown" },
    ];
    const problems = pureProblems("p", { procedures }, browser);
    assert.deepEqual(problems.map((problem) => problem.split(" ")[3]), ["reads", "writes", "unknown"]);
  });

  it("gives a problem for each browser entry that client.browser does not list", () => {
    const problems = pureProblems("p", { procedures: [] }, { client: { browser: ["."] } });
    assert.equal(problems.length, 2);
    assert.match(problems[0]!, /does not list \.\/module/);
    assert.match(problems[1]!, /does not list \.\/register/);
    assert.equal(pureProblems("p", { procedures: [] }, {}).length, 3);
  });
});

describe("callPaths", () => {
  it("collects the calls of the input and of the sub-programs, and skips the value of a $literal", () => {
    const program = {
      $proc: ["a", "outer"],
      input: {
        x: { $proc: ["b", "inner"], input: { y: { $proc: ["a", "deep"] } } },
        list: [{ $proc: ["b", "item"], $when: "$never" }],
        data: { $literal: { $proc: ["c", "data"] } },
      },
    };
    assert.deepEqual(callPaths(program), [["a", "outer"], ["b", "inner"], ["a", "deep"], ["b", "item"]]);
    assert.deepEqual(callPaths({ $proc: "not-a-path" }), []);
  });
});

describe("programUseProblems", () => {
  const wraps = [
    { dir: "statistics", namespace: ["statistics"] },
    { dir: "generators", namespace: ["generators"] },
  ];
  const program = (name: string, ...paths: string[][]): WrapProgram => ({
    name,
    program: { $proc: paths[0]!, input: Object.fromEntries(paths.slice(1).map((path, index) => [`x${index}`, { $proc: path }])) },
  });

  it("gives no problem when the programs call each pure wrap and only the pure wraps", () => {
    assert.deepEqual(programUseProblems([program("one", ["statistics", "median"], ["generators", "deriveSeed"])], wraps), []);
  });

  it("gives a problem for a call outside the pure wraps, and for a pure wrap that no program calls", () => {
    const problems = programUseProblems([program("one", ["statistics", "median"], ["fs", "read"])], wraps);
    assert.deepEqual(problems, [
      "wraps.programs.json: the program one calls fs.read, which is not a procedure of a pure wrap",
      "packages/generators: no program of wraps.programs.json calls a procedure of the pure wrap",
    ]);
  });

  it("does not take a namespace as the start of a longer segment", () => {
    const problems = programUseProblems([program("one", ["statisticsx", "median"])], [wraps[0]!]);
    assert.equal(problems.length, 2);
  });

  it("gives a call to the wrap with the longest namespace: an entry of a home, not its root", () => {
    const homes = [
      { dir: "optional", namespace: ["optional"] },
      { dir: "optional-read", namespace: ["optional", "read"] },
    ];
    assert.deepEqual(programUseProblems([program("one", ["optional", "read", "textOf"], ["optional", "some"])], homes), []);
    assert.deepEqual(programUseProblems([program("one", ["optional", "read", "textOf"])], homes), [
      "packages/optional: no program of wraps.programs.json calls a procedure of the pure wrap",
    ]);
    assert.deepEqual(programUseProblems([program("one", ["optional", "some"])], homes), [
      "packages/optional-read: no program of wraps.programs.json calls a procedure of the pure wrap",
    ]);
  });

  it("gives one problem for a package with two entries and no call, and takes a call of each entry as a use", () => {
    const entries = [
      { dir: "words", namespace: ["words"] },
      { dir: "words", namespace: ["words", "search"] },
      { dir: "statistics", namespace: ["statistics"] },
    ];
    assert.deepEqual(programUseProblems([program("one", ["statistics", "median"])], entries), [
      "packages/words: no program of wraps.programs.json calls a procedure of the pure wrap",
    ]);
    assert.deepEqual(programUseProblems([program("one", ["statistics", "median"], ["words", "search", "rank"])], entries), []);
  });

  it("gives a problem for a program with no name, a name that repeats, and no call", () => {
    const problems = programUseProblems(
      [program("", ["statistics", "median"]), program("two", ["statistics", "mean"]), program("two", ["statistics", "mean"]), { name: "none", program: { $proc: "x" as unknown as string[] } }],
      [wraps[0]!],
    );
    assert.deepEqual(problems, [
      "wraps.programs.json: a program has no name",
      "wraps.programs.json: two programs have the name two",
      "wraps.programs.json: the program none has no call",
    ]);
  });
});

describe("runProblems", () => {
  const program: WrapProgram = { name: "p", program: { $proc: ["a", "b"] }, result: { value: [1, 2] } };

  it("gives no problem for two equal runs that are equal to the recorded result", () => {
    assert.deepEqual(runProblems(program, { first: { value: [1, 2] }, second: { value: [1, 2] } }, true), []);
  });

  it("gives a problem for an error, and for two runs that differ, also with no check of the record", () => {
    assert.deepEqual(runProblems(program, { error: "boom" }, false), ["wraps.programs.json: the program p fails: boom"]);
    assert.deepEqual(runProblems(program, { first: 1, second: 2 }, false), ["wraps.programs.json: the program p gives two different results in two runs"]);
  });

  it("compares the result with the record only when it is asked to", () => {
    const run = { first: { value: [2, 1] }, second: { value: [2, 1] } };
    assert.deepEqual(runProblems(program, run, false), []);
    assert.match(runProblems(program, run, true)[0]!, /gives \{"value":\[2,1\]\}, not the recorded result \{"value":\[1,2\]\}$/);
    assert.match(runProblems({ name: "q", program: program.program }, run, true)[0]!, /has no recorded result/);
  });

  it("takes a recorded null as a result", () => {
    assert.deepEqual(runProblems({ ...program, result: null }, { first: null, second: null }, true), []);
  });
});
