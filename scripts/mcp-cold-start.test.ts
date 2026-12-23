import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { installedIn, keptSteps, npxArguments, npxCli, slowSteps, timeStart, verdictOf, type ColdStart } from "./mcp-cold-start.ts";

// The tests of the cold start gate of `procedures-mcp`. They time no real start: the server is a small file.

const folder = mkdtempSync(join(tmpdir(), "mcp-cold-start-test-"));
after(() => rmSync(folder, { recursive: true, force: true }));

const runs = (...times: number[]): ColdStart[] => times.map((ms) => ({ ms, tools: 4 }));

describe("verdictOf", () => {
  it("adds the spread to the worst run", () => {
    const verdict = verdictOf(runs(8000, 9000, 8500, 8200, 10_000));
    assert.equal(verdict.valueMs, 12_000);
    assert.equal(verdict.pass, true);
  });
  it("refuses runs whose worst is below the limit but whose spread is large", () => {
    const verdict = verdictOf(runs(5000, 5000, 5000, 5000, 11_000));
    assert.equal(verdict.valueMs, 17_000);
    assert.equal(verdict.pass, false);
  });
  it("refuses a value that is equal to the limit", () => assert.equal(verdictOf(runs(15_000, 15_000, 15_000, 15_000, 15_000)).pass, false));
  it("refuses a failed run, a run with no tool and a missing run", () => {
    assert.match(verdictOf([...runs(1, 1, 1, 1), { error: "no answer" }]).reason, /run 5 failed: no answer/);
    assert.match(verdictOf([...runs(1, 1, 1, 1), { ms: 1, tools: 0 }]).reason, /run 5 listed no tool/);
    assert.match(verdictOf(runs(1, 1)).reason, /2 of 5 runs/);
  });
});

describe("slowSteps", () => {
  it("keeps a repeated request, a slow step and a warning, the slowest first, and drops the other lines", () => {
    const log = [
      "0 verbose cli node npx",
      "12 http fetch GET 200 https://registry.npmjs.org/zod 45ms (cache miss)",
      "13 http fetch GET 200 https://registry.npmjs.org/hono 70123ms attempt #3 (cache miss)",
      "14 http fetch GET https://registry.npmjs.org/ajv attempt 1 failed with ECONNRESET",
      "15 timing reify:unpack Completed in 2000ms",
      "16 timing reify:build Completed in 1999ms",
      "17 warn tar TAR_ENTRY_ERROR EPERM",
    ];
    const kept = [log[3]!, log[6]!, log[2]!, log[4]!].map((line) => line.replace(/^\d+ /, ""));
    assert.deepEqual(slowSteps(log.join("\r\n")), kept);
    assert.deepEqual(slowSteps(""), []);
  });
});

describe("keptSteps", () => {
  const requests = Array.from({ length: 60 }, (_, index) => `http fetch GET 200 https://registry.npmjs.org/p${index} 3000ms`);

  it("keeps each phase and each warning also after many slow requests, and tells how many steps are gone", () => {
    const kept = keptSteps([...requests, "timing reify:unpack Completed in 61000ms", "warn tar TAR_ENTRY_ERROR EPERM"], 40);
    assert.equal(kept.length, 41);
    assert.deepEqual(kept.slice(0, 3), ["timing reify:unpack Completed in 61000ms", "warn tar TAR_ENTRY_ERROR EPERM", requests[0]]);
    assert.equal(kept.at(-1), "22 more steps are not in this record");
  });
  it("keeps all steps when they are not over the limit", () => {
    assert.deepEqual(keptSteps(requests.slice(0, 3), 3), requests.slice(0, 3));
    assert.deepEqual(keptSteps([], 3), []);
  });
});

describe("installedIn", () => {
  it("counts each package one time, with its files and its bytes, and gives zero for an empty cache", () => {
    const cache = join(folder, "cache");
    assert.deepEqual(installedIn(cache), { packages: 0, files: 0, bytes: 0 });
    const modules = join(cache, "_npx", "0a1b", "node_modules");
    const files = ["one/package.json", "one/dist/package.json", "@scope/two/package.json", "@scope/two/node_modules/three/package.json", "@scope/two/dist/index.js"];
    for (const file of files) {
      mkdirSync(join(modules, file, ".."), { recursive: true });
      writeFileSync(join(modules, file), "{}");
    }
    // The manifest that npx writes for itself is not a file of a package
    writeFileSync(join(cache, "_npx", "0a1b", "package.json"), "{}");
    assert.deepEqual(installedIn(cache), { packages: 3, files: 5, bytes: 10 });
  });
});

describe("npx", () => {
  it("gives a -p for each tarball, then the bin", () => {
    assert.deepEqual(npxArguments(["/a.tgz", "/b.tgz"]), ["--yes", "-p", "/a.tgz", "-p", "/b.tgz", "--", "procedures-mcp"]);
    assert.throws(() => npxArguments([]), /no tarball/);
  });
  it("finds the file of npx on Windows and on Linux, and tells where it looked", () => {
    assert.equal(npxCli("/n/node", (file) => file === join("/n", "node_modules", "npm", "bin", "npx-cli.js")), join("/n", "node_modules", "npm", "bin", "npx-cli.js"));
    assert.equal(npxCli("/n/bin/node", (file) => file.includes("lib")), join("/n", "lib", "node_modules", "npm", "bin", "npx-cli.js"));
    assert.throws(() => npxCli("/n/node", () => false), /no npx-cli\.js/);
  });
});

describe("timeStart", () => {
  const start = (name: string, source: string, timeoutMs = 10_000): Promise<ColdStart> => {
    const file = join(folder, `${name}.mjs`);
    writeFileSync(file, source);
    return timeStart({ args: [file], cwd: folder, env: process.env, timeoutMs });
  };
  const SERVER = `
    import { createInterface } from "node:readline";
    createInterface({ input: process.stdin }).on("line", (line) => {
      const { id, method } = JSON.parse(line);
      if (method === "initialize") console.log(JSON.stringify({ jsonrpc: "2.0", id, result: {} }));
      if (method === "tools/list") console.log(JSON.stringify({ jsonrpc: "2.0", id, result: { tools: [{}, {}] } }));
    });`;

  it("gives the time and the count of tools of a server that answers", async () => {
    const run = await start("good", SERVER);
    assert.ok("ms" in run && run.ms > 0);
    assert.equal(run.tools, 2);
  });
  it("gives the reason of a server that ends, writes text to stdout or does not answer", async () => {
    const ended = await start("ended", `console.error("no such bundle"); process.exit(1);`);
    assert.ok("error" in ended && /code 1: no such bundle/.test(ended.error));
    const noisy = await start("noisy", `console.log("hello"); process.stdin.resume();`);
    assert.ok("error" in noisy && /not JSON: hello/.test(noisy.error));
    const silent = await start("silent", "process.stdin.resume();", 300);
    assert.ok("error" in silent && /no answer in 300 ms/.test(silent.error));
  });
});
