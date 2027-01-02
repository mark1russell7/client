/** The README against the code: each example passes the type check, the last one runs, and the tables name each option. */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as client from "@procedures/client";
import { cliKitModule } from "./module.js";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const README = readFileSync(join(PACKAGE, "README.md"), "utf8");
const examples = [...README.matchAll(/```ts\n([^]*?)```/g)].map((match) => match[1]!);

/** The module that the examples import: the procedures of a reader. */
const PROCEDURES = `import type { AnyProcedure, ProcedureRegistry } from "@procedures/client";
import type { CliClient } from "@procedures/cli-kit";
export interface Job { name: string; state: string }
export declare const registry: ProcedureRegistry;
export declare const lint: AnyProcedure;
export declare const libNew: AnyProcedure;
export declare function connectTo(port: number): CliClient;
`;

describe("the README", () => {
  it("names each option of a program and each input of the procedures", () => {
    const source = readFileSync(join(PACKAGE, "src", "cli.ts"), "utf8");
    const body = /export interface ProcedureCliOptions \{\n([^]*?)\n\}/.exec(source)![1]!;
    const options = [...body.matchAll(/^ {2}(\w+)\??:/gm)].map((match) => match[1]!);
    expect(options).toContain("onProblems");
    const table = README.split("\n## The options\n")[1]!.split("\n## ")[0]!;
    expect(options.filter((option) => !table.includes(`\`${option}\``))).toEqual([]);
    for (const { path, input } of cliKitModule.procedures) {
      const row = README.split("\n").find((line) => line.startsWith(`| \`${path.join(".")}\` |`)) ?? "";
      const fields = Object.keys((input as unknown as { shape: Record<string, unknown> }).shape);
      expect(fields.filter((field) => !row.includes(`\`${field}\``))).toEqual([]);
    }
  });

  it("has an example of a call that runs", async () => {
    const example = examples.find((code) => code.includes("client.call"))!;
    const printed: unknown[] = [];
    const names = { ...client, cliKitModule, console: { log: (value: unknown) => printed.push(value) } };
    const code = example.replace(/^import .*$/gm, "").replace("<unknown, CliArgvOutput>", "");
    await (new Function(...Object.keys(names), `return (async () => {${code}\n})();`)(...Object.values(names)) as Promise<void>);
    expect(printed).toEqual([["lib", "new", "--name=x"]]);
  });
});

describe("the examples of the README", () => {
  let folder: string;
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "cli-kit-readme-"));
    mkdirSync(join(folder, "src"));
    symlinkSync(join(PACKAGE, "node_modules"), join(folder, "node_modules"), "junction");
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("pass the type check, each one as a module of its own", async () => {
    expect(examples.length).toBeGreaterThan(5);
    examples.forEach((code, index) => writeFileSync(join(folder, "src", `example-${String(index)}.ts`), `${code}\nexport {};\n`));
    writeFileSync(join(folder, "src", "procedures.ts"), PROCEDURES);
    const config = {
      compilerOptions: {
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        target: "ES2023",
        lib: ["ES2023", "ESNext.Disposable"],
        module: "NodeNext",
        moduleResolution: "NodeNext",
        types: ["node"],
        paths: { "@procedures/cli-kit": [join(PACKAGE, "src", "index.ts")], "@procedures/cli-kit/module": [join(PACKAGE, "src", "module.ts")] },
      },
      include: ["src"],
    };
    writeFileSync(join(folder, "package.json"), '{"type":"module"}');
    writeFileSync(join(folder, "tsconfig.json"), JSON.stringify(config));
    const tsc = join(PACKAGE, "node_modules", "typescript", "bin", "tsc");
    const output = await new Promise<string>((resolve) => void execFile(process.execPath, [tsc, "-p", folder, "--pretty", "false"], { cwd: folder }, (error, stdout, stderr) => resolve(error === null ? "" : `${error.message}\n${stdout}${stderr}`)));
    expect(output).toBe("");
  }, 120_000);
});
