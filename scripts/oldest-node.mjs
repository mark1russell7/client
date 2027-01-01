/**
 * This script calls each file procedure of the built package `@procedures/fs` on the running Node.js.
 *
 * The packages promise `node >=22`, and the test runner needs a later Node.js 22. So the tests cannot show that 22.0.0
 * works. This script has no test runner and no types, so the first version of the promise can start it:
 *
 *     node scripts/oldest-node.mjs --oldest
 *
 * With `--oldest`, the script fails on each other version than the first one of the field `engines` of the package.
 */

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PACKAGE = fileURLToPath(new URL("../packages/client-fs/", import.meta.url));

/** This function gives the first version of a range such as `>=22` or `>=22.4`. */
export function firstVersion(range) {
  const version = /^>=\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(range.trim());
  if (version === null) throw new Error(`The range ${JSON.stringify(range)} has no first version that this script reads`);
  return version.slice(1).map((part) => part ?? "0").join(".");
}

/** The calls in their order. Each row has the procedure, its input, and the check of its output. */
const callsIn = (folder) => {
  const at = (...names) => join(folder, ...names);
  return [
    ["fs.mkdir", { path: at("sub", "deep"), recursive: true }, () => {}],
    ["fs.write", { path: at("a.txt"), content: "one" }, (out) => assert.equal(out.bytesWritten, 3)],
    ["fs.write", { path: at("sub", "b.txt"), content: "two", mode: "create" }, (out) => assert.equal(out.bytesWritten, 3)],
    ["fs.write.json", { path: at("sub", "deep", "c.json"), value: { three: 3 } }, () => {}],
    ["fs.read", { path: at("a.txt") }, (out) => assert.equal(out.content, "one")],
    ["fs.read.json", { path: at("sub", "deep", "c.json") }, (out) => assert.deepEqual(out.data, { three: 3 })],
    ["fs.exists", { path: at("nothing") }, (out) => assert.equal(out.exists, false)],
    ["fs.stat", { path: at("a.txt") }, (out) => assert.equal(out.size, 3)],
    ["fs.hash", { path: at("a.txt"), algorithm: "md5" }, (out) => assert.equal(out.hash, "f97c5d29941bfb1b2fdab0874906ab82")],
    ["fs.copy", { src: at("sub"), dest: at("copy"), recursive: true }, () => {}],
    ["fs.move", { src: at("copy"), dest: at("moved") }, () => {}],
    ["fs.readdir", { path: folder, recursive: true, includeStats: true }, (out) => assert.equal(out.entries.length, 9)],
    // On Node.js 22.0 to 22.13, the search of node:fs refused the list of the ignore patterns
    ["fs.glob", { pattern: "**/*.{txt,json}", cwd: folder, ignore: ["moved/**"] }, (out) => assert.deepEqual(out.matches, ["a.txt", "sub/b.txt", "sub/deep/c.json"])],
    ["fs.glob", { pattern: "**", cwd: folder, dot: true }, (out) => assert.equal(out.matches.length, 9)],
    ["fs.rm", { path: at("moved"), recursive: true }, () => {}],
    ["fs.temp", { prefix: "oldest-" }, (out) => rmSync(out.path, { recursive: true })],
  ];
};

/** This function starts each call, and it gives the keys of the procedures that had no call. */
export async function callEach() {
  const { createFsModule, fsModule } = await import(pathToFileURL(join(PACKAGE, "dist", "module.js")).href);
  const { invokeProcedure, outputValue } = await import(pathToFileURL(join(PACKAGE, "node_modules", "@procedures", "client", "dist", "index.js")).href);
  const called = new Set();
  const procedureOf = (module, key) => module.procedures.find((procedure) => procedure.path.join(".") === key);
  for (const withRoot of [false, true]) {
    const folder = realpathSync(mkdtempSync(join(tmpdir(), "oldest-node-")));
    const module = withRoot ? createFsModule({ root: folder, limits: { entries: 100 } }) : fsModule;
    try {
      for (const [key, input, check] of callsIn(folder)) {
        check(await outputValue(await invokeProcedure(procedureOf(module, key), input)));
        called.add(key);
      }
      // A pattern over a limit is an error, and a watch gives a change
      await assert.rejects(async () => outputValue(await invokeProcedure(procedureOf(module, "fs.glob"), { pattern: "{a,b}".repeat(11), cwd: folder })), { code: "ERR_FS_PATTERN_TOO_LARGE" });
      const watch = await invokeProcedure(procedureOf(module, "fs.watch"), { path: folder });
      // The write comes again, because the first one can come before the watch looks
      const again = setInterval(() => writeFileSync(join(folder, "change"), String(Date.now())), 50);
      try {
        for await (const _change of watch.items) break;
      } finally {
        clearInterval(again);
      }
      called.add("fs.watch");
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  }
  return fsModule.procedures.map((procedure) => procedure.path.join(".")).filter((key) => !called.has(key));
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const first = firstVersion(JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8")).engines.node);
  if (process.argv.includes("--oldest")) assert.equal(process.versions.node, first, `The package promises Node.js ${first}, so this lane must run it`);
  assert.deepEqual(await callEach(), [], "These procedures have no call in this script");
  process.stdout.write(`Each file procedure works on Node.js ${process.versions.node}. The first version of the promise is ${first}.\n`);
}
