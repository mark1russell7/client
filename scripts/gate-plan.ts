// The timed gates that a pull request needs (.github/workflows/gates.yml).
//
// A timed gate measures a program, so its inputs are the files that the program loads. This script
// computes them, so no person keeps a list of paths. For each gate:
//
//   1. It reads the workflow of the gate and the local actions of that workflow. The files that they
//      name are the entries, for example `bench/speed-run.ts`.
//   2. esbuild bundles the entries from the source of each package. A file that puts no code in the
//      bundle is not an input: a type or an export that the gate does not use. A file that only exports from
//      other files is an input when one of them is, because it chooses the code.
//   3. A bench names more files in its text, for example the child that it starts. They are entries too.
//   4. A deleted program of the folder of the gate is an input, because a text can still name it. With a deleted
//      file that an import still names, the build fails.
//   5. A change of the lock file is an input when it changes a package that the bundle imports.
//   6. A new pin of an action of GitHub or of the template is no input. These actions set up the runner, keep the records
//      and read the results of the jobs. They change no measured program, and the template tests each one of them.
//
// The gate starts when the pull request changes an input. Start it on the merge commit of a pull
// request: node scripts/gate-plan.ts. It compares HEAD with its first parent. Each gate that starts
// goes to the output `gates`, and the summary of the job gives the reason.
// With --list, it prints the inputs of each gate and reads no change.
//
// The shared action `select` of the template cannot do this work: a change of the lock file or of a
// workflow selects everything there, and 36 of the last 40 changes of main have such a file.
// The tests: node --test scripts/gate-plan.test.ts.

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { build, type Metafile, type Plugin } from "esbuild";
import { readCommandLine } from "./lib/command-line.ts";
import { root, workspacePackages, type WorkspacePackage } from "./lib/workspace.ts";

/** One timed gate. Its id is the name of its workflow file and of its job in `gates.yml`. */
export interface Gate {
  readonly id: string;
  /** The folder that the commands of the workflow start in. */
  readonly folder: string;
  /** More entries: a file whose name the workflow and the bench do not write in full. */
  readonly entries?: readonly string[];
  /** The start of each path that can start the gate. With it, the lock file starts no gate. Without it, each input can. */
  readonly within?: readonly string[];
}

export const GATES: readonly Gate[] = [
  // The gate compares the store with a copy of itself, so only its bench can change the result.
  // The bench writes the names of the two children from the name of the suite
  {
    id: "store-gate-spread",
    folder: "packages/client-mongo",
    entries: ["packages/client-mongo/bench/read-arm.ts", "packages/client-mongo/bench/write-arm.ts"],
    within: ["packages/client-mongo/bench/", ".github/"],
  },
  { id: "event-fan-out", folder: "packages/client" },
  // The cells test the WebSocket code, and each night they test the full client. A pull request starts them for that code only.
  {
    id: "harness",
    folder: "harness/procedures-subject",
    entries: ["harness/procedures-subject/client-ws.ts", "harness/procedures-subject/server-ws.ts"],
    within: ["harness/", ".github/", "packages/client/src/adapters/websocket/"],
  },
  { id: "workflow-speed", folder: "packages/workflow" },
  { id: "page-speed", folder: "packages/pages" },
  { id: "schema-change-speed", folder: "packages/datastore" },
  { id: "driver-speed", folder: "packages/datastore" },
  // The gate holds one fix in the storage and its contract. The other cases of the contract run in CI
  { id: "mongo-contract-repeat", folder: "packages/client-mongo", within: ["packages/client-mongo/", "packages/client-collections/", ".github/"] },
  { id: "eventlog-gates", folder: "packages/eventlog" },
  { id: "live-query-delay", folder: "packages/datastore" },
  // The tests of the log on real servers of NATS, Redis and Kafka, the bench of each backend, and the live query of the
  // datastore that moves between the backends
  {
    id: "event-brokers",
    folder: "packages/eventlog",
    entries: ["packages/datastore/src/eventlog/backend-live-source.test.ts"],
    within: ["packages/eventlog/", "packages/datastore/src/eventlog/", ".github/"],
  },
  // The gate times the install and the start of a bin, and its script knows the bin only by its name. The manifest decides
  // what npx installs. The bin also loads the client, but a change of that source changes the installed files very little
  {
    id: "mcp-cold-start",
    folder: "packages/client-mcp",
    entries: ["packages/client-mcp/src/bin.ts", "packages/client-mcp/scripts/build.ts", "packages/client-mcp/package.json"],
    within: ["packages/client-mcp/", "scripts/", ".github/"],
  },
];

/** The inputs of a gate: files from the root of the repository, and names of npm packages. */
export interface GateInputs {
  readonly files: ReadonlySet<string>;
  readonly packages: ReadonlySet<string>;
}

const LOCKFILE = "pnpm-lock.yaml";
const CODE = /\.tsx?$/;
const REEXPORT = /^export (?!type)[^;"']*\bfrom\b/m;
const NAMED_FILE = /[\w.@-]*(?:\/[\w.@-]+)*\.(?:tsx?|js|json|sh|yml)\b|[\w.-]*Dockerfile\b/g;
const LOCAL_ACTION = /uses: \.\/(\.github\/actions\/[\w-]+)/g;

const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

/** The source file of a built file: `src/a.ts` for `dist/a.js`, and the path itself when no source is there. */
function sourceOf(file: string): string {
  const source = file.replace(/([\\/])dist([\\/])/, "$1src$2").replace(/(?:\.d\.ts|\.js)$/, ".ts");
  return [source, `${source}x`].find(isFile) ?? file;
}

/** The files that a text names, from the root of the repository. Each name is relative to one of the folders. A `package.json` is no program. */
function filesNamed(text: string, folders: readonly string[], cwd: string): string[] {
  const names = new Set([...text.matchAll(NAMED_FILE)].map(([name]) => name.replace(/^\/+/, "")));
  const found = [...names].flatMap((name) => folders.map((folder) => posix.join(folder, name)));
  return found.filter((path) => path.includes("/") && !path.startsWith("..") && !path.endsWith("/package.json") && isFile(join(cwd, path)));
}

/** The workflow of a gate and each local action that it uses, also through another action. */
function workflowFiles(gate: Gate, cwd: string): string[] {
  const files = [`.github/workflows/${gate.id}.yml`];
  for (const file of files) {
    for (const [, action] of readFileSync(join(cwd, file), "utf8").matchAll(LOCAL_ACTION)) {
      const path = `${action}/action.yml`;
      if (!files.includes(path)) files.push(path);
    }
  }
  return files;
}

/** The name of the package in an import: `@scope/name` for `@scope/name/entry`. */
function packageName(specifier: string): string {
  return specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");
}

/** This plugin gives the source of each workspace package, and keeps each npm package out of the bundle. */
function sourcePlugin(workspace: ReadonlyMap<string, WorkspacePackage>, npm: Set<string>): Plugin {
  return {
    name: "workspace-source",
    setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path, resolveDir, kind }) => {
        if (kind === "entry-point") return undefined;
        if (path.startsWith(".")) {
          const file = sourceOf(join(resolveDir, path));
          return isFile(file) ? { path: file } : undefined;
        }
        const name = packageName(path);
        const found = workspace.get(name);
        if (found === undefined) {
          if (!path.startsWith("node:")) npm.add(name);
          return { path, external: true };
        }
        const { exports = {}, sideEffects } = found.manifest;
        const target = typeof exports === "string" ? exports : exports[`.${path.slice(name.length)}`];
        const conditions = target as { import?: unknown; default?: unknown } | string | undefined;
        const built = typeof conditions === "object" ? (conditions.import ?? conditions.default) : conditions;
        if (typeof built !== "string") return { errors: [{ text: `${name} has no entry for ${path}` }] };
        const file = sourceOf(join(found.path, built));
        // A list names the files that have an effect, and the entry can be one of them, thus only `false` cuts the import
        return { path: file, sideEffects: sideEffects !== false };
      });
    },
  };
}

/** The files with code in the bundle of the entries, and the files that choose it with `export … from`. */
async function bundledFiles(entries: readonly string[], cwd: string, plugin: Plugin): Promise<string[]> {
  if (entries.length === 0) return [];
  const { metafile }: { metafile: Metafile } = await build({
    entryPoints: [...entries],
    absWorkingDir: cwd,
    bundle: true,
    write: false,
    metafile: true,
    platform: "node",
    format: "esm",
    logLevel: "silent",
    outdir: join(cwd, "gate-plan-out"),
    plugins: [plugin],
  });
  const used = new Set(Object.values(metafile.outputs).flatMap(({ inputs }) => Object.keys(inputs).filter((file) => inputs[file]!.bytesInOutput > 0)));
  const barrels = Object.keys(metafile.inputs).filter((file) => !used.has(file) && REEXPORT.test(readFileSync(join(cwd, file), "utf8")));
  for (let size = -1; size !== used.size; ) {
    size = used.size;
    for (const file of barrels) if (metafile.inputs[file]!.imports.some(({ path }) => used.has(path))) used.add(file);
  }
  return [...used];
}

/** This function gives the inputs of a gate from its workflow and from the imports of its entries. */
export async function inputsOf(gate: Gate, cwd: string = root, workspace: readonly WorkspacePackage[] = workspacePackages()): Promise<GateInputs> {
  const byName = new Map(workspace.flatMap((found) => (found.manifest.name === undefined ? [] : [[found.manifest.name, found] as const])));
  const packages = new Set<string>();
  const plugin = sourcePlugin(byName, packages);
  const files = new Set(workflowFiles(gate, cwd));
  let next = [...(gate.entries ?? []), ...[...files].flatMap((file) => filesNamed(readFileSync(join(cwd, file), "utf8"), [gate.folder, "."], cwd))];
  if (!next.some((file) => CODE.test(file) || file.endsWith(".sh"))) throw new Error(`${gate.id}: its workflow names no program`);
  while (next.length > 0) {
    const bundled = await bundledFiles(next.filter((file) => CODE.test(file)), cwd, plugin);
    const added = [...new Set([...next, ...bundled])].filter((file) => !files.has(file));
    for (const file of added) files.add(file);
    // Only a file of the gate starts a program: a name in the source of a package is text
    const own = added.filter((file) => file.startsWith(`${gate.folder}/`) && !file.startsWith(`${gate.folder}/src/`) && /\.(?:tsx?|sh)$/.test(file));
    next = [...new Set(own.flatMap((file) => filesNamed(readFileSync(join(cwd, file), "utf8"), [gate.folder, posix.dirname(file)], cwd)))].filter((file) => !files.has(file));
  }
  return { files, packages };
}

/** This function gives the npm packages whose version a diff of the lock file changes. */
export function lockedPackages(diff: string): Set<string> {
  const names = [...diff.matchAll(/^[+-] {2}'?(@?[^@\s']+)@[^\s]*:/gm)].map(([, name]) => name!);
  return new Set(names);
}

/** The pin of an action of GitHub, or of a shared action of the template. A shared workflow is not in the pattern. */
const ACTION_PIN = /(\buses: (?:actions|mark1russell7\/template\/\.github\/actions)\/[\w-]+)@[0-9a-f]{40}\b.*$/gm;

/** This function tells that a workflow or an action changed only the pins of these actions. */
export function actionPinsOnly(path: string, before: string, after: string): boolean {
  return path.startsWith(".github/") && before.replace(ACTION_PIN, "$1") === after.replace(ACTION_PIN, "$1");
}

/** This function gives the reason to start a gate: the first input that changed, or undefined. */
export function reasonOf(gate: Gate, inputs: GateInputs, changed: readonly string[], locked: ReadonlySet<string>): string | undefined {
  const allowed = (path: string): boolean => gate.within === undefined || gate.within.some((start) => path.startsWith(start));
  const file = changed.find((path) => inputs.files.has(path) && allowed(path));
  if (file !== undefined) return file;
  if (gate.within !== undefined) return undefined;
  const name = [...inputs.packages].find((found) => locked.has(found));
  return name === undefined ? undefined : `${name} in ${LOCKFILE}`;
}

/** The deleted programs of the folder of a gate, without its source: an import of a deleted source file fails the build. */
function deletedPrograms(gate: Gate, changed: readonly string[], cwd: string): string[] {
  return changed.filter((path) => path.startsWith(`${gate.folder}/`) && !path.startsWith(`${gate.folder}/src/`) && /\.(?:tsx?|sh)$/.test(path) && !isFile(join(cwd, path)));
}

/** This function gives the reason of each gate for the change from a base to a head. */
export async function planOf(changed: readonly string[], locked: ReadonlySet<string>, gates: readonly Gate[] = GATES, cwd: string = root): Promise<Map<string, string | undefined>> {
  const workspace = workspacePackages();
  const plan = gates.map(async (gate) => {
    const { files, packages } = await inputsOf(gate, cwd, workspace);
    const inputs = { files: new Set([...files, ...deletedPrograms(gate, changed, cwd)]), packages };
    return [gate.id, reasonOf(gate, inputs, changed, locked)] as const;
  });
  return new Map(await Promise.all(plan));
}

if (import.meta.main) {
  const line = readCommandLine(process.argv.slice(2), { switches: ["list"], positionals: 2 }, "node scripts/gate-plan.ts [<base> <head>] [--list]");
  if (line.on("list")) {
    for (const gate of GATES) {
      const { files, packages } = await inputsOf(gate);
      process.stdout.write(`${gate.id}\n${[...files].sort().map((file) => `  ${relative(".", file)}\n`).join("")}  npm: ${[...packages].sort().join(" ")}\n`);
    }
  } else {
    // HEAD is the merge of the pull request, and its first parent is the base of that merge
    const [base = "HEAD^1", head = "HEAD"] = line.positionals;
    const git = (...args: string[]): string => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 2 ** 28 });
    const read = (commit: string, path: string): string => (git("ls-tree", "--name-only", commit, "--", path) === "" ? "" : git("show", `${commit}:${path}`));
    const changed = git("diff", "--name-only", "--no-renames", base, head).split("\n")
      .filter((path) => path !== "" && !(path.startsWith(".github/") && actionPinsOnly(path, read(base, path), read(head, path))));
    const locked = lockedPackages(changed.includes(LOCKFILE) ? git("diff", "--unified=0", base, head, "--", LOCKFILE) : "");
    const plan = await planOf(changed, locked);
    const lines = [...plan].map(([id, reason]) => `| ${id} | ${reason === undefined ? "no" : "yes"} | ${reason ?? "no input changed"} |`);
    const table = ["| Gate | Starts | Reason |", "| --- | --- | --- |", ...lines, ""].join("\n");
    process.stdout.write(table);
    const { GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
    if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, table);
    if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `gates=${[...plan].filter(([, reason]) => reason !== undefined).map(([id]) => id).join(" ")}\n`);
  }
}
