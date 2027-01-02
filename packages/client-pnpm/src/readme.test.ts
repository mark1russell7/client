/** The README against the code: the fields of each input, the type check of each example, and the run of the registration. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as client from "@procedures/client";
import * as root from "./index.js";
import { pnpmModule } from "./module.js";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const README = readFileSync(join(PACKAGE, "README.md"), "utf8");
const SELECTION = ["filter", "recursive", "failIfNoMatch"];

const procedures = pnpmModule.procedures.map(({ path, input }) => ({
  name: path.join("."),
  fields: Object.keys((input as unknown as { shape: Record<string, unknown> }).shape).sort(),
}));

/** The fields of the input in the README: of its interface, or of its row in the table of the commands. */
function fieldsOf(name: string): string[] {
  const section = README.split(`\n#### \`${name}\`\n`)[1]?.split("\n#### ")[0];
  if (section !== undefined) return [...(/interface \w+Input \{\n([^]*?)\n\}/.exec(section)?.[1] ?? "").matchAll(/^ {2}(\w+)\??:/gm)].map((match) => match[1]!);
  const row = new RegExp(`^\\| \`${name.replaceAll(".", "\\.")}\` \\| ([^|]*) \\| [^|]* \\| [^|]* \\|$`, "m").exec(README)?.[1] ?? "";
  const own = [...row.matchAll(/`(\w+)`/g)].map((match) => match[1]!);
  const selected = new RegExp(`^.*\`${name.replaceAll(".", "\\.")}\`.* take three more fields:$`, "m").test(README);
  return [...own, ...(selected ? SELECTION : []), "cwd", "timeout"];
}

/** The examples of the README, without the blocks that show only the type of an input. */
const examples = [...README.matchAll(/```typescript\n([^]*?)```/g)].map((match) => match[1]!).filter((code) => !code.startsWith("interface "));

describe("the README", () => {
  it.each(procedures)("has each field of $name, and no other field", ({ name, fields }) => {
    expect(fieldsOf(name).sort()).toEqual(fields);
  });

  it("has a custom registration that works", async () => {
    const example = examples.find((code) => code.includes("registerProcedures(["))!;
    const registry = client.createRegistry();
    const names = { ...client, ...root, registerProcedures: (made: client.AnyProcedure[]) => registry.registerAll(made) };
    const code = example.replace(/^import .*$/gm, "");
    new Function(...Object.keys(names), code)(...Object.values(names));
    expect(registry.has(["custom", "pnpm", "install"])).toBe(true);
  });
});

describe("the examples of the README", () => {
  let folder: string;
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "pnpm-readme-"));
    mkdirSync(join(folder, "src"));
    symlinkSync(join(PACKAGE, "node_modules"), join(folder, "node_modules"), "junction");
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("pass the type check, each one as a module of its own", async () => {
    expect(examples.length).toBeGreaterThan(20);
    examples.forEach((code, index) => {
      const known = code.includes("const client =") ? "" : 'declare const client: import("@procedures/client").Client;\n';
      writeFileSync(join(folder, "src", `example-${index}.ts`), `${known}${code}\nexport {};\n`);
    });
    const source = (name: string): string[] => [join(PACKAGE, "src", `${name}.ts`)];
    const config = {
      compilerOptions: {
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        target: "ES2023",
        module: "NodeNext",
        moduleResolution: "NodeNext",
        types: ["node"],
        paths: { "@procedures/pnpm": source("index"), "@procedures/pnpm/module": source("module"), "@procedures/pnpm/register": source("register") },
      },
      include: ["src"],
    };
    writeFileSync(join(folder, "package.json"), '{"type":"module"}');
    writeFileSync(join(folder, "tsconfig.json"), JSON.stringify(config));
    const tsc = join(PACKAGE, "node_modules", "typescript", "bin", "tsc");
    const output = await new Promise<string>((resolve) => void execFile(process.execPath, [tsc, "-p", folder, "--pretty", "false"], { cwd: folder }, (error, stdout, stderr) => resolve(error === null ? "" : `${stdout}${stderr}`)));
    expect(output).toBe("");
  }, 120_000);
});
