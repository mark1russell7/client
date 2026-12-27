// The release plan: the new version of each package from the changesets that wait.
// scripts/lib/release-plan.ts tells the rules, and packages/documentation/RELEASE.md tells the steps.
//
//   node scripts/release-plan.ts            Prints the plan, with the releases that the rules add.
//   node scripts/release-plan.ts --check    Also fails for wrong settings, and for a version commit that does not
//                                           have the versions of the plan.
//   node scripts/release-plan.ts --carry    Writes the changesets of the rules. `pnpm version:packages` starts it
//                                           before `changeset version`, which reads and removes them.
//   node scripts/release-plan.ts --record <commit>
//                                           Writes the data of a past release to scripts/release-plans/, for the tests.

import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readCommandLine } from "./lib/command-line.ts";
import { CARRY, CLIENT, carryOf, filesOfCommit, filesOnDisk, planOf, settingsProblems, startsLine, stateOf, versionProblems, withCarry, type Carry, type PlanState } from "./lib/release-plan.ts";
import { root } from "./lib/workspace.ts";

const line = readCommandLine(process.argv.slice(2), { values: ["record"], switches: ["check", "carry"] }, "node scripts/release-plan.ts [--check] [--carry] [--record <version commit>]");

/** The text of each changeset: it goes into the change log of each package that the changeset names. */
const TEXTS: Readonly<Record<Carry["id"], string>> = {
  [CARRY.line]: `This version has breaking changes only through \`${CLIENT}\`: it needs the new version of it. Raise all the \`@procedures\` packages of an app together. Then the app has one copy of the client.`,
  [CARRY.bundle]: "The one-file build has the new code of the packages in it.",
  [CARRY.release]: "This release has changes of other packages only.",
};

const changesetText = ({ id, missing }: Carry): string => `---\n${missing.map(({ name, type }) => `"${name}": ${type}\n`).join("")}---\n\n${TEXTS[id]}\n`;

/** This function writes the data of a release: the state before its version commit, and its new versions. */
function record(commit: string): void {
  const before = stateOf(filesOfCommit(root, `${commit}^`));
  const after = stateOf(filesOfCommit(root, commit));
  const old = new Map(before.packages.map(({ name, version }) => [name, version]));
  const released = Object.fromEntries(after.packages.filter(({ name, version }) => old.has(name) && old.get(name) !== version).map(({ name, version }) => [name, version]));
  const version = released[CLIENT];
  if (version === undefined) throw new Error(`${commit} gives no new version to ${CLIENT}`);
  const list = (items: readonly unknown[]): string => `[\n${items.map((item) => `    ${JSON.stringify(item)}`).join(",\n")}\n  ]`;
  const fields = [`"version": ${JSON.stringify(version)}`, `"ignore": ${JSON.stringify(before.ignore)}`, `"fixed": ${JSON.stringify(before.fixed)}`, `"released": ${JSON.stringify(released)}`, `"changesets": ${list(before.changesets)}`, `"packages": ${list(before.packages)}`];
  const file = join(root, "scripts", "release-plans", `${version}.json`);
  writeFileSync(file, `{\n  ${fields.join(",\n  ")}\n}\n`);
  console.log(`Wrote ${file}`);
}

/** This function prints the plan of the changesets that wait. */
function print(state: PlanState): void {
  const releases = [...planOf(withCarry(state)).values()].sort((a, b) => a.name.localeCompare(b.name));
  const lines = releases.filter(startsLine);
  console.log(`${state.changesets.length} changesets wait. The next release gives ${releases.length} packages a new version: ${lines.length} start a new line, and ${releases.length - lines.length} get a patch or a feature in their line.`);
  for (const { name, from, to } of releases) console.log(`  ${name} ${from} -> ${to}`);
  for (const { id, missing } of carryOf(state)) console.log(`The rule ${id} adds ${missing.map(({ name }) => name).join(", ")}`);
}

const commit = line.value("record");
if (commit !== undefined) {
  record(commit);
} else {
  const state = stateOf(filesOnDisk(root));
  if (line.on("carry")) {
    const ids: ReadonlySet<string> = new Set(Object.values(CARRY));
    const own = { ...state, changesets: state.changesets.filter(({ id }) => !ids.has(id)) };
    for (const id of ids) rmSync(join(root, ".changeset", `${id}.md`), { force: true });
    for (const carry of carryOf(own)) writeFileSync(join(root, ".changeset", `${carry.id}.md`), changesetText(carry));
    print(own);
  } else {
    print(state);
  }
  if (line.on("check")) {
    const problems = [...settingsProblems(state), ...versionProblems(stateOf(filesOfCommit(root, "HEAD^")), state)];
    if (problems.length > 0) {
      console.error(`${problems.length} problems of the release plan:\n  ${problems.join("\n  ")}`);
      console.error('Make a version commit with `pnpm version:packages`. packages/documentation/RELEASE.md, "The version of each package", tells the rules.');
      process.exit(1);
    }
  }
}
