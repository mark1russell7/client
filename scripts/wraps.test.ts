// The parts of scripts/wraps.ts that the monorepo adds to the wraps gate of @procedures/compiler:
// the checks of the pure wraps and the programs, and the list of the functions with no procedure of
// the manifests in the repository. The compiler tests the gate of one home. The check itself runs
// in CI after the build.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { coverageKey, type HomeExempt, type UnwrappedList, unwrappedProblems, type WrapFile } from "../packages/compiler/dist/wraps.js";
import { root, workspacePackages } from "./lib/workspace.ts";
import { callPaths, GENERATE_COMMAND, manifestSource, programUseProblems, pureProblems, runProblems, type WrapProgram } from "./wraps.ts";

/** The wrap packages of the repository, with the functions of each home that have no procedure. */
function repositoryHomes(): HomeExempt[] {
  const homes: HomeExempt[] = [];
  for (const { dir, path } of workspacePackages()) {
    if (!existsSync(join(path, "wrap.json"))) continue;
    const wrap = JSON.parse(readFileSync(join(path, "wrap.json"), "utf8")) as WrapFile;
    const source = readFileSync(join(path, wrap.manifest), "utf8");
    const json = source.slice(source.indexOf("= {") + 2).trim().replace(/;$/, "");
    const manifest = JSON.parse(json) as { exempt: HomeExempt["exempt"] };
    homes.push({ dir: `packages/${dir}`, key: coverageKey(wrap), exempt: manifest.exempt });
  }
  return homes;
}

function readUnwrapped(): UnwrappedList {
  return JSON.parse(readFileSync(join(root, "wraps.unwrapped.json"), "utf8")) as UnwrappedList;
}

describe("the list of the functions with no procedure of the repository", () => {
  it("has an entry for each function with no procedure of the manifests in the repository", () => {
    // The check compares each manifest with the generator after the build. This test reads the
    // manifests of the commit, so it runs with no build.
    const homes = repositoryHomes();
    assert.ok(homes.length > 0);
    assert.deepEqual(unwrappedProblems(readUnwrapped(), homes, true), []);
  });
});

describe("the decision of the kind callback", () => {
  const list = readUnwrapped();
  const entries = Object.entries(list.homes).flatMap(([home, functions]) =>
    Object.entries(functions)
      .filter(([, entry]) => entry.kind === "callback")
      .map(([name, entry]) => ({ home, name, reason: entry.reason ?? "" })),
  );

  it("gives the decision in the reason of the kind: no registry of handlers, a sub-program and dag.traverse", () => {
    const reason = list.kinds["callback"]?.reason ?? "";
    assert.match(reason, /Decision: the function stays unwrapped for good/);
    assert.match(reason, /sub-program/);
    assert.match(reason, /named handler registry/);
    assert.match(reason, /dag\.traverse/);
  });

  it("holds only functions that a callback keeps out: the manifest gives function-parameter or input-not-json", () => {
    const homes = repositoryHomes();
    assert.ok(entries.length > 0);
    for (const { home, name } of entries) {
      const exemption = homes.find(({ key }) => key === home)?.exempt.find((fn) => fn.name === name);
      assert.ok(exemption !== undefined, `${home} ${name} has no exemption`);
      assert.match(String(exemption.reason), /^(function-parameter|input-not-json)$/, `${home} ${name}`);
    }
  });

  it("names the procedure dag.traverse only while the package of the dag has it", () => {
    const named = entries.filter(({ reason }) => reason.includes("dag.traverse"));
    assert.deepEqual(named.map(({ name }) => name).sort(), ["createProcessor", "executeDAG", "executeDAGSequential"]);
    const source = readFileSync(join(root, "packages", "client-dag", "src", "module.ts"), "utf8");
    assert.match(source, /\.path\(\["dag", "traverse"\]\)/);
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
