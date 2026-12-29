/**
 * vitest.run and vitest.coverage with a fake runCommand: the argument list, a run that did not
 * start or that a signal ended, and the reports that are missing. No vitest starts.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseCLI } from "vitest/node";
import { createRegistry, headroomLease, invokePath, jobLeaseInterceptor } from "@procedures/client";

const runCommand = vi.hoisted(() => vi.fn());
vi.mock("@procedures/shell/command", () => ({ runCommand }));

const { vitestCoverage, vitestRun } = await import("./procedures/vitest/run.js");
const { resolveVitestCli } = await import("./vitest-cli.js");
const { vitestModule } = await import("./module.js");
const { VitestRunInputSchema } = await import("./types.js");

const cwd = join(dirname(fileURLToPath(import.meta.url)), "..");
const ctx = { metadata: {} };

interface Run {
  exitCode?: number;
  signal?: string;
  error?: string;
  report?: object;
  coverage?: object;
}

/** runCommand gives `run`, and writes the report files that `run` names. */
function fake(run: Run): void {
  runCommand.mockImplementation(async (_command: string, options: { args: string[] }) => {
    const args = options.args;
    const reportFile = args[args.indexOf("--outputFile.json") + 1]!;
    if (run.report) writeFileSync(reportFile, JSON.stringify(run.report));
    const coverageDir = args.find((arg) => arg.startsWith("--coverage.reportsDirectory="))?.split("=")[1];
    if (run.coverage && coverageDir) {
      mkdirSync(coverageDir, { recursive: true });
      writeFileSync(join(coverageDir, "coverage-summary.json"), JSON.stringify(run.coverage));
    }
    const exitCode = run.exitCode ?? 0;
    return { exitCode, stdout: "", stderr: "", success: exitCode === 0, duration: 1, ...(run.signal ? { signal: run.signal } : {}), ...(run.error ? { error: run.error } : {}) };
  });
}

beforeEach(() => {
  runCommand.mockReset();
});

describe("vitest.run with a fake runCommand", () => {
  it("gives the patterns, the excludes and the options to vitest", async () => {
    fake({ report: { success: true, numPassedTests: 3, numFailedTests: 0, numPendingTests: 0, startTime: Date.now() } });
    const result = await vitestRun({ cwd, include: ["sum"], exclude: ["slow"], reporter: "json", passWithNoTests: true }, ctx);
    expect(result).toMatchObject({ success: true, passed: 3, failed: 0, exitCode: 0 });
    const args = runCommand.mock.calls[0]![1].args as string[];
    expect(args.slice(1, 4)).toEqual(["run", "--reporter", "default"]);
    expect(args.slice(-4)).toEqual(["sum", "--exclude", "slow", "--passWithNoTests"]);
  });

  it("gives each option of a run to vitest as one word", async () => {
    fake({ report: { success: true } });
    const options = { maxWorkers: "50%", config: "unit.config.ts", root: "packages/a", dir: "src", projects: ["unit", "-e2e"], testNamePattern: "-adds two", bail: 1 };
    await vitestRun({ cwd, include: ["sum"], ...options }, ctx);
    const args = runCommand.mock.calls[0]![1].args as string[];
    expect(args.slice(args.indexOf("sum") + 1)).toEqual([
      "--maxWorkers=50%",
      "--config=unit.config.ts",
      "--root=packages/a",
      "--dir=src",
      "--testNamePattern=-adds two",
      "--bail=1",
      "--project=unit",
      "--project=-e2e",
    ]);
    // Vitest itself reads the words, so a wrong option name fails here
    expect(parseCLI(["vitest", ...args.slice(1)])).toMatchObject({
      filter: ["sum"],
      options: { maxWorkers: "50%", config: "unit.config.ts", root: "packages/a", dir: "src", testNamePattern: "-adds two", bail: 1, project: ["unit", "-e2e"] },
    });
  });

  it("refuses a count of workers that is not a count, and an empty path", () => {
    for (const input of [{ maxWorkers: "0" }, { maxWorkers: "many" }, { config: "" }, { root: "" }, { bail: -1 }]) {
      expect(VitestRunInputSchema.safeParse(input).success, JSON.stringify(input)).toBe(false);
    }
  });

  it("refuses watch mode and an exclude that is an option", async () => {
    await expect(vitestRun({ cwd, watch: true }, ctx)).rejects.toThrow("Use vitest.watch");
    await expect(vitestRun({ cwd, exclude: ["--globals"] }, ctx)).rejects.toThrow(/Invalid test pattern/);
    expect(runCommand).not.toHaveBeenCalled();
  });

  it("throws when vitest did not start", async () => {
    fake({ exitCode: 1, error: "spawn EACCES" });
    await expect(vitestRun({ cwd }, ctx)).rejects.toThrow("vitest did not start: spawn EACCES");
  });

  it("counts a run with no report from its exit code, and a signal as a failure", async () => {
    fake({ exitCode: 0 });
    expect(await vitestRun({ cwd }, ctx)).toMatchObject({ success: true, passed: 0, failed: 0, exitCode: 0 });
    fake({ exitCode: 1, signal: "SIGTERM" });
    expect(await vitestRun({ cwd }, ctx)).toMatchObject({ success: false, failed: 1, exitCode: -1 });
  });
});

describe("vitest.coverage with a fake runCommand", () => {
  it("fails a threshold when there is no coverage report", async () => {
    fake({ report: { success: true } });
    const result = await vitestCoverage({ cwd, threshold: 50 }, ctx);
    expect(result.success).toBe(false);
    expect(result.stderr).toContain("No coverage report");
  });

  it("reads 0 for a metric that the summary does not give, and no coverage for a summary with no total", async () => {
    fake({ report: { success: true }, coverage: { total: { lines: { pct: 80 }, branches: {} } } });
    expect((await vitestRun({ cwd, coverage: true }, ctx)).coverage).toEqual({ lines: 80, branches: 0, functions: 0, statements: 0 });
    fake({ report: { success: true }, coverage: {} });
    expect((await vitestRun({ cwd, coverage: true }, ctx)).coverage).toBeUndefined();
  });
});

describe("resolveVitestCli", () => {
  function project(vitest?: object): string {
    const dir = mkdtempSync(join(tmpdir(), "vitest-cli-"));
    writeFileSync(join(dir, "package.json"), "{}");
    if (vitest) {
      mkdirSync(join(dir, "node_modules", "vitest"), { recursive: true });
      writeFileSync(join(dir, "node_modules", "vitest", "package.json"), JSON.stringify({ name: "vitest", ...vitest }));
    }
    return dir;
  }

  // No "vitest is not installed" case: resolution walks up from the temp dir, and on the CI
  // runner a vitest above it resolves, so the outcome depends on the machine.
  it("reads a bin that is a string, and fails with no bin", () => {
    const withBin = project({ bin: "vitest.mjs" });
    expect(resolveVitestCli(withBin)).toBe(join(withBin, "node_modules", "vitest", "vitest.mjs"));
    expect(() => resolveVitestCli(project({}))).toThrow('has no "vitest" bin');
  });
});

describe("vitest.run with the lease of a job", () => {
  it("runs vitest under the lease, with the typed call of the run", async () => {
    fake({});
    const interceptors = [jobLeaseInterceptor({ lease: headroomLease() })];
    await invokePath(["vitest", "run"], { cwd, include: ["sum"] }, { registry: createRegistry(vitestModule), interceptors });
    const [command, options] = runCommand.mock.calls[0] as [string, { args: string[] }];
    expect(command).toBe("headroom");
    expect(options.args.slice(0, 7)).toEqual(["run", "--mem", "auto", "--key", '{"procedure":"vitest.run","kind":"test","input":{"include":["sum"]}}', "--", process.execPath]);
    expect(options.args[8]).toBe("run");
  });

  it("puts each input of a run that changes its memory in the typed call", () => {
    const run = createRegistry(vitestModule).get(["vitest", "run"])!;
    // These inputs name a folder, a report or a mode that the procedure refuses
    const noChange = ["cwd", "reporter", "watch"];
    expect([...run.metadata.job!.inputs!, ...noChange].sort()).toEqual(Object.keys(VitestRunInputSchema.shape).sort());
  });
});
