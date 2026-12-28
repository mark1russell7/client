// The package check: the packages as a user gets them from npm.
//
// First, this script checks the held packages (scripts/lib/held-packages.ts): no published package
// needs a held one, and npm has each released package. Then, for each public package of packages/, it:
// 1. packs it with pnpm (pnpm writes the versions of the workspace:* dependencies);
// 2. reads the packed package.json: no workspace: specifier, no git dependency, the metadata. Then it
//    reads the files: the built files, and no test file or local path (scripts/lib/archive.ts);
// 3. checks the tarball with publint --strict and attw (the ESM-only profile);
// 4. installs all the tarballs together in an empty project, as from npm;
// 5. imports each package root, runs a program with the client, and starts the bins.
// A private package of the list of the held packages gets steps 1 to 3 only: no user installs it. A held
// package that is open for its first publish gets all the steps, because the owner publishes it next.
//
// Usage: node scripts/check-packages.ts [--allow-git-deps] [--no-install] [--keep]
// --allow-git-deps: accept the github: dependencies of the general packages (cue, splay)
//   until they are on npm. A release must not have them: npm 12 does not install
//   git dependencies by default.
// --no-install: steps 1 to 3 only.
// --keep: keep the temporary folder, and print its path.
// Start `pnpm build` first: the tarballs hold the built dist/ folders.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readCommandLine } from "./lib/command-line.ts";
import { checkHeldPackages } from "./lib/held-check.ts";
import { groupPackages, readHeldPackages } from "./lib/held-packages.ts";
import { missingFiles, readArchive, strayFiles } from "./lib/archive.ts";
import { gitDependencies, installedCopies, publicPackages, root, run, type Manifest } from "./lib/workspace.ts";

const line = readCommandLine(process.argv.slice(2), { switches: ["allow-git-deps", "no-install", "keep"] }, "node scripts/check-packages.ts [--allow-git-deps] [--no-install] [--keep]");
const allowGitDeps = line.on("allow-git-deps");
const install = !line.on("no-install");
const keep = line.on("keep");

const problems: string[] = [];
const fail = (message: string): void => {
  problems.push(message);
  console.error(`  FAIL ${message}`);
};

/** The standard output and the standard error of a command that `run` started and that failed. */
const outputOf = (error: unknown): string => {
  const { stdout, stderr } = error as { stdout?: string; stderr?: string };
  return `${stdout ?? ""}${stderr ?? ""}`;
};

const work = mkdtempSync(join(tmpdir(), "client-pack-"));
try {
  const packages = publicPackages();
  // The public packages and the held ones. Each one has a version of its own (scripts/release-plan.ts)
  const group = groupPackages();
  const held = readHeldPackages();
  // The held packages. A released package that npm does not have fails the job "publish" of a release,
  // after that job published the other packages.
  const heldCheck = await checkHeldPackages({ npm: true });
  for (const problem of heldCheck.problems) fail(problem);
  for (const warning of heldCheck.warnings) console.log(`::warning title=Held packages::${warning}`);

  // Only the shell package starts a program: the import rule program-start-outside-shell holds the
  // imports of child_process. The analysis of imports does not read node_modules, so this step reads
  // the dependencies of each package (public or private) for the npm packages that start programs.
  const programStarters = ["execa", "cross-spawn", "tinyexec", "nano-spawn"];
  for (const folder of readdirSync(join(root, "packages"))) {
    const file = join(root, "packages", folder, "package.json");
    if (folder === "client-shell" || !existsSync(file)) continue;
    const manifest = JSON.parse(readFileSync(file, "utf8")) as Record<string, Record<string, string> | undefined>;
    for (const field of ["dependencies", "optionalDependencies", "peerDependencies"]) {
      for (const name of programStarters) {
        if (manifest[field]?.[name] !== undefined) fail(`packages/${folder}: ${field} has ${name}, which starts programs. Use the helpers of @procedures/shell/command`);
      }
    }
  }

  console.log(`Packing ${packages.length} public packages and ${group.length - packages.length} private held packages`);

  const tarballs: string[] = [];
  for (const pkg of group) {
    const out = join(work, "tarballs", pkg.dir);
    mkdirSync(out, { recursive: true });
    run("pnpm", ["pack", "--pack-destination", out], pkg.path, true);
    const file = readdirSync(out).find((f) => f.endsWith(".tgz"));
    if (file === undefined) {
      fail(`${pkg.name}: pnpm pack made no tarball`);
      continue;
    }
    const tgz = join(out, file);
    if (pkg.manifest.private !== true) tarballs.push(tgz);

    // The packed manifest
    const files = readArchive(tgz);
    const packed = JSON.parse(files.get("package.json") ?? "{}") as Manifest;
    for (const field of ["dependencies", "peerDependencies", "optionalDependencies"] as const) {
      for (const [dep, spec] of Object.entries(packed[field] ?? {})) {
        if (String(spec).startsWith("workspace:")) fail(`${pkg.name}: ${field}.${dep} is still ${spec}`);
      }
    }
    if (!allowGitDeps) {
      for (const dep of gitDependencies(packed)) {
        fail(`${pkg.name}: ${dep} is a git dependency. Publish the general package, then start scripts/use-npm-general-packages.ts`);
      }
    }
    for (const field of ["license", "repository", "description", "homepage", "author"]) {
      if (!packed[field]) fail(`${pkg.name}: the packed package.json has no ${field}`);
    }
    // Since P9 (2026-10-13) a root registers nothing: only ./register does. This rule agrees with
    // scripts/check-side-effects.ts (roadmap R8: before, it asked a root that imports
    // register.js to keep ./dist/index.js in sideEffects, the rule of the time before P9).
    const index = join(pkg.path, "src", "index.ts");
    if (existsSync(index) && /["']\.\/register\.js["']/.test(readFileSync(index, "utf8"))) {
      fail(`${pkg.name}: src/index.ts imports ./register.js, so an import of the root registers procedures (scripts/check-side-effects.ts)`);
    }
    for (const problem of missingFiles(files)) fail(`${pkg.name}: ${problem}`);
    // A first publish starts clean. A released package had such files before this check, so it gets a warning
    const stray = strayFiles(files);
    if (Object.hasOwn(held, pkg.name)) for (const problem of stray) fail(`${pkg.name}: ${problem}`);
    else if (stray.length > 0) console.log(`::warning title=Archives::${pkg.name}: ${stray[0]}${stray.length > 1 ? ` (and ${stray.length - 1} more)` : ""}`);

    // The tarball as npm and TypeScript read it
    try {
      run("pnpm", ["exec", "publint", "run", tgz, "--strict"], root, true);
    } catch (error) {
      fail(`${pkg.name}: publint\n${outputOf(error)}`);
    }
    try {
      run("pnpm", ["exec", "attw", tgz, "--profile", "esm-only", "--format", "ascii"], root, true);
    } catch (error) {
      fail(`${pkg.name}: attw\n${outputOf(error)}`);
    }
    console.log(`  ok   ${pkg.name}`);
  }

  if (install && problems.length === 0) {
    // An empty project that installs the tarballs, as a user installs the packages from npm
    const app = join(work, "app");
    mkdirSync(app);
    writeFileSync(join(app, "package.json"), JSON.stringify({ name: "client-pack-smoke", private: true, type: "module" }));
    console.log("Installing the tarballs into an empty project");
    // The registry as it was 15 minutes ago: an upstream release that is half published (a package
    // before its dependencies) does not fail the check. On 2026-10-26, better-auth 1.7.14 came 4
    // minutes before its telemetry 1.7.14, and an install in the gap got ETARGET. npm cannot
    // exempt a scope from `--before`, so a dependency that only a younger version satisfies (a
    // fresh package of ours) fails that install. Then one install without the cutoff decides.
    const npmInstall = ["install", "--no-audit", "--no-fund", "--loglevel=error"];
    const before = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    try {
      run("npm", [...npmInstall, `--before=${before}`, ...tarballs], app);
    } catch {
      console.log(`The install with --before=${before} failed: installing again without the cutoff`);
      run("npm", [...npmInstall, ...tarballs], app);
    }

    // Each package root imports and registers nothing. Each register entry registers. The client
    // runs a program (ARCHITECTURE-PROPOSALS-2026-10, P9).
    // The cast keeps the result for an `exports` text: a text has no key "./register".
    const registering = packages.filter((p) => (p.manifest.exports as Readonly<Record<string, unknown>> | undefined)?.["./register"]).map((p) => p.name);
    writeFileSync(
      join(app, "smoke.mjs"),
      `const names = ${JSON.stringify(packages.map((p) => p.name))};
for (const name of names) {
  try {
    await import(name);
  } catch (error) {
    throw new Error("import " + name + ": " + error.message);
  }
}
await import("@procedures/client/browser");
await import("@procedures/store/browser");
const global = globalThis[Symbol.for("@procedures/client/PROCEDURE_REGISTRY")];
const afterRoots = global ? global.getAll().length : 0;
if (afterRoots !== 0) throw new Error("the package roots registered " + afterRoots + " procedures");
for (const name of ${JSON.stringify(registering)}) {
  try {
    await import(name + "/register");
  } catch (error) {
    throw new Error("import " + name + "/register: " + error.message);
  }
}

const { Client, LocalTransport, PROCEDURE_REGISTRY, allCoreProcedures } = await import("@procedures/client");
for (const procedure of allCoreProcedures) {
  if (!PROCEDURE_REGISTRY.has(procedure.path)) PROCEDURE_REGISTRY.register(procedure);
}
const client = new Client(new LocalTransport({ registry: PROCEDURE_REGISTRY }));
const sum = await client.exec({ $proc: ["client", "add"], input: { a: 2, b: 3 } });
if (sum !== 5) throw new Error("client.add gave " + JSON.stringify(sum));
const chain = await client.exec({
  $proc: ["client", "chain"],
  input: { steps: [{ $proc: ["client", "add"], input: { a: 2, b: 3 } }, { $proc: ["client", "multiply"], input: { a: { $ref: "$last" }, b: 4 } }] },
});
if (chain.final !== 20) throw new Error("client.chain gave " + JSON.stringify(chain));
const exists = await client.exec({ $proc: ["fs", "exists"], input: { path: "package.json" } });
if (exists.exists !== true) throw new Error("fs.exists gave " + JSON.stringify(exists));
console.log(names.length + " packages import and register nothing, " + ${JSON.stringify(registering)}.length + " register entries register, and the client runs a program");
`,
    );
    process.stdout.write(`  ok   ${run("node", ["smoke.mjs"], app)}`);

    // One copy of service (CLI-117). Service keys some state by object identity (a lifecycle, an
    // HTTP answer), so a package that passes such a value has service as a peer. The install then
    // gives that package the copy of the app, and no copy of its own.
    const service = "@mark1russell7/service";
    for (const pkg of packages.filter((p) => p.manifest.peerDependencies?.[service] !== undefined)) {
      const own = join(app, "node_modules", ...pkg.name.split("/"), "node_modules", ...service.split("/"));
      if (existsSync(own)) fail(`${pkg.name}: the install gave it its own copy of ${service}, so the app and the package do not share its state`);
      else if (!existsSync(join(app, "node_modules", ...service.split("/")))) fail(`${pkg.name}: the install has no ${service} for its peer`);
      else console.log(`  ok   ${pkg.name} uses the one copy of ${service}`);
    }

    // One copy of each package of this repository. Each package has a version of its own, and an app must have one
    // client: the error classes of a second copy are different classes (scripts/one-copy.test.ts).
    const copies = installedCopies(app);
    const several = packages.filter((p) => copies.get(p.name)?.length !== 1);
    for (const { name } of several) fail(`${name}: the install has ${copies.get(name)?.length ?? 0} copies (${copies.get(name)?.join(", ") ?? "none"}), and an app must have one`);
    if (several.length === 0) console.log(`  ok   the app has one copy of each of the ${packages.length} packages, in ${new Set(packages.map((p) => p.version)).size} versions`);

    // The bins start
    for (const pkg of packages) {
      for (const [bin, path] of Object.entries(pkg.bin)) {
        const file = join(app, "node_modules", ...pkg.name.split("/"), path);
        if (!existsSync(file)) {
          fail(`${pkg.name}: the bin ${bin} (${path}) is not in the package`);
          continue;
        }
        // A server bin waits for requests: only examine that it exists
        if (bin === "mcp-dev-tools") continue;
        try {
          run("node", [file, "--help"], app, true);
          console.log(`  ok   ${bin} --help`);
        } catch (error) {
          fail(`${pkg.name}: ${bin} --help\n${outputOf(error)}`);
        }
      }
    }
  }
} finally {
  if (keep) console.log(`The temporary folder: ${work}`);
  else rmSync(work, { recursive: true, force: true });
}

if (problems.length > 0) {
  console.error(`\nThe package check found ${problems.length} problems.`);
  process.exit(1);
}
console.log("\nThe package check passed.");
