// The test of the option `fixedGroup` of the rule `release-break-mark` in the root package.json. Up to 0.77.0, all
// packages had one version together, so a package with no change of its own got a MINOR section too. That section is
// not a break.
// Start this test with: node --test scripts/break-mark.test.ts

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const conventions = join(root, "node_modules/@mark1russell7/conventions");
const { bin } = JSON.parse(readFileSync(join(conventions, "package.json"), "utf8")) as { bin: Record<string, string> };
const { conventions: configuration } = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
  conventions: { rules: Record<string, unknown> };
};

/** This function gives the breaks that the rule finds, when the newest section of one package of the group has this text. */
function breaksOf(section: string, rules: Record<string, unknown> = configuration.rules): readonly string[] {
  const folder = mkdtempSync(join(tmpdir(), "break-mark-"));
  try {
    const files = {
      "package.json": JSON.stringify({ name: "group", private: true, conventions: { rules: { "release-break-mark": rules["release-break-mark"] } } }),
      "pnpm-workspace.yaml": "packages:\n  - packages/*\n",
      "packages/one/package.json": JSON.stringify({ name: "@procedures/one", version: "0.2.0" }),
      "packages/one/CHANGELOG.md": `# @procedures/one\n\n## 0.2.0\n\n${section}\n\n## 0.1.0\n\n### Minor Changes\n\n- The first release.\n`,
    };
    mkdirSync(join(folder, "packages/one"), { recursive: true });
    for (const [path, text] of Object.entries(files)) writeFileSync(join(folder, path), text);
    execFileSync("git", ["init", "--quiet", folder]);
    execFileSync("git", ["-C", folder, "add", "--all"]);
    const run = spawnSync(
      process.execPath,
      [join(conventions, Object.values(bin)[0] ?? ""), "check", "--rule", "release-break-mark", "--root", folder, "--no-base", "--json"],
      { encoding: "utf8" },
    );
    const { rules: results } = JSON.parse(run.stdout) as { rules: readonly { id: string; status: string; breaks: readonly { message: string }[] }[] };
    const result = results.find(({ id }) => id === "release-break-mark");
    assert.ok(result !== undefined && ["pass", "warn", "fail", "break"].includes(result.status), `the rule did not read the changelog: ${run.stdout}${run.stderr}`);
    return result.breaks.map(({ message }) => message);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe("the break mark of the fixed group", () => {
  it("does not ask for a mark when the raise comes from another package of the group", () => {
    assert.deepEqual(breaksOf("### Patch Changes\n\n- Updated dependencies\n  - @procedures/client@0.2.0"), []);
    assert.deepEqual(breaksOf(""), []);
  });
  it("asks for a mark when the package has a MINOR change of its own", () => {
    assert.match(breaksOf("### Minor Changes\n\n- The function `call` has a new name.").join("\n"), /section 0\.2\.0 is a break/);
  });
  it("takes the mark of a break", () => {
    assert.deepEqual(breaksOf("### Minor Changes\n\n- This release has breaking changes. The function `call` has a new name."), []);
  });
});
