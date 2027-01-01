/**
 * This script calls each file procedure of the built package `@procedures/fs` on the running Node.js.
 *
 * The packages promise `node >=22`, and the test runner needs a later Node.js 22. So the tests cannot show that 22.0.0
 * works. This script has no test runner. The first version of the promise does not read TypeScript, so a later Node.js
 * writes the script without its types first:
 *
 *     node scripts/oldest-node.ts --write scripts/oldest-node.mjs     # on a Node.js that reads TypeScript
 *     node scripts/oldest-node.mjs --oldest                           # on the first version of the promise
 *
 * With `--oldest`, the script fails on each other version than the first one of the field `engines` of the package.
 * It imports no other file of the repository before the build, so the written script is one file.
 */

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

/** The parts of the build that the script uses. It loads the build by paths, so this file has no import of a package. */
interface AnyProcedure {
  readonly path: readonly string[];
}
interface ProcedureModule {
  readonly procedures: readonly AnyProcedure[];
}
interface FsEntry {
  readonly fsModule: ProcedureModule;
  createFsModule(options: object): ProcedureModule;
}
interface ClientEntry {
  invokeProcedure(procedure: AnyProcedure, input: object): Promise<unknown>;
  outputValue(output: unknown): Promise<unknown>;
}

/** The output of a call. Each row checks the fields that it reads. */
type Output = any;
/** The key of a procedure, its input, and the check of its output. */
type Row = readonly [key: string, input: object, check: (out: Output) => void];

const PACKAGE = fileURLToPath(new URL("../packages/client-fs/", import.meta.url));

/** This function gives the first version of a range such as `>=22` or `>=22.4`. */
export function firstVersion(range: string): string {
  const version = /^>=\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(range.trim());
  if (version === null) throw new Error(`The range ${JSON.stringify(range)} has no first version that this script reads`);
  return version.slice(1).map((part) => part ?? "0").join(".");
}

/** The calls in their order. Each row has the procedure, its input, and the check of its output. */
const callsIn = (folder: string): readonly Row[] => {
  const at = (...names: string[]): string => join(folder, ...names);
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
export async function callEach(): Promise<string[]> {
  const { createFsModule, fsModule } = (await import(pathToFileURL(join(PACKAGE, "dist", "module.js")).href)) as FsEntry;
  const { invokeProcedure, outputValue } = (await import(pathToFileURL(join(PACKAGE, "node_modules", "@procedures", "client", "dist", "index.js")).href)) as ClientEntry;
  const called = new Set<string>();
  const procedureOf = (module: ProcedureModule, key: string): AnyProcedure => {
    const found = module.procedures.find((procedure) => procedure.path.join(".") === key);
    assert.ok(found, `The package has no ${key}`);
    return found;
  };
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
        for await (const _change of (watch as { items: AsyncIterable<unknown> }).items) break;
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

/** This function writes this script without its types to `file`. */
export async function writePlain(file: string): Promise<void> {
  // The first version of the promise has no such function, so the import is here and not at the top
  const { stripTypeScriptTypes } = await import("node:module");
  writeFileSync(file, stripTypeScriptTypes(readFileSync(fileURLToPath(import.meta.url), "utf8")));
}

/** This function starts the calls. With `oldest`, the Node.js must be the first version of the promise. */
async function main(oldest: boolean): Promise<void> {
  const first = firstVersion(JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8")).engines.node as string);
  if (oldest) assert.equal(process.versions.node, first, `The package promises Node.js ${first}, so this lane must run it`);
  assert.deepEqual(await callEach(), [], "These procedures have no call in this script");
  process.stdout.write(`Each file procedure works on Node.js ${process.versions.node}. The first version of the promise is ${first}.\n`);
}

// `import.meta.main` came in a later Node.js 22
if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({ options: { oldest: { type: "boolean" }, write: { type: "string" } } });
  if (values.write === undefined) await main(values.oldest === true);
  else await writePlain(values.write);
}
