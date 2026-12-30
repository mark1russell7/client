// The first publish of the public packages: the one-time bootstrap before trusted publishing.
//
// npm trusts a GitHub workflow only for a package that exists. So the first version of each
// package comes from this computer, as a staged publish: npm keeps the version until the owner
// approves it with 2FA. Then the release workflow publishes every later version with OIDC.
//
// Steps (packages/documentation/RELEASE.md tells the whole procedure):
//   1. npm login
//   2. node scripts/npm-bootstrap.ts --dry-run     the tarballs, and what npm would stage
//   3. node scripts/npm-bootstrap.ts               stages each version that is not on npm
//   4. node scripts/npm-bootstrap.ts --approve       approves each staged version (or on npmjs.com)
//   5. node scripts/npm-bootstrap.ts --trust
//      connects each package to .github/workflows/release.yml (one command for each package)
//
// Steps 4 and 5 need the 2FA of the owner. Start them in a terminal: npm opens the browser to
// confirm (or give --otp <code>, which is valid for a short time).
//
// After the scope change (2026-10-12), --deprecate-old marks each old @mark1russell7 package that
// is on npm as deprecated, with the name of its @procedures package (also with the 2FA).
//
// --publish publishes the first version directly (`npm publish`, with the 2FA in the terminal),
// in place of the staged publish. A direct publish needs no --approve step. It stops at the first
// failure, because each try asks for the 2FA. Start it again: it skips the versions on npm.
//
// npm limits the new packages of one account. On 2026-10-12 it refused each new package with
// HTTP 429 ("rate limited exceeded") after 25 new packages, for the staged and the direct publish.
// The direct publish shows this 429 as EOTP: npm sends the request again with the used 2FA. So
// the script reads the npm log of a failed publish, and tells when the cause is the 429.
//
// After the first release from the workflow, --lock sets "Require two-factor authentication and
// disallow tokens" on each package (`npm access set mfa=publish`). The trusted publisher of the
// workflow still publishes: it uses no token. npm asks for one confirmation for each package. The
// script writes each lock into .changeset/npm-locks.json and leaves out the packages of that record.
// --lock --dry-run names each package with no lock, and the count of the confirmations that are left.
//
// An interrupt (Ctrl-C), also at the prompt of npm, stops the script. It prints the rest of the work.
//
// --group <name> takes one group of .changeset/first-publish-order.json, in its order: one sitting of
// the owner. It prints the packages first. Before a publish, it stops for a group of more than 25
// packages, for a package that is still private, and for a dependency that npm does not have.
//
// Options: --dry-run, --publish, --approve, --trust, --deprecate-old, --lock, --otp <code>,
//          --group <name>, --only <name,name> (a part of the packages),
//          --lock-record <file> (a different record of the locks, for the tests).
// With no --group and no --only, the script takes the packages that a release publishes. --lock also
// takes the held packages that npm has.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { readCommandLine } from "./lib/command-line.ts";
import { archiveVerdict, readArchive } from "./lib/archive.ts";
import { ORDER_FILE, readPublishOrder, sittingProblems } from "./lib/first-publish.ts";
import { groupPackages, readHeldPackages, releasedPackages, type HeldPackage } from "./lib/held-packages.ts";
import { failureText, INTERRUPTED, wantsSecondFactor, wasInterrupted, type CommandEnd } from "./lib/npm-call.ts";
import { LOCK_FILE, lockPlan, lockTextWith, readLocks } from "./lib/npm-locks.ts";
import { readTrust, REPO, WORKFLOW } from "./lib/npm-trust.ts";
import { gitDependencies, publicPackages, root, run, workspacePackages, type PublicPackage } from "./lib/workspace.ts";
import { NEW_SCOPE, OLD_SCOPE, OLD_TO_NEW } from "./lib/old-names.ts";

/** One staged version of `npm stage list --json`: the fields that the script reads. */
interface StagedVersion {
  readonly id: string;
  readonly packageName: string;
  readonly version: string;
  readonly status: string;
}

const line = readCommandLine(
  process.argv.slice(2),
  { values: ["otp", "only", "group", "lock-record"], switches: ["dry-run", "publish", "approve", "trust", "deprecate-old", "lock"] },
  "node scripts/npm-bootstrap.ts [--dry-run] [--publish] [--approve] [--trust] [--deprecate-old] [--lock [--lock-record <file>]] [--otp <code>] [--group <name> | --only <name>,<name>]",
);
const dryRun = line.on("dry-run");
const trust = line.on("trust");
const approve = line.on("approve");
const lock = line.on("lock");
const publishDirect = line.on("publish");
const deprecateOld = line.on("deprecate-old");
const otp = line.value("otp");
const only = line.value("only")?.split(",").map((s) => s.trim());

/** This function gives the packages of a group in the order of the file. It prints them, and it stops for an unknown group. */
function packagesOf(group: string): PublicPackage[] {
  const order = readPublishOrder();
  const places = Object.hasOwn(order, group) ? order[group] : undefined;
  if (places === undefined) {
    console.error(`${ORDER_FILE} has no group ${group}. Its groups: ${Object.keys(order).join(", ")}`);
    process.exit(1);
  }
  console.log(`Group ${group}: ${places.length} packages`);
  for (const [index, { name }] of places.entries()) console.log(`  ${index + 1}. ${name}`);
  const known = new Map([...publicPackages(), ...groupPackages()].map((pkg) => [pkg.name, pkg]));
  const lost = places.filter(({ name }) => !known.has(name)).map(({ name }) => name);
  if (lost.length > 0) {
    console.error(`The group ${group} names packages that are not public and not held: ${lost.join(", ")}`);
    process.exit(1);
  }
  return places.flatMap(({ name }) => known.get(name) ?? []);
}

const group = line.value("group");
if (group !== undefined && only !== undefined) {
  console.error("Give --group or --only, not the two.");
  process.exit(2);
}
/** The part of the packages, for the next command that the script prints. */
const part = group !== undefined ? `--group ${group} ` : only !== undefined ? `--only ${only.join(",")} ` : "";
const packages = group !== undefined ? packagesOf(group) : only !== undefined ? (lock ? groupPackages() : publicPackages()).filter((p) => only.includes(p.name)) : lock ? groupPackages() : releasedPackages();
if (packages.length === 0) {
  console.error(group === undefined ? "No package to work on. Examine --only." : `The group ${group} has no package to work on.`);
  process.exit(1);
}

/** The folders that the script removes at its end, also after an interrupt. */
const temporary: string[] = [];
process.on("exit", () => {
  for (const folder of temporary) rmSync(folder, { recursive: true, force: true });
});

/** This function makes a folder that the script removes at its end. */
function temporaryFolder(prefix: string): string {
  const folder = mkdtempSync(join(tmpdir(), prefix));
  temporary.push(folder);
  return folder;
}

/** This function ends the whole script after an interrupt of a command. The script then starts no command for the next package. */
function stopAll(): never {
  console.error(`\nStopped by an interrupt. The script starts no more commands. Start it again for the rest: node scripts/npm-bootstrap.ts ${process.argv.slice(2).filter((arg, index, args) => arg !== "--otp" && args[index - 1] !== "--otp" && !arg.startsWith("--otp=")).join(" ")}`);
  process.exit(INTERRUPTED);
}

/** This function stops the script when an interrupt ended a quiet command. For each other failure it does nothing. */
function stopIfInterrupted(error: unknown): void {
  if (wasInterrupted(Object(error) as CommandEnd)) stopAll();
}

/**
 * This function starts an npm command with the terminal of the user, so that npm can open the
 * browser for the 2FA and wait. It gives the exit code and the log of npm. An interrupt stops the
 * script: at its prompt, npm reads Ctrl-C as a key and ends with exit code 1, and only its log tells it.
 * The folder goes in `npm_config_logs_dir`, because `npm trust` refuses the flag `--logs-dir`.
 */
function interactive(args: readonly string[]): { readonly status: number; readonly log: string } {
  const logsDir = temporaryFolder("client-npm-log-");
  const end = spawnSync("npm", args, { cwd: root, env: { ...process.env, npm_config_logs_dir: logsDir }, stdio: "inherit", shell: process.platform === "win32" });
  const log = readdirSync(logsDir).map((file) => readFileSync(join(logsDir, file), "utf8")).join("\n");
  if (wasInterrupted(end, log)) stopAll();
  // npm prints the path of its log after a failure, so that folder stays
  if (end.status !== 0) temporary.splice(temporary.indexOf(logsDir), 1);
  return { status: end.status ?? 1, log };
}

/** This function tells if a log of npm shows HTTP 429, the limit of new packages. */
function rateLimited(log: string): boolean {
  return /failed with 429|code E429/.test(log);
}

/**
 * This function gives the staged versions of the account, which wait for an approval. It gives a text
 * when npm refuses the read: then the script does not know which versions wait.
 */
function stagedVersions(): readonly StagedVersion[] | string {
  try {
    return (JSON.parse(run("npm", ["stage", "list", "--json"], root, true)) as StagedVersion[]).filter((s) => s.status === "staged");
  } catch (error) {
    stopIfInterrupted(error);
    const text = failureText(error);
    return wantsSecondFactor(text)
      ? "npm wants the second factor for this read (EOTP). Start `npm stage list` in a terminal and confirm, then start this command again. Or approve the versions on npmjs.com."
      : `npm gave no answer: ${text.trim().split("\n")[0]}. Start this command again.`;
  }
}

/**
 * This function tells if a package has a real version on npm. A staged publish of a new package
 * makes the package with the placeholder version `0.0.0-stage` until the approval.
 */
function onNpm(name: string): boolean {
  try {
    const latest = run("npm", ["view", name, "dist-tags.latest"], root, true).trim();
    return latest !== "" && latest !== "0.0.0-stage";
  } catch (error) {
    stopIfInterrupted(error);
    return false;
  }
}

/** The version of a package on npm, or undefined when npm does not have it. */
function publishedVersion(name: string, version: string): string | undefined {
  try {
    return run("npm", ["view", `${name}@${version}`, "version"], root, true).trim() || undefined;
  } catch (error) {
    stopIfInterrupted(error);
    return undefined;
  }
}

/**
 * This function tells if npm has a version of a package in a range. npm gives HTTP 404 for the two cases of "no".
 * Each other failure stops the script: a registry that is down is not an absent package.
 */
async function npmHas(name: string, range: string): Promise<boolean> {
  try {
    return run("npm", ["view", `${name}@${range}`, "version"], root, true).trim() !== "";
  } catch (error) {
    stopIfInterrupted(error);
    const text = String((error as { stderr?: unknown }).stderr ?? error);
    if (/\bE404\b/.test(text)) return false;
    throw new Error(`npm gave no answer for ${name}@${range}: ${text.trim().split("\n")[0]}`);
  }
}

// The check of a sitting comes before the login, so the owner sees a problem before the 2FA
if (group !== undefined && !trust && !lock && !approve && !deprecateOld) {
  const problems = await sittingProblems({ group, names: packages.map(({ name }) => name), manifests: workspacePackages().map(({ manifest }) => manifest), npmHas });
  if (problems.length > 0) {
    console.error(`\nThe group ${group} is not ready. Nothing was published.\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log("Each package is open, and npm has each dependency.\n");
}

if (!dryRun) {
  try {
    console.log(`npm user: ${run("npm", ["whoami"], root, true).trim()}`);
  } catch (error) {
    stopIfInterrupted(error);
    console.error("npm has no valid login. Start `npm login` first.");
    process.exit(1);
  }
}

// --deprecate-old: point each old @mark1russell7 package on npm to its @procedures package
if (deprecateOld) {
  const pairs = Object.entries(OLD_TO_NEW).filter(([, to]) => !only || only.includes(`${NEW_SCOPE}${to}`));
  const failures: string[] = [];
  const waiting: string[] = [];
  let count = 0;
  for (const [from, to] of pairs) {
    const oldName = `${OLD_SCOPE}${from}`;
    let versions: string;
    try {
      versions = run("npm", ["view", oldName, "versions", "--json"], root, true).trim();
    } catch (error) {
      stopIfInterrupted(error);
      continue; // not on npm: the private packages, and names that were never published
    }
    if (!versions) continue;
    // The message must not name a package that npm does not have yet
    if (!onNpm(`${NEW_SCOPE}${to}`)) {
      waiting.push(oldName);
      console.log(`wait  ${oldName}: ${NEW_SCOPE}${to} is not on npm yet`);
      continue;
    }
    const message = `Moved to ${NEW_SCOPE}${to}: npm install ${NEW_SCOPE}${to}`;
    console.log(`npm deprecate "${oldName}@*" "${message}"`);
    count++;
    if (dryRun) continue;
    if (interactive(["deprecate", `${oldName}@*`, message, ...(otp ? ["--otp", otp] : [])]).status !== 0) failures.push(oldName);
  }
  if (failures.length > 0) {
    console.error(`\n${failures.length} deprecations failed: ${failures.join(", ")}. Start the command again.`);
    process.exit(1);
  }
  console.log(dryRun ? `\nThe dry run printed ${count} deprecations.` : `\n${count} old packages point to their new names.`);
  if (waiting.length > 0) {
    console.log(`${waiting.length} old packages wait for their new package. Start the command again after its publish.`);
  }
  process.exit(0);
}

// --lock: require the 2FA for each publish and refuse tokens
if (lock) {
  const record = line.value("lock-record");
  const file = record === undefined ? join(root, LOCK_FILE) : resolve(record);
  const shown = record ?? LOCK_FILE;
  const locks = readLocks(file);
  // A package stays on the list of the first publishes until the release step, so npm tells if it is there already
  const held: Record<string, HeldPackage> = { ...readHeldPackages() };
  for (const { name } of packages) {
    if (!Object.hasOwn(locks, name) && held[name]?.reason === "first-publish" && (await npmHas(name, ">0.0.0"))) delete held[name];
  }
  const { open, locked, absent } = lockPlan(packages.map(({ name }) => name), locks, held);
  for (const name of locked) console.log(`skip  ${name}: locked on ${locks[name]}`);
  for (const name of absent) console.log(`wait  ${name}: npm does not have it yet`);
  for (const name of open) console.log(`no lock  ${name}`);
  console.log(`\n${open.length} of ${packages.length} packages have no lock in ${shown}. Confirmations left: ${open.length}. npm asks for one for each package, and its window of 5 minutes is only for \`npm trust\`.`);
  // npm tells no lock, so the script must not show its record as the state of npm
  console.log(`npm has no command that reads a lock. Did you lock one of these packages on npmjs.com? Add its line to ${shown} first.\n`);
  const failures: string[] = [];
  for (const name of open) {
    const args = ["access", "set", "mfa=publish", name, ...(otp ? ["--otp", otp] : [])];
    console.log(`npm ${args.join(" ")}`);
    if (dryRun) continue;
    if (interactive(args).status !== 0) {
      failures.push(name);
      continue;
    }
    // The record is on the disk after each lock, so an interrupt loses no confirmation
    writeFileSync(file, lockTextWith(readLocks(file), name, new Date().toISOString().slice(0, 10)));
  }
  const done = open.length - failures.length;
  if (!dryRun && done > 0) console.log(`\n${done} packages require the 2FA and refuse tokens now. Commit ${shown}.`);
  if (failures.length > 0) {
    console.error(`\n${failures.length} packages are not locked: ${failures.join(", ")}`);
    console.error(`Start the command again with --only ${failures.join(",")}`);
    process.exit(1);
  }
  if (dryRun) console.log(`\nThe dry run printed ${open.length} commands.`);
  process.exit(0);
}

// --approve: approve each staged version of these packages
if (approve) {
  const names = new Set(packages.map((p) => p.name));
  const list = stagedVersions();
  if (typeof list === "string") {
    console.error(`no read  the staged versions: ${list}`);
    process.exit(1);
  }
  const todo = list.filter((s) => names.has(s.packageName));
  if (todo.length === 0) {
    console.log("No staged version of these packages waits for an approval.");
    process.exit(0);
  }
  const failures: string[] = [];
  for (const s of todo) {
    console.log(`npm stage approve ${s.id}   (${s.packageName}@${s.version})`);
    if (dryRun) continue;
    if (interactive(["stage", "approve", s.id, ...(otp ? ["--otp", otp] : [])]).status !== 0) failures.push(s.packageName);
  }
  if (failures.length > 0) {
    console.error(`\n${failures.length} approvals failed: ${failures.join(", ")}. Start the command again (it takes only the versions that still wait).`);
    process.exit(1);
  }
  console.log(
    dryRun
      ? `\nThe dry run printed ${todo.length} approvals.`
      : `\n${todo.length} versions approved. Next: node scripts/npm-bootstrap.ts ${part}--trust`,
  );
  process.exit(0);
}

/** This function reads the trust of a package. An interrupt stops the script. */
function trustOf(name: string): ReturnType<typeof readTrust> {
  try {
    return readTrust(name);
  } catch (error) {
    stopIfInterrupted(error);
    throw error;
  }
}

// --trust: connect each package to the release workflow
if (trust) {
  const failures: string[] = [];
  const absent: string[] = [];
  const unread: string[] = [];
  for (const pkg of packages) {
    // npm can trust only a package that it has (HTTP 404 for the others)
    if (!dryRun && !onNpm(pkg.name)) {
      absent.push(pkg.name);
      console.log(`wait  ${pkg.name}: not on npm yet`);
      continue;
    }
    const before = trustOf(pkg.name);
    if (before.state === "trusts") {
      console.log(`skip  ${pkg.name}: trusts ${WORKFLOW} already`);
      continue;
    }
    if (before.state === "no-read") {
      unread.push(pkg.name);
      // The write is safe with no read: npm refuses a second trust with HTTP 409
      console.log(`no read  ${pkg.name}: ${dryRun ? before.why : "its trust is not known. The script sends the trust now, and npm refuses it when the package has it already."}`);
    }
    // No environment: npm cannot match one with the immutable OIDC subject of this repository (npm/cli#9969)
    const args = ["trust", "github", pkg.name, "--file", WORKFLOW, "--repo", REPO, "--allow-publish", "--yes"];
    if (otp) args.push("--otp", otp);
    console.log(`npm ${args.join(" ")}`);
    if (dryRun) continue;
    // The npm log tells the HTTP status
    const { status, log } = interactive(args);
    if (status !== 0) {
      // npm refuses a second trust with HTTP 409: then the package trusts the workflow, which is correct
      const after = /409 Conflict/.test(log) ? ({ state: "trusts" } as const) : trustOf(pkg.name);
      if (after.state === "trusts") {
        console.log(`  ${pkg.name} trusts ${WORKFLOW} (npm refused a second trust).`);
      } else {
        failures.push(pkg.name);
        console.error(after.state === "no-read" ? `  failed: ${pkg.name}. Its trust is not known: ${after.why}` : `  failed: ${pkg.name}`);
      }
    }
  }
  if (failures.length > 0) {
    console.error(`\n${failures.length} packages have no confirmed trusted publisher: ${failures.join(", ")}`);
    console.error(`Start the command again with --only ${failures.join(",")}`);
    process.exit(1);
  }
  if (dryRun) {
    console.log(`\nThe dry run started none of these commands.${unread.length > 0 ? ` The trust of ${unread.length} packages is not known: npm gave no read.` : ""}`);
  } else if (absent.length > 0) {
    console.log(`\n${absent.length} packages are not on npm yet. After their publish, start: node scripts/npm-bootstrap.ts --trust --only ${absent.join(",")}`);
  } else {
    console.log("\nEach package trusts the release workflow. Set 'Require two-factor authentication and disallow tokens' on npmjs.com after the first release from the workflow.");
  }
  process.exit(0);
}

// The staged publish of the first version
const blocked = packages.flatMap((pkg) => gitDependencies(pkg.manifest).map((dep) => `${pkg.name}: ${dep}`));
if (blocked.length > 0) {
  console.error("These dependencies are git dependencies, which npm 12 does not install by default:");
  for (const line of blocked) console.error(`  ${line}`);
  console.error("Publish the general packages (cue, splay, docker-sqlite), then start scripts/use-npm-general-packages.ts.");
  if (!dryRun) process.exit(1);
}

const work = temporaryFolder("client-bootstrap-");
const staged: string[] = [];
const skipped: string[] = [];
const waiting: string[] = [];
const failed: string[] = [];
let limited = 0;
const stagedNow = dryRun ? [] : stagedVersions();
if (typeof stagedNow === "string") {
  // A second staged publish of a version fails, so the script sends nothing while it does not know the staged versions
  if (!publishDirect) {
    console.error(`no read  the staged versions: ${stagedNow}`);
    process.exit(1);
  }
  console.log("no read  the staged versions: the script goes on, and npm refuses a version that waits for an approval.");
}
const alreadyStaged = new Set((typeof stagedNow === "string" ? [] : stagedNow).map((s) => `${s.packageName}@${s.version}`));
try {
  for (const pkg of packages) {
    const existing = publishedVersion(pkg.name, pkg.version);
    if (existing) {
      skipped.push(`${pkg.name}@${existing}`);
      console.log(`skip  ${pkg.name}@${pkg.version}: on npm`);
      continue;
    }
    if (alreadyStaged.has(`${pkg.name}@${pkg.version}`)) {
      waiting.push(`${pkg.name}@${pkg.version}`);
      console.log(`skip  ${pkg.name}@${pkg.version}: staged, waits for --approve`);
      continue;
    }
    // pnpm packs the package: it writes the versions of the workspace:* dependencies
    const out = join(work, pkg.dir);
    mkdirSync(out);
    run("pnpm", ["pack", "--pack-destination", out], pkg.path, true);
    const tgz = join(out, readdirSync(out).find((f) => f.endsWith(".tgz"))!);
    // npm keeps a version for good, so a wrong archive stops here
    const { errors: wrong, warnings } = archiveVerdict(readArchive(tgz), !onNpm(pkg.name));
    for (const warning of warnings) console.log(`warn  ${pkg.name}: ${warning}`);
    if (wrong.length > 0) {
      failed.push(pkg.name);
      console.error(`FAIL  ${pkg.name}: the archive is not correct, and the script did not send it.\n      ${wrong.join("\n      ")}`);
      break;
    }
    if (publishDirect) {
      // In the terminal, so that npm can open the browser for the 2FA
      const publishArgs = ["publish", tgz, "--access", "public", "--provenance=false", ...(otp ? ["--otp", otp] : [])];
      if (dryRun) publishArgs.push("--dry-run");
      console.log(`npm publish ${pkg.name}@${pkg.version}`);
      const { status, log } = interactive(publishArgs);
      if (status === 0) {
        staged.push(`${pkg.name}@${pkg.version}`);
        console.log(`${dryRun ? "would publish" : "published"} ${pkg.name}@${pkg.version}`);
      } else if (/cannot publish over the previously published version/.test(log)) {
        // npm shows a new package some minutes after its publish, so `npm view` did not find it
        skipped.push(`${pkg.name}@${pkg.version}`);
        console.log(`skip  ${pkg.name}@${pkg.version}: on npm (npm does not show it yet)`);
      } else {
        failed.push(pkg.name);
        if (rateLimited(log)) {
          limited++;
          console.error(`\nFAIL  ${pkg.name}: npm refused it with HTTP 429, the limit of new packages of the account.`);
          console.error("      The 2FA was correct: npm shows the 429 as EOTP. The packages before this one are on npm.");
        } else {
          console.error(`FAIL  ${pkg.name}: the next packages are not tried. Start the command again.`);
        }
        break;
      }
      continue;
    }
    const args = ["stage", "publish", tgz, "--access", "public", "--provenance=false"];
    if (dryRun) args.push("--dry-run");
    try {
      run("npm", args, root, true);
      staged.push(`${pkg.name}@${pkg.version}`);
      console.log(`${dryRun ? "would stage" : "staged"} ${pkg.name}@${pkg.version}`);
    } catch (error) {
      stopIfInterrupted(error);
      failed.push(pkg.name);
      const failure = error as { stderr?: unknown; message?: unknown };
      const text = String(failure.stderr ?? failure.message);
      if (/E429/.test(text)) limited++;
      console.error(`FAIL  ${pkg.name}: ${text.trim().split("\n").slice(-3).join(" ")}`);
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

const verb = publishDirect ? (dryRun ? "would be published" : "published") : dryRun ? "would be staged" : "staged";
console.log(`\n${staged.length} ${verb}, ${skipped.length} on npm already, ${waiting.length} wait for --approve, ${failed.length} failed.`);
if (limited > 0) {
  // npm frees the limit 24 hours after the new packages (on 2026-10-13: about 25 in 24 hours)
  const day = 24 * 60 * 60 * 1000;
  const created = await Promise.all(
    publicPackages().map(async (pkg) => {
      try {
        const response = await fetch(`https://registry.npmjs.org/${pkg.name.replaceAll("/", "%2f")}`);
        return response.ok ? Date.parse(((await response.json()) as { time?: { created?: string } }).time?.created as string) : NaN;
      } catch {
        return NaN;
      }
    }),
  );
  const recent = created.filter((t) => t > Date.now() - day).sort((a, b) => a - b);
  console.log(`npm refused ${limited} with HTTP 429, the limit of new packages of the account.`);
  if (recent.length > 0) {
    const after = new Date(recent[0] + day);
    console.log(`${recent.length} packages of this repository are newer than 24 hours. Start the command again after ${after.toLocaleString()} (${after.toISOString().slice(11, 16)} UTC).`);
  } else {
    console.log("Start the command again in some hours.");
  }
}
if (!dryRun && staged.length > 0 && publishDirect) {
  console.log(`\nNext: node scripts/npm-bootstrap.ts ${part}--trust`);
} else if (!dryRun && staged.length + waiting.length > 0) {
  console.log("\nNext:");
  console.log(`  1. node scripts/npm-bootstrap.ts ${part}--approve   (in a terminal: npm opens the browser for the 2FA)`);
  console.log(`  2. node scripts/npm-bootstrap.ts ${part}--trust`);
}
if (failed.length > 0) process.exit(1);
