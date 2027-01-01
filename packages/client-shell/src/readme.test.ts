/** The README and the package do not differ: each procedure, each input field and each version is in both. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { shellModule } from "./module.js";

const text = (name: string): string => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const readme = text("README.md");
const manifest = JSON.parse(text("package.json")) as { engines: { node: string }; dependencies: Record<string, string> };
const procedures = shellModule.procedures.map((procedure) => ({
  name: procedure.path.join("."),
  fields: Object.keys((procedure.input as unknown as { shape: Record<string, unknown> }).shape),
}));

/** This function gives the section of a procedure, from its heading to the next rule. */
const sectionOf = (name: string): string => readme.split(`\n### ${name}\n`)[1]?.split("\n---\n")[0] ?? "";

describe("the README", () => {
  it.each(procedures)("has the row, the list entry and the section of $name", ({ name, fields }) => {
    expect(readme).toContain(`| \`${name}\` |`);
    expect(readme).toContain(`- **${name}** - `);
    expect(readme).toContain(`  - [${name}](#${name.replaceAll(".", "")})`);
    const section = sectionOf(name);
    expect(fields.filter((field) => !new RegExp(`\\b${field}\\b`).test(section))).toEqual([]);
  });

  it("has the versions of the package", () => {
    const requirements = readme.split("\n## Requirements\n")[1]!;
    expect(requirements).toContain(`**Node.js** ${manifest.engines.node.replace(">=", ">= ")}`);
    expect(requirements).toContain(`\`zod\` ${manifest.dependencies["zod"]}`);
  });
});
