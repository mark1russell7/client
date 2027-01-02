/** The README against the code: the fields of each input and output, the links, and the type check of each example. */

import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { jsonSchemaOf, type ZodLikeSchema } from "@procedures/client";
import { procedures } from "./module.js";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const README = readFileSync(join(PACKAGE, "README.md"), "utf8");

const fieldsOf = (schema: unknown): string[] => Object.keys((jsonSchemaOf(schema as ZodLikeSchema<unknown>) as { properties?: object } | undefined)?.properties ?? {}).sort();

/** The blocks that show the form of a value start with a brace or a type. Each other block is an example. */
const blocks = [...README.matchAll(/```typescript\n([^]*?)```/g)].map((match) => match[1]!);
const examples = blocks.filter((code) => !code.startsWith("{"));

/** The values that the examples take from their reader. An example with a declaration or an import of the same name uses its own. */
const KNOWN = `
declare global {
  const registry: import("@procedures/client").ProcedureRegistry;
  const client: import("@procedures/client").Client;
  const myProcedure: import("@procedures/client").AnyProcedure;
  const token: string;
  const storage: import("@procedures/peer").HostCollection;
  const session: string;
  const records: readonly import("@procedures/peer/session-copy").SessionRecord[];
  function run(argv: readonly string[]): Promise<{ readonly stdout: string }>;
  type HttpTransportConfig = import("@procedures/peer").HttpTransportConfig;
}
export {};
`;

/** The packages of the examples that this package does not install. */
const OTHERS = ["git", "bundle-dev"].map((name) => `declare module "@procedures/${name}/register";\n`).join("");

describe("the README", () => {
  // The sections with the block of an input
  const shown = procedures.flatMap((procedure) => {
    const name = procedure.path.join(".");
    const section = README.split(`\n### \`${name}\`\n`)[1]?.split(/\n##+ /)[0] ?? "";
    const block = /\*\*Input:\*\*\n```typescript\n\{\n([^]*?)\n\}\n```/.exec(section)?.[1];
    return block === undefined ? [] : [{ name, procedure, fields: [...block.matchAll(/^ {2}(\w+)\??:/gm)].map((match) => match[1]!).sort() }];
  });

  it("has a section for each procedure", () => {
    const missing = procedures.map(({ path }) => path.join(".")).filter((name) => !README.includes(`\n### \`${name}\`\n`));
    expect(missing).toEqual([]);
    expect(shown.length).toBeGreaterThanOrEqual(7);
  });

  it.each(shown)("has each input field of $name, and no other field", ({ procedure, fields }) => {
    expect(fields).toEqual(fieldsOf(procedure.input));
  });

  it("names only files that exist", () => {
    const links = [...README.matchAll(/\]\((\.{1,2}\/[^)#]+)/g)].map((match) => match[1]!);
    expect(links.filter((link) => !existsSync(join(PACKAGE, link)))).toEqual([]);
  });
});

describe("the examples of the README", () => {
  let folder: string;
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "peer-readme-"));
    mkdirSync(join(folder, "src"));
    symlinkSync(join(PACKAGE, "node_modules"), join(folder, "node_modules"), "junction");
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("pass the type check, each one as a module of its own", async () => {
    expect(examples.length).toBeGreaterThan(15);
    examples.forEach((code, index) => void writeFileSync(join(folder, "src", `example-${index}.ts`), `${code}\nexport {};\n`));
    writeFileSync(join(folder, "src", "known.ts"), KNOWN);
    writeFileSync(join(folder, "src", "others.d.ts"), OTHERS);
    const source = (path: string): string[] => [join(PACKAGE, "src", path)];
    const entries = { "": "index.ts", "/register": "register.ts", "/http": "http/index.ts", "/local-caller": "local-caller.ts", "/page-follow": "page-follow.ts", "/session-copy": "session-copy.ts" };
    const config = {
      compilerOptions: {
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        target: "ES2023",
        module: "NodeNext",
        moduleResolution: "NodeNext",
        types: ["node"],
        paths: Object.fromEntries(Object.entries(entries).map(([entry, path]) => [`@procedures/peer${entry}`, source(path)])),
      },
      include: ["src"],
    };
    writeFileSync(join(folder, "package.json"), '{"type":"module"}');
    writeFileSync(join(folder, "tsconfig.json"), JSON.stringify(config));
    const manifest = createRequire(import.meta.url).resolve("typescript/package.json");
    const { bin } = JSON.parse(readFileSync(manifest, "utf8")) as { bin: Record<string, string> };
    const run = promisify(execFile)(process.execPath, [join(dirname(manifest), bin["tsc"]!), "-p", folder, "--pretty", "false"], { cwd: folder, timeout: 100_000 });
    const output = await run.catch((error: { stdout?: string }) => ({ stdout: error.stdout ?? String(error) }));
    expect(output.stdout).toBe("");
  }, 120_000);
});
