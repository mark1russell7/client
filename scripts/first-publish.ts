// The files of a group before and after its first publish (.changeset/first-publish-order.json).
//
//   node scripts/first-publish.ts                    prints each group, its packages and their states
//   node scripts/first-publish.ts --open <group>     makes a group ready for the sitting of the owner:
//                                                    no `private`, and `workspace:^` ranges
//   node scripts/first-publish.ts --release <group>  after the sitting: takes each package that npm has,
//                                                    and that trusts the workflow, off
//                                                    .changeset/held-packages.json, and writes the
//                                                    changeset of its next version
//
// The script changes only files. scripts/npm-bootstrap.ts does the publish and the trust.
// packages/documentation/RELEASE.md, "The sitting of a first publish", has the lines in their order.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readCommandLine } from "./lib/command-line.ts";
import { heldTextWithout, openManifest, orderTextWith, ORDER_FILE, readPublishOrder, releaseChangeset, takeBack, waitingLine } from "./lib/first-publish.ts";
import { HELD_FILE, isOnNpm, readHeldInput } from "./lib/held-packages.ts";
import { readTrust } from "./lib/npm-trust.ts";
import { root, workspacePackages, type WorkspacePackage } from "./lib/workspace.ts";

const line = readCommandLine(process.argv.slice(2), { values: ["open", "release"] }, "node scripts/first-publish.ts [--open <group> | --release <group>]");
const order = readPublishOrder();
const input = readHeldInput();
const folders = new Map(workspacePackages().map((pkg) => [pkg.manifest.name as string, pkg]));

/** This function gives the names of a group. It stops for a group that the order does not have. */
function namesOf(group: string): string[] {
  const places = Object.hasOwn(order, group) ? order[group] : undefined;
  if (places !== undefined) return places.map(({ name }) => name);
  console.error(`${ORDER_FILE} has no group ${group}. Its groups: ${Object.keys(order).join(", ")}`);
  process.exit(1);
}

/** This function removes `private` and writes the caret ranges. It gives the folders whose manifest changed. */
function open(names: readonly string[]): string[] {
  return names.flatMap((name) => {
    const { dir, path } = folders.get(name) as WorkspacePackage;
    const file = join(path, "package.json");
    const before = readFileSync(file, "utf8");
    const after = `${JSON.stringify(openManifest(JSON.parse(before)), null, 2)}\n`;
    if (after === before) return [];
    writeFileSync(file, after);
    return [`packages/${dir}`];
  });
}

/** This function prints the commands that follow a change of the manifests. */
function printNext(changed: readonly string[]): void {
  console.log(`\nNext:\n  pnpm install\n  pnpm build\n  pnpm exec api-report update ${changed.join(" ")}\n  node scripts/check-held-packages.ts`);
}

const [opened, released] = [line.value("open"), line.value("release")];
if (opened !== undefined && released !== undefined) {
  console.error("Give --open or --release, not the two.");
  process.exit(2);
}
if (opened !== undefined) {
  const changed = open(namesOf(opened));
  console.log(`${changed.length} packages of the group ${opened} are open now. The list of the held packages still names them, so no release publishes them.`);
  if (changed.length > 0) printNext(changed);
} else if (released !== undefined) {
  const names = namesOf(released);
  const waits = names.filter((name) => Object.hasOwn(input.held, name));
  const answers = await Promise.all(waits.map(async (name) => [name, await isOnNpm(name)] as const));
  const onNpm = new Set(answers.filter(([, has]) => has).map(([name]) => name));
  // A release that takes a package with no trusted publisher fails, after it published other packages
  const trusts = new Map([...onNpm].map((name) => [name, readTrust(name)]));
  const ready = new Set([...onNpm].filter((name) => trusts.get(name)?.state === "trusts"));
  const { published, freed, waiting } = takeBack(names, input, ready);
  for (const name of waiting) console.log(waitingLine(name, trusts.get(name), released));
  if (published.length === 0) {
    console.log("No held package of this group is on npm with a trust that the script read. Nothing changed.");
    process.exit(waiting.length > 0 ? 1 : 0);
  }
  const back = [...published, ...freed];
  const heldFile = join(root, HELD_FILE);
  writeFileSync(heldFile, heldTextWithout(readFileSync(heldFile, "utf8"), back));
  const orderFile = join(root, ORDER_FILE);
  writeFileSync(orderFile, orderTextWith(readFileSync(orderFile, "utf8"), published, new Date().toISOString().slice(0, 10)));
  // A second start after a stopped sitting must not write over the changeset of the first one
  let changeset = `.changeset/first-release-of-group-${released}.md`;
  for (let count = 2; existsSync(join(root, changeset)); count++) changeset = `.changeset/first-release-of-group-${released}-${count}.md`;
  writeFileSync(join(root, changeset), releaseChangeset(back));
  for (const name of published) console.log(`back  ${name}`);
  for (const name of freed) console.log(`back  ${name}: npm has each package that it needs`);
  console.log(`\n${back.length} packages are off ${HELD_FILE}, and ${changeset} gives each one a new version.`);
  const changed = open(back);
  if (changed.length > 0) printNext(changed);
} else {
  for (const [group, places] of Object.entries(order)) {
    console.log(`Group ${group}: ${places.length} packages`);
    for (const [index, { name, why }] of places.entries()) {
      const state = !Object.hasOwn(input.held, name) ? "released" : folders.get(name)?.manifest.private === true ? "closed" : "open";
      console.log(`  ${index + 1}. ${name} (${state}). ${why}`);
    }
  }
}
