import { gzipSync } from "node:zlib";
import { build, type Rollup } from "vite";
import { describe, expect, it } from "vitest";
import { LIMIT, moduleBytes, moduleChanges, moduleName, sizeProblems, type WorkerSize } from "./worker-sizes";

const worker = (modules: Record<string, number>, later = 0): WorkerSize => ({ gzip: Object.values(modules).reduce((sum, size) => sum + size, 0), later, modules });

const BASE = worker({ "coeval/index.js": 6000, "client/dist/client.js": 3000, "client/dist/bus.js": 1000 });

describe("moduleName", () => {
  it.each([
    ["../../../node_modules/.pnpm/zod@4.6.7/node_modules/zod/v4/core/util.js", "zod/v4/core/util.js"],
    ["/home/a/repo/packages/client/dist/client/client.js", "client/dist/client/client.js"],
    ["../../client/dist/client/client.js", "client/dist/client/client.js"],
    ["..\\..\\client\\dist\\events\\bus.js?worker", "client/dist/events/bus.js"],
    ["../src/lib/journey.ts", "src/lib/journey.ts"],
    ["../node_modules/@mark1russell7/rational/build/rational-459f6949.js", "@mark1russell7/rational/build/rational.js"],
  ])("%s is %s", (source, name) => expect(moduleName(source)).toBe(name));
});

describe("moduleBytes", () => {
  it("divides the exact size of a minified script between its modules", async () => {
    const files: Record<string, string> = {
      "/entry.js": `import { big } from "/big.js"; import { small } from "/small.js"; console.log(big, small);`,
      "/big.js": `export const big = ${JSON.stringify(Array.from({ length: 300 }, (_, i) => (i * 7919) % 1009))};`,
      "/small.js": "export const small = 'a short text';",
    };
    const result = (await build({
      configFile: false,
      logLevel: "error",
      plugins: [{ name: "files", enforce: "pre", resolveId: (id) => (id in files ? id : null), load: (id) => files[id] ?? null }],
      build: { write: false, minify: "esbuild", sourcemap: "hidden", rollupOptions: { input: "/entry.js" } },
    })) as Rollup.RollupOutput;
    const chunk = result.output[0];
    const bytes = moduleBytes(chunk.code, JSON.parse(chunk.map!.toString()));
    const of = (name: string): number => Object.entries(bytes).find(([key]) => key.endsWith(name))?.[1] ?? 0;
    expect(Object.values(bytes).reduce((sum, size) => sum + size, 0)).toBe(gzipSync(chunk.code).length);
    expect(Object.keys(bytes)[0], "the largest module is first").toMatch(/big\.js$/);
    expect(of("big.js")).toBeGreaterThan(300);
    expect(of("small.js")).toBeGreaterThan(0);
    expect(of("small.js")).toBeLessThan(100);
  });
});

describe("sizeProblems", () => {
  it("accepts a change up to the limit, in the two directions", () => {
    expect(LIMIT).toBe(0.01);
    for (const change of [100, -100]) expect(sizeProblems({ run: BASE }, { run: worker({ ...BASE.modules, "client/dist/bus.js": 1000 + change }) })).toEqual([]);
  });

  it("names the modules that grew, the largest growth first, and not the modules that shrank", () => {
    const now = worker({ "coeval/index.js": 5900, "client/dist/client.js": 3050, "client/dist/bus.js": 1000, "client/dist/remote.js": 2800 });
    const [problem, ...rest] = sizeProblems({ run: BASE }, { run: now });
    expect(rest).toEqual([]);
    expect(problem!.split("\n").slice(0, 3)).toEqual([
      "run grew: 10000 -> 12750 bytes after gzip, +27.5 percent, limit 1 percent. The modules that grew:",
      "  +2800 bytes  client/dist/remote.js (new -> 2800)",
      "  +50 bytes  client/dist/client.js (3000 -> 3050)",
    ]);
    expect(problem).not.toContain("coeval/index.js");
    expect(problem).not.toContain("bus.js");
  });

  it("fails one byte over the limit", () => {
    expect(sizeProblems({ run: BASE }, { run: worker({ ...BASE.modules, "client/dist/bus.js": 1101 }) })).toHaveLength(1);
  });

  it("asks for a new record after a large shrink, so a later growth does not hide", () => {
    const [problem] = sizeProblems({ run: BASE }, { run: worker({ "coeval/index.js": 6000, "client/dist/client.js": 3000 }) });
    expect(problem).toContain("run shrank: 10000 -> 9000 bytes");
    expect(problem).toContain("-1000 bytes  client/dist/bus.js (1000 -> 0)");
    expect(problem).toContain("--write");
  });

  it("finds a worker with no record, and a record with no worker", () => {
    expect(sizeProblems({ old: BASE }, { run: BASE })).toEqual([expect.stringContaining("run has no record"), expect.stringContaining("The record has old")]);
  });

  it("does not fail for the scripts that load later", () => {
    expect(sizeProblems({ run: BASE }, { run: { ...BASE, later: 9000 } })).toEqual([]);
  });
});

describe("moduleChanges", () => {
  it("gives a removed module and a new module, and drops a module with no change", () => {
    expect(moduleChanges(worker({ a: 5, b: 7 }), worker({ b: 7, c: 9 }))).toEqual([
      { name: "c", before: 0, after: 9 },
      { name: "a", before: 5, after: 0 },
    ]);
  });
});
