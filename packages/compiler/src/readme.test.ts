/**
 * The examples of README.md. The test type-checks each block against the sources of the package, so an example that
 * does not compile is an error. The names that an example takes from its reader (a program, a client) are globals.
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const README = readFileSync(join(packageDir, "README.md"), "utf8");

/** The sources of the entries that the examples import. */
const ENTRIES: Record<string, string> = { "": "index", "/api": "api", "/register": "register", "/wraps/module": "wraps-module", "/generate": "generate" };

const GLOBALS = `
type Client = import("@procedures/client").Client;
declare const program: unknown;
declare const input: unknown;
declare const token: string;
declare const client: Client;
declare const registry: import("@procedures/client").ProcedureRegistry;
declare const ctx: import("@procedures/client").ProcedureContext;
declare const expose: (path: string[]) => boolean;
declare const policy: { readonly expose: (path: string[]) => boolean };
declare const ProcedureServer: typeof import("@procedures/client").ProcedureServer;
declare const console: { log(...values: unknown[]): void };
declare function writeFile(path: string, text: string): Promise<void>;
declare function fetch(url: string, init: object): Promise<{ readonly status: number; text(): Promise<string>; readonly headers: { get(name: string): string | null } }>;
`;

/** The blocks whose imports are this package and the client. A block with another module needs a package that is not here. */
function blocksOf(text: string): string[] {
  const blocks = [...text.matchAll(/^```typescript\n([\s\S]*?)^```$/gm)].map((match) => match[1]!);
  return blocks.filter((block) => [...block.matchAll(/(?:from|import) "([^"]+)"/g)].every(([, name]) => /^@procedures\/(client|compiler)(\/|$)/.test(name!)));
}

describe("the README", () => {
  it("has examples that compile", () => {
    const blocks = blocksOf(README);
    expect(blocks.length).toBeGreaterThan(7);
    const manifestPath = createRequire(join(packageDir, "package.json")).resolve("typescript/package.json");
    const typescript = JSON.parse(readFileSync(manifestPath, "utf8")) as { bin: string | Record<string, string> };
    const tsc = join(dirname(manifestPath), typeof typescript.bin === "string" ? typescript.bin : typescript.bin["tsc"]!);
    const dir = mkdtempSync(join(tmpdir(), "procedures-readme-"));
    try {
      writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
      writeFileSync(join(dir, "globals.d.ts"), GLOBALS);
      blocks.forEach((block, index) => writeFileSync(join(dir, `block-${index + 1}.ts`), `${block}\nexport {};\n`));
      const paths: Record<string, string[]> = { "@procedures/client": [join(packageDir, "node_modules/@procedures/client/dist/index.d.ts")] };
      for (const [entry, file] of Object.entries(ENTRIES)) paths[`@procedures/compiler${entry}`] = [join(packageDir, `src/${file}.ts`)];
      writeFileSync(
        join(dir, "tsconfig.json"),
        JSON.stringify({
          extends: join(packageDir, "tsconfig.json"),
          compilerOptions: { noEmit: true, composite: false, incremental: false, rootDir: "/", noUnusedLocals: false, paths },
          include: ["${configDir}/*.ts"],
          exclude: [],
        }),
      );
      const result = spawnSync(process.execPath, [tsc, "-p", join(dir, "tsconfig.json"), "--pretty", "false"], { cwd: dir, encoding: "utf8", timeout: 120_000 });
      expect(`${result.stdout}${result.stderr}`.trim()).toBe("");
      expect(result.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
