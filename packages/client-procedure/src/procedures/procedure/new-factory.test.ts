/**
 * procedure.new adds a procedure to a module whose list is the return value of a function, as in the
 * sink package: the function takes the settings of the host. The fixture package compiles before and
 * after, with the strict options of the workspace.
 */

import { afterEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, parse } from "node:path";
import { fileURLToPath } from "node:url";
import type { ProcedureContext } from "@procedures/client";
import { addToRegistration, procedureNew } from "./new.js";

const MODULES = realpathSync(fileURLToPath(new URL("../../../node_modules", import.meta.url)));

/** The function has an option of the host, a nested function with its own return, and a condition */
const FACTORY = `import { createProcedure, defineModule, registerModules, PROCEDURE_REGISTRY, type AnyProcedure, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import * as z from "zod";

const NAME = "@procedures/demo";

/** The settings of the host */
export interface DemoOptions {
  readonly greet?: ((name: string) => string) | undefined;
}

/** This function gives the procedures with the settings of the host. */
export function createDemoProcedures(options: DemoOptions = {}): AnyProcedure[] {
  // return [nothing];
  const greet = options.greet ?? ((name: string): string => {
    return \`hello \${name}\`;
  });
  const first = createProcedure()
    .path(["demo", "first"])
    .input(z.object({ name: z.string() }))
    .output(z.object({ text: z.string() }))
    .meta({ description: "Greet a person", output: "json" })
    .handler(async (input: { name: string }) => ({ text: greet(input.name) }))
    .build();

  return [
    first,
  ];
}

export const demoModule: ProcedureModule = defineModule(NAME, createDemoProcedures());

/** This function gives the module with the settings of the host. */
export function createDemoModule(options: DemoOptions = {}): ProcedureModule {
  return defineModule(NAME, createDemoProcedures(options));
}

export function registerDemoProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [demoModule]);
}
`;

const TSCONFIG = {
  compilerOptions: {
    target: "ES2022",
    module: "NodeNext",
    moduleResolution: "NodeNext",
    strict: true,
    noUnusedLocals: true,
    noUnusedParameters: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    verbatimModuleSyntax: true,
    skipLibCheck: true,
    types: ["node"],
    rootDir: "src",
    outDir: "dist",
  },
  include: ["src"],
};

/** A context whose client serves fs.* from the disk */
const DISK = {
  client: {
    call: async (path: string[], input: { path: string; content?: string }) => {
      switch (path.join(".")) {
        case "fs.exists":
          return { path: input.path, exists: existsSync(input.path) };
        case "fs.read":
          return { path: input.path, content: readFileSync(input.path, "utf8") };
        case "fs.mkdir":
          mkdirSync(input.path, { recursive: true });
          return { path: input.path, created: true };
        case "fs.write":
          mkdirSync(dirname(input.path), { recursive: true });
          writeFileSync(input.path, input.content!);
          return { path: input.path, bytesWritten: input.content!.length };
        default:
          throw new Error(`Unexpected procedure call: ${path.join(".")}`);
      }
    },
  },
} as unknown as ProcedureContext;

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** A package on the disk with this module.ts. On Windows, the temporary folder can be on another drive than the links. */
function fixture(module: string): string {
  const same = parse(tmpdir()).root.toLowerCase() === parse(MODULES).root.toLowerCase();
  const parent = same ? tmpdir() : join(MODULES, ".cache");
  mkdirSync(parent, { recursive: true });
  const root = mkdtempSync(join(parent, "procedure-new-"));
  roots.push(root);
  mkdirSync(join(root, "src"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "demo", type: "module" }));
  writeFileSync(join(root, "tsconfig.json"), JSON.stringify(TSCONFIG));
  writeFileSync(join(root, "src", "module.ts"), module);
  symlinkSync(MODULES, join(root, "node_modules"), process.platform === "win32" ? "junction" : "dir");
  return root;
}

/** The output of the compiler and of the module, after a run of the compiled files */
function compileAndRun(root: string): string {
  const tsc = spawnSync(process.execPath, [join(MODULES, "typescript", "bin", "tsc"), "-p", root], { encoding: "utf8" });
  if (tsc.status !== 0) return tsc.stdout + tsc.stderr;
  const script = `const m = await import("./dist/module.js"); const paths = (list) => list.map((p) => p.path.join(".")).join(); console.log(paths(m.demoModule.procedures), paths(m.createDemoModule({}).procedures));`;
  const run = spawnSync(process.execPath, ["--input-type=module", "-e", script], { cwd: root, encoding: "utf8" });
  return (run.stdout + run.stderr).trim();
}

describe("procedure.new with a list that a function of the module returns", () => {
  it("adds the handler file, the import and the entry, and the package compiles", async () => {
    const root = fixture(FACTORY);
    expect(compileAndRun(root)).toBe("demo.first demo.first");
    const result = await procedureNew({ name: "demo.hello", path: root, dryRun: false }, DISK);
    expect(result.errors).toEqual([]);
    expect(existsSync(join(root, "src", "procedures", "demo", "hello.ts"))).toBe(true);
    const module = readFileSync(join(root, "src", "module.ts"), "utf8");
    expect(module).toContain('import { demoHello } from "./procedures/demo/hello.js";');
    expect(module).toContain("  return [\n    first,\n    demoHelloProcedure,\n  ];");
    // The module of the host settings has the procedure too
    expect(compileAndRun(root)).toBe("demo.first,demo.hello demo.first,demo.hello");
  }, 120_000);

  it("puts the definition before the first use, also when the module comes before the function", async () => {
    const start = FACTORY.indexOf("export const demoModule");
    const end = FACTORY.indexOf("/** This function gives the module with");
    const line = FACTORY.slice(start, end);
    const root = fixture(FACTORY.replace(line, "").replace("/** This function gives the procedures", `${line}/** This function gives the procedures`));
    const result = await procedureNew({ name: "demo.hello", path: root, dryRun: false }, DISK);
    expect(result.errors).toEqual([]);
    expect(compileAndRun(root)).toBe("demo.first,demo.hello demo.first,demo.hello");
  }, 120_000);

  it("writes nothing, and names the function, when the function returns no array literal", async () => {
    const root = fixture(FACTORY.replace("  return [\n    first,\n  ];", "  const list = [first];\n  return list;"));
    const before = readFileSync(join(root, "src", "module.ts"), "utf8");
    const result = await procedureNew({ name: "demo.hello", path: root, dryRun: false }, DISK);
    expect(result.success).toBe(false);
    expect(result.errors[0]).toContain('defineModule gets "createDemoProcedures()", and the function "createDemoProcedures" does not return an array literal');
    expect(readFileSync(join(root, "src", "module.ts"), "utf8")).toBe(before);
    expect(existsSync(join(root, "src", "procedures"))).toBe(false);
    expect(existsSync(join(root, "src", "types.ts"))).toBe(false);
  });
});

describe("addToRegistration with a function call", () => {
  const add = (factory: string, call = "make(options)"): string => {
    const result = addToRegistration(`${factory}\nexport const m = defineModule("x", ${call}, [shellModule]);\n`, "b");
    return "error" in result ? result.error : result.source;
  };

  it("finds the array of each form of function", () => {
    expect(add("const make = (options: Options): AnyProcedure[] => [a];")).toContain("=> [a, b];");
    expect(add("const make = (options: Options) => {\n  return [a];\n};")).toContain("return [a, b];");
    expect(add("function make<T>(options: { a: T }): { list: A }[] | B[] {\n  return [a] as const;\n}")).toContain("return [a, b] as const;");
    expect(add("function make(options) {\n  return [a].map((each) => { return wrap(each); });\n}")).toContain("return [a, b].map(");
  });

  it("refuses a function with two returns, because one list would not get the procedure", () => {
    const error = 'defineModule gets "make(options)", and the function "make" has 2 returns, and procedure.new cannot choose one';
    expect(add("function make(options) {\n  if (options.a) return [a];\n  return [a, c];\n}")).toBe(error);
    expect(add("function make(options) {\n  if (f(options.a)) {\n    return [a];\n  }\n  return [a, c];\n}")).toBe(error);
  });

  it("refuses a value that is not only the array, and a function with no return", () => {
    const error = 'defineModule gets "make(options)", and the function "make" does not return an array literal';
    for (const value of ["return [a][0];", "return [a] ?? c;", "return other(options);", "use([a]);", ""]) expect(add(`function make(options) { ${value} }`), value).toBe(error);
  });

  it("refuses a function of another file, and a longer expression", () => {
    expect(add('import { make } from "./make.js";')).toBe('defineModule gets "make(options)", and this file does not declare the function "make"');
    expect(add("function make(options) { return [a]; }", "make(options).concat(c)")).toBe(
      'defineModule gets "make(options).concat(c)", which is not an array, a variable or a function call of this file',
    );
  });
});
