// The parts of scripts/wraps.ts that the monorepo adds to the wraps gate of @procedures/compiler:
// the checks of the pure wraps and the programs, and the list of the functions with no procedure of
// the manifests in the repository. The compiler tests the gate of one home. The check itself runs
// in CI after the build.

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  ITEM_ID,
  coverageKey,
  type Coverage,
  type HomeExempt,
  type KindDecision,
  undescribedOutputFields,
  type UnwrappedList,
  type UnwrappedEntry,
  unwrappedProblems,
  wrapEntriesOf,
  type WrapFile,
} from "../packages/compiler/dist/wraps.js";
import { root, workspacePackages } from "./lib/workspace.ts";
import {
  COVERAGE_FILE,
  ENTRIES_FILE,
  entriesOwners,
  foreignKeyProblems,
  coveringProblems,
  kindProblems,
  namesProcedure,
  PROGRAMS_FILE,
  readCoverage,
  readHomes,
  readKinds,
  readPrograms,
  type RecordOwner,
  UNWRAPPED_FILE,
  usedKindsOf,
  writeCoverage,
  writeHomes,
  writePrograms,
} from "./lib/wrap-records.ts";
import {
  callPaths,
  entriesReport,
  entryProblems,
  GENERATE_COMMAND,
  homeEntriesOf,
  manifestSource,
  programUseProblems,
  prunedEntries,
  pureProblems,
  rootEntryProblems,
  runProblems,
  runtimeEntriesOf,
  staleRatchetProblems,
  undescribedProblem,
  type EntryDecisions,
  type LoadEntry,
  type WrapProgram,
} from "./wraps.ts";

/** The wrap packages of the repository, with the functions of each home that have no procedure. */
function repositoryHomes(): HomeExempt[] {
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
  return homes;
}

/** The wrap packages of the repository, as the owners of their records. */
function repositoryOwners(): RecordOwner[] {
  return workspacePackages()
    .filter(({ path }) => existsSync(join(path, "wrap.json")))
    .map(({ dir, path }) => ({
      dir,
      path,
      wraps: wrapEntriesOf(JSON.parse(readFileSync(join(path, "wrap.json"), "utf8")) as WrapFile).map(({ home, entry = "." }) => ({ home, entry })),
    }));
}

/** The lists of all the packages as one list, with the shared kinds. */
function readUnwrapped(): UnwrappedList {
  return {
    kinds: readKinds<KindDecision>(root).unwrapped,
    homes: Object.assign({}, ...repositoryOwners().map(({ path }) => readHomes<UnwrappedEntry>(path, UNWRAPPED_FILE))) as UnwrappedList["homes"],
  };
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

  it("holds only functions that a callback keeps out: the manifest gives an input, the overlay or an overload as the reason", () => {
    const homes = repositoryHomes();
    assert.ok(entries.length > 0);
    for (const { home, name } of entries) {
      const exemption = homes.find(({ key }) => key === home)?.exempt.find((fn) => fn.name === name);
      assert.ok(exemption !== undefined, `${home} ${name} has no exemption`);
      assert.match(String(exemption.reason), /^(function-parameter|input-not-json|overlay|overload)$/, `${home} ${name}`);
    }
  });

  it("names the procedure dag.traverse only while the package of the dag has it", () => {
    const named = entries.filter(({ reason }) => reason.includes("dag.traverse"));
    assert.deepEqual(named.map(({ name }) => name).sort(), ["createProcessor", "executeDAG", "executeDAGSequential"]);
    const source = readFileSync(join(root, "packages", "client-dag", "src", "module.ts"), "utf8");
    assert.match(source, /\.path\(\["dag", "traverse"\]\)/);
  });
});

describe("the records of the wrap packages of the repository", () => {
  const owners = repositoryOwners();

  it("have a ratchet for each wrap of the package, and for no other wrap", () => {
    assert.ok(owners.length > 0);
    for (const { dir, path, wraps } of owners) {
      assert.deepEqual(Object.keys(readCoverage(path)).sort(), wraps.map(coverageKey).sort(), dir);
    }
  });

  it("have only the entries and the decisions of the homes of the package", () => {
    const ownerOf = entriesOwners(owners);
    for (const { dir, path, wraps } of owners) {
      assert.deepEqual(foreignKeyProblems(dir, UNWRAPPED_FILE, readHomes(path, UNWRAPPED_FILE), wraps.map(coverageKey), "a wrap"), []);
      for (const home of Object.keys(readHomes(path, ENTRIES_FILE))) assert.equal(ownerOf.get(home), dir);
    }
  });

  it("use each shared kind", () => {
    const kinds = readKinds<KindDecision>(root);
    const used = (file: string): Set<string> => usedKindsOf(owners.map(({ path }) => readHomes<UnwrappedEntry>(path, file)));
    assert.deepEqual(kindProblems(kinds.unwrapped, used(UNWRAPPED_FILE), ITEM_ID), []);
    assert.deepEqual(kindProblems(kinds.entries, used(ENTRIES_FILE), ITEM_ID), []);
  });

  it("have no file at the root of the repository", () => {
    for (const file of [COVERAGE_FILE, UNWRAPPED_FILE, ENTRIES_FILE, PROGRAMS_FILE]) assert.equal(existsSync(join(root, file)), false, file);
  });
});

describe("the files of the records", () => {
  const folder = (t: { after(fn: () => void): void }): string => {
    const path = mkdtempSync(join(tmpdir(), "wrap-records-"));
    t.after(() => rmSync(path, { recursive: true, force: true }));
    return path;
  };

  it("give an empty record for a package with no file", (t) => {
    const path = folder(t);
    assert.deepEqual(readCoverage(path), {});
    assert.deepEqual(readHomes(path, UNWRAPPED_FILE), {});
    assert.deepEqual(readPrograms(path), []);
    assert.deepEqual(readKinds(path), { unwrapped: {}, entries: {} });
  });

  it("keep the values, write the keys in order and remove the file of an empty list", (t) => {
    const path = folder(t);
    writeCoverage(path, { "@scope/home/b": { procedures: 1 }, "@scope/home": { procedures: 2 } });
    assert.deepEqual(Object.entries(readCoverage(path)), [["@scope/home", { procedures: 2 }], ["@scope/home/b", { procedures: 1 }]]);
    writeHomes(path, UNWRAPPED_FILE, { "@scope/home": { fn: { kind: "callback", reason: "x" } } });
    assert.deepEqual(readHomes(path, UNWRAPPED_FILE), { "@scope/home": { fn: { kind: "callback", reason: "x" } } });
    writeHomes(path, UNWRAPPED_FILE, {});
    assert.equal(existsSync(join(path, UNWRAPPED_FILE)), false);
    writePrograms(path, [{ name: "b" }, { name: "a" }]);
    assert.deepEqual(readPrograms(path), [{ name: "b" }, { name: "a" }]);
  });

  it("gives the entry decisions of a home to the package of its root entry, else to its first package", () => {
    const wrap = (dir: string, home: string, entry: string): RecordOwner => ({ dir, path: dir, wraps: [{ home, entry }] });
    const owners = [wrap("z-root", "@scope/home", "."), wrap("a-part", "@scope/home", "./part"), wrap("y", "@scope/other", "./y"), wrap("b", "@scope/other", "./b")];
    assert.deepEqual([...entriesOwners(owners)].sort(), [["@scope/home", "z-root"], ["@scope/other", "b"]]);
  });

  it("names a key of a record that is not a key of its package", () => {
    const problems = foreignKeyProblems("home", UNWRAPPED_FILE, { "@scope/home": {}, "@scope/other": {} }, ["@scope/home"], "a wrap");
    assert.equal(problems.length, 1);
    assert.match(problems[0]!, /^packages\/home\/wraps\.unwrapped\.json: @scope\/other is not a wrap of the package/);
  });

  it("names a kind that nothing uses, and a kind with no reason or a bad item", () => {
    const problems = kindProblems({ idle: { item: "an-item", reason: "x" }, blank: { item: "Bad Item", reason: " " } }, new Set(["blank"]), ITEM_ID);
    assert.deepEqual(problems, [
      "wraps.kinds.json: no entry has the kind idle. Remove the kind",
      "wraps.kinds.json: the kind blank has no reason",
      'wraps.kinds.json: the kind blank has the item "Bad Item", which is not an item id',
    ]);
  });
});

describe("coveringProblems", () => {
  const kinds = { other: { coveredBy: "manifest" }, hand: { coveredBy: "source" }, callback: {} } as const;
  const sources = ['.path(["geo", "geohash"])', 'parser("parseLatLon", parseLatLon)'];
  const proofs = { manifest: (name: string) => name === "text.countOf", source: (name: string) => namesProcedure(sources, name) };
  const problemsOf = (entry: { kind?: string; procedure?: string }): string[] => coveringProblems("list.json", { "@scope/home": { fn: entry } }, kinds, proofs);

  it("gives no problem when the procedure of each entry exists", () => {
    assert.deepEqual(problemsOf({ kind: "other", procedure: "text.countOf" }), []);
    assert.deepEqual(problemsOf({ kind: "hand", procedure: "geo.geohash" }), []);
    assert.deepEqual(problemsOf({ kind: "hand", procedure: "geo.parseLatLon" }), []);
    assert.deepEqual(problemsOf({ kind: "callback" }), []);
    assert.deepEqual(problemsOf({}), []);
  });

  it("gives a problem for a procedure that does not exist", () => {
    assert.deepEqual(problemsOf({ kind: "other", procedure: "text.gone" }), ["list.json: the entry @scope/home fn names the procedure text.gone, and no manifest of the wraps has it"]);
    assert.deepEqual(problemsOf({ kind: "hand", procedure: "geo.gone" }), ["list.json: the entry @scope/home fn names the procedure geo.gone, and the source of the package does not have it"]);
  });

  it("gives a problem for an entry of a covered kind with no procedure, and for a procedure of another kind", () => {
    assert.deepEqual(problemsOf({ kind: "hand" }), ["list.json: the entry @scope/home fn has the kind hand and names no procedure. Add the field procedure"]);
    assert.match(problemsOf({ kind: "callback", procedure: "a.b" })[0]!, /names the procedure a\.b, and no procedure covers a function of its kind/);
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

describe("the output fields with no description of the repository", () => {
  it("holds a count for each wrap in wraps.coverage.json, and no manifest of the commit is above it", () => {
    // The check counts the manifests of the generator after the build. This test counts the
    // manifests of the commit, so it runs with no build.
    const problems: string[] = [];
    let wraps = 0;
    for (const { dir, path } of workspacePackages()) {
      if (!existsSync(join(path, "wrap.json"))) continue;
      wraps += 1;
      const wrap = JSON.parse(readFileSync(join(path, "wrap.json"), "utf8")) as WrapFile;
      const source = readFileSync(join(path, wrap.manifest), "utf8");
      const manifest = JSON.parse(source.slice(source.indexOf("= {") + 2).trim().replace(/;$/, "")) as Parameters<typeof undescribedOutputFields>[0];
      const key = coverageKey(wrap);
      const ratchet = readCoverage<Coverage>(path);
      const held = ratchet[key]?.undescribed;
      const fields = undescribedOutputFields(manifest);
      if (held === undefined) problems.push(`packages/${dir}: no count for ${key}`);
      else if (fields.length > held) problems.push(undescribedProblem(`packages/${dir}`, key, fields, held));
    }
    assert.ok(wraps > 0);
    assert.deepEqual(problems, []);
  });

  it("names the home, the two counts and each field in the problem", () => {
    assert.equal(
      undescribedProblem("packages/home", "@scope/home", ["orient.sign", "orient.stage"], 1),
      "packages/home: @scope/home has 2 output fields with no description, above the ratchet of 1. Add a doc comment to the field in the home: orient.sign, orient.stage",
    );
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

  it("gives a problem for a program in the folder of a package that does not have its root call", () => {
    const programs = [{ ...program("one", ["statistics", "median"], ["generators", "deriveSeed"]), dir: "generators" }];
    assert.deepEqual(programUseProblems(programs, wraps), [
      "packages/generators/wraps.programs.json: the root call of the program one is a procedure of packages/statistics. Move the program to packages/statistics/wraps.programs.json",
    ]);
    assert.deepEqual(programUseProblems([{ ...programs[0]!, dir: "statistics" }], wraps), []);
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

describe("the runtime entries of a home", () => {
  it("lists the entries with a JavaScript file, and skips patterns, stylesheets, JSON files and package.json", () => {
    const manifest = {
      exports: {
        ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
        "./graph": { types: "./dist/graph.d.ts", import: "./dist/graph.js" },
        "./types-only": { types: "./dist/only.d.ts" },
        "./features.json": "./features.json",
        "./shell.css": "./dist/shell.css",
        "./dependencies/*": "./dependencies/*.json",
        "./package.json": "./package.json",
      },
    };
    assert.deepEqual(runtimeEntriesOf(manifest), [".", "./graph"]);
  });

  it("gives the entry . of a package with no exports map and a main", () => {
    assert.deepEqual(runtimeEntriesOf({ main: "dist/index.js" }), ["."]);
    assert.deepEqual(runtimeEntriesOf({}), []);
  });

  it("joins the wrap packages of one home", () => {
    const manifest = { exports: { ".": "./a.js", "./b": "./b.js", "./c": "./c.js" } };
    const homes = homeEntriesOf([
      { home: "@scope/home", entry: "./b", homeManifest: manifest },
      { home: "@scope/home", entry: ".", homeManifest: manifest },
    ]);
    assert.deepEqual(homes, [{ home: "@scope/home", runtime: [".", "./b", "./c"], wrapped: [".", "./b"] }]);
  });
});

describe("entryProblems", () => {
  const home = { home: "@scope/home", runtime: [".", "./layers", "./testing"], wrapped: ["."] };
  const list: EntryDecisions = {
    kinds: { callback: { item: "callback-inputs", reason: "A function is an input." } },
    homes: {
      "@scope/home": {
        "./layers": { kind: "callback", reason: "Its compose takes and gives functions." },
        "./testing": { item: "wrap-testing-entry", reason: "A later wrap covers it." },
      },
    },
  };

  it("gives no problem when each runtime entry has a wrap package or a decision", () => {
    assert.deepEqual(entryProblems(list, [home]), []);
  });

  it("fails for a new entry with no wrap package and no decision", () => {
    const problems = entryProblems(list, [{ ...home, runtime: [...home.runtime, "./new"] }]);
    assert.equal(problems.length, 1);
    assert.match(problems[0]!, /@scope\/home exports the entry \.\/new with no wrap package and no decision/);
  });

  it("fails for a decision of an entry that a wrap package covers, or that the home does not export", () => {
    const problems = entryProblems(list, [{ ...home, wrapped: [".", "./testing"], runtime: [".", "./testing"] }]).filter((problem) => /stale/.test(problem));
    assert.equal(problems.length, 2);
    assert.match(problems[0]!, /\.\/layers is stale: @scope\/home has no runtime entry/);
    assert.match(problems[1]!, /\.\/testing is stale: a wrap package covers the entry now/);
  });

  it("fails for a decision with no reason, no item, a bad item or an unknown kind", () => {
    const bad: EntryDecisions = {
      kinds: {},
      homes: {
        "@scope/home": {
          "./layers": { item: "Bad Item", reason: " " },
          "./testing": { kind: "missing", reason: "x" },
        },
      },
    };
    const problems = entryProblems(bad, [home]);
    assert.ok(problems.some((problem) => /layers has no reason/.test(problem)));
    assert.ok(problems.some((problem) => /not an item id/.test(problem)));
    assert.ok(problems.some((problem) => /the kind missing, which is not in kinds/.test(problem)));
    assert.deepEqual(entryProblems({ kinds: {}, homes: { "@scope/home": { "./layers": { reason: "x" } } } }, [{ ...home, runtime: [".", "./layers"] }]).length, 1);
  });

  it("fails for a home with no wrap package and for a kind that nothing uses", () => {
    const problems = entryProblems({ kinds: { idle: { item: "idle-item", reason: "x" } }, homes: { "@scope/gone": { "./a": { item: "an-item", reason: "x" } } } }, []);
    assert.deepEqual(problems.map((problem) => problem.replace(/^wraps\.(entries|kinds)\.json: /, "")), [
      "the home @scope/gone has no wrap package. Remove its decisions",
      "no entry has the kind idle. Remove the kind",
    ]);
  });
});

describe("rootEntryProblems", () => {
  const one = (): number => 1;
  const two = (): number => 2;
  const exportsOf: Record<string, Readonly<Record<string, unknown>>> = {
    ".": { one, two },
    "./same": { one, LIMIT: 3 },
    "./more": { one, three: () => 3 },
    // The same name, but another function
    "./other": { two: () => 2 },
  };
  const load: LoadEntry = async (_home, entry) => exportsOf[entry];
  const covers = (kind: string): boolean => kind === "root-entry";
  const decided = (entry: string, kind = "root-entry"): EntryDecisions => ({ kinds: {}, homes: { "@scope/home": { [entry]: { kind, reason: "x" } } } });

  it("accepts an entry when the root entry has each of its functions", async () => {
    assert.deepEqual(await rootEntryProblems(decided("./same"), covers, load), []);
  });

  it("names a function that only the entry has", async () => {
    assert.deepEqual(await rootEntryProblems(decided("./more"), covers, load), [
      "wraps.entries.json: the root entry of @scope/home does not cover three of ./more. Wrap the entry, or change its decision",
    ]);
  });

  it("names a function with the name of a root function and another body", async () => {
    const problems = await rootEntryProblems(decided("./other"), covers, load);
    assert.equal(problems.length, 1);
    assert.match(problems[0]!, /does not cover two of \.\/other/);
  });

  it("reads no entry with a decision of another kind, and gives no problem for a stale entry", async () => {
    assert.deepEqual(await rootEntryProblems(decided("./more", "node-only"), covers, async () => assert.fail("no load")), []);
    assert.deepEqual(await rootEntryProblems(decided("./gone"), covers, load), []);
  });
});

describe("prunedEntries and entriesReport", () => {
  const home = { home: "@scope/home", runtime: [".", "./a", "./b"], wrapped: ["."] };
  const list: EntryDecisions = {
    kinds: { open: { item: "an-item", reason: "x" }, idle: { item: "idle-item", reason: "x" } },
    homes: {
      "@scope/home": { "./a": { kind: "open", reason: "x" }, ".": { item: "old-item", reason: "x" }, "./gone": { item: "old-item", reason: "x" } },
      "@scope/other": { "./z": { item: "old-item", reason: "x" } },
    },
  };

  it("removes the stale decisions and the unknown homes", () => {
    const { homes: kept, removed } = prunedEntries(list, [home]);
    assert.deepEqual(Object.keys(kept["@scope/home"]!), ["./a"]);
    assert.deepEqual(removed, ["@scope/home .", "@scope/home ./gone", "@scope/other (the home has no wrap package)"]);
  });

  it("lists the wrapped, decided and open entries of each home", () => {
    assert.deepEqual(entriesReport(list, [home]), ["@scope/home: 3 runtime entries; wrapped .; decided ./a; OPEN ./b"]);
  });
});

describe("the entries of the wrapped homes of the repository", () => {
  it("each runtime entry of each wrapped home has a wrap package or a decision in wraps.entries.json", () => {
    // The check reads the exports map of each home in node_modules, so it needs the install and no build.
    const wraps = [];
    for (const { path } of workspacePackages()) {
      if (!existsSync(join(path, "wrap.json"))) continue;
      // One wrap.json can wrap many entries of its home
      for (const wrap of wrapEntriesOf(JSON.parse(readFileSync(join(path, "wrap.json"), "utf8")) as WrapFile)) {
        const folder = wrap.home === (JSON.parse(readFileSync(join(path, "package.json"), "utf8")) as { name: string }).name ? path : join(path, "node_modules", ...wrap.home.split("/"));
        const homeManifest = JSON.parse(readFileSync(join(folder, "package.json"), "utf8")) as Record<string, unknown>;
        wraps.push({ home: wrap.home, entry: wrap.entry ?? ".", homeManifest });
      }
    }
    assert.ok(wraps.length > 0);
    const list: EntryDecisions = {
      kinds: readKinds<KindDecision>(root).entries,
      homes: Object.assign({}, ...repositoryOwners().map(({ path }) => readHomes<UnwrappedEntry>(path, ENTRIES_FILE))) as EntryDecisions["homes"],
    };
    assert.deepEqual(entryProblems(list, homeEntriesOf(wraps)), []);
  });
});
