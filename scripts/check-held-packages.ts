// The check of the held packages (.changeset/held-packages.json): the packages that no release
// publishes now. scripts/lib/held-packages.ts tells why a package is held.
//
//   node scripts/check-held-packages.ts          the list, the manifests and the ignored packages agree,
//                                                no published package needs a held one, and each
//                                                package that waits for its first publish has a place
//   node scripts/check-held-packages.ts --npm    also: npm has each released package
//
// With --npm, a released package that npm does not have is an error: the release publishes the others,
// and then its job "publish" fails. A held package that npm has now is only a warning, because its
// first publish comes before the merge that takes it off the list. scripts/check-packages.ts does
// both parts, in CI and before each release.

import { readCommandLine } from "./lib/command-line.ts";
import { checkHeldPackages } from "./lib/held-check.ts";

const line = readCommandLine(process.argv.slice(2), { switches: ["npm"] }, "node scripts/check-held-packages.ts [--npm]");
const { problems, warnings, held } = await checkHeldPackages({ npm: line.on("npm") });
for (const warning of warnings) console.log(`::warning title=Held packages::${warning}`);
if (problems.length > 0) {
  console.error(`${problems.length} problems of the held packages:\n  ${problems.join("\n  ")}`);
  console.error('packages/documentation/RELEASE.md, "The held packages", tells how to hold a package and how it comes back.');
  process.exit(1);
}
console.log(`${held} held packages. No published package needs one of them.`);
