#!/usr/bin/env node
/**
 * This script measures the cold start of the bin `procedures-mcp` of `@procedures/mcp-server`, and
 * it is the gate of that time. An MCP client stops the start of a server after a time limit
 * (30 seconds in Claude Code), and the first start with npx also installs the packages.
 *
 *   node scripts/mcp-cold-start.ts --tarballs <folder> [--runs <n>] [--limit-ms <n>] [--report-only] --out <file.json>
 *
 * The folder has the packed tarballs of the workspace packages of the server. Each run has its own
 * empty npm cache and its own empty folder, so npx installs each package again. The time of a run
 * goes from the start of npx to the answer of `tools/list` over stdio.
 *
 * The value of the gate is the worst run plus the spread of the runs (the worst minus the best). It
 * must be below the limit. The default limit is half of the 30 seconds. A run with no answer fails
 * the gate. With --report-only a time over the limit is a warning of the workflow run and not a
 * failure, but a run with no answer still fails. The times are true only on an idle runner, so start
 * this script in CI and not on a shared computer.
 *
 * The record of each run counts the packages, the files and the bytes that npx installed. It also has
 * the slow steps of npm from its debug log: a request that npm sent again, a request or a phase of the
 * install that took 2 seconds or more, and each warning. The script prints the steps for a run over
 * the limit and for a run with no answer, so the job tells where the time went.
 */

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { performance } from "node:perf_hooks";
import { readCommandLine } from "./lib/command-line.ts";

const USAGE = "Usage: node scripts/mcp-cold-start.ts --tarballs <folder> [--runs <n>] [--limit-ms <n>] [--report-only] --out <file.json>";

/** The format of the record. */
export const COLD_START_FORMAT = "mcp-cold-start/1";

/** Half of the start limit of Claude Code. */
export const DEFAULT_LIMIT_MS = 15_000;

/** The runs of the gate. */
export const DEFAULT_RUNS = 5;

/** The time after which a run has no answer. */
const RUN_TIMEOUT_MS = 120_000;

/** The least time of a step of npm that the record keeps. */
const SLOW_STEP_MS = 2_000;

/** The most steps of npm that the record of one run keeps. */
const STEP_LIMIT = 40;

/** The packages of one install, with their files and their bytes. */
export interface Installed {
  readonly packages: number;
  readonly files: number;
  readonly bytes: number;
}

/** One start: its time and its count of tools, or the reason of the failure. `npm` has the slow steps of npm. */
export type ColdStart = ({ readonly ms: number; readonly tools: number } | { readonly error: string }) & { readonly npm?: readonly string[]; readonly installed?: Installed };

/** The verdict of the gate over the runs. */
export interface ColdStartVerdict {
  readonly pass: boolean;
  /** The worst run plus the spread, in milliseconds. It is absent when a run failed. */
  readonly valueMs?: number;
  readonly limitMs: number;
  readonly reason: string;
}

/** This function gives the verdict: the worst run plus the spread must be below the limit, and each run must answer. */
export function verdictOf(runs: readonly ColdStart[], limitMs: number = DEFAULT_LIMIT_MS, expected: number = DEFAULT_RUNS): ColdStartVerdict {
  if (runs.length < expected) return { pass: false, limitMs, reason: `${runs.length} of ${expected} runs` };
  const times: number[] = [];
  for (const [index, run] of runs.entries()) {
    if ("error" in run) return { pass: false, limitMs, reason: `run ${index + 1} failed: ${run.error}` };
    if (run.tools === 0) return { pass: false, limitMs, reason: `run ${index + 1} listed no tool` };
    times.push(run.ms);
  }
  const worst = Math.max(...times);
  const valueMs = worst + (worst - Math.min(...times));
  const pass = valueMs < limitMs;
  return { pass, valueMs, limitMs, reason: `worst ${Math.round(worst)} ms plus spread ${Math.round(valueMs - worst)} ms is ${Math.round(valueMs)} ms, limit ${limitMs} ms` };
}

/** This function finds the JavaScript file of npx next to a Node.js program, so no run needs a shell. */
export function npxCli(node: string = process.execPath, exists: (file: string) => boolean = existsSync): string {
  const folder = dirname(node);
  const files = [join(folder, "node_modules", "npm", "bin", "npx-cli.js"), join(folder, "..", "lib", "node_modules", "npm", "bin", "npx-cli.js")];
  const file = files.find((candidate) => exists(candidate));
  if (file === undefined) throw new Error(`no npx-cli.js next to ${node}: looked at ${files.join(", ")}`);
  return file;
}

/** This function gives the arguments of npx: a `-p` for each tarball, then the bin. */
export function npxArguments(tarballs: readonly string[]): string[] {
  if (tarballs.length === 0) throw new Error("no tarball: pack the workspace packages of the server first");
  return ["--yes", ...tarballs.flatMap((file) => ["-p", file]), "--", "procedures-mcp"];
}

/** The start of one server. */
export interface StartOptions {
  /** The arguments of Node.js: the program and its arguments. */
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly timeoutMs?: number;
}

/** This function starts one server, sends the handshake and `tools/list`, and stops the server. It never rejects. */
export async function timeStart({ args, cwd, env, timeoutMs = RUN_TIMEOUT_MS }: StartOptions): Promise<ColdStart> {
  const begin = performance.now();
  const child = spawn(process.execPath, [...args], { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
  const closed = new Promise<void>((done) => child.once("close", () => done()));
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (text: string) => (stderr = (stderr + text).slice(-2000)));
  // A server that ended does not read its input: the exit tells it
  child.stdin.on("error", () => undefined);
  const send = (message: object): void => void child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  const outcome = await new Promise<ColdStart>((done) => {
    const timer = setTimeout(() => done({ error: `no answer in ${timeoutMs} ms` }), timeoutMs);
    const end = (result: ColdStart): void => {
      clearTimeout(timer);
      done(result);
    };
    child.once("error", (error) => end({ error: error.message }));
    child.once("close", (code) => end({ error: `the server ended with code ${code}: ${stderr.trim()}` }));
    createInterface({ input: child.stdout }).on("line", (line) => {
      let message: { id?: unknown; result?: { tools?: unknown[] }; error?: { message?: string } };
      try {
        message = JSON.parse(line) as typeof message;
      } catch {
        end({ error: `a line of stdout is not JSON: ${line.slice(0, 200)}` });
        return;
      }
      if (message.error !== undefined) end({ error: message.error.message ?? "an error with no message" });
      else if (message.id === 1) {
        send({ method: "notifications/initialized" });
        send({ id: 2, method: "tools/list" });
      } else if (message.id === 2) end({ ms: performance.now() - begin, tools: message.result?.tools?.length ?? 0 });
    });
    send({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "cold-start", version: "1.0.0" } } });
  });
  // The end of its input stops the server. The kill is for a server that does not obey.
  child.stdin.end();
  const kill = setTimeout(() => child.kill("SIGKILL"), 10_000);
  await closed;
  clearTimeout(kill);
  return outcome;
}

/** This function gives the lines of a debug log of npm that tell where the time went: a failed or repeated request, a step of `minMs` or more, and each warning. The lines with no time come first, then the slowest steps. */
export function slowSteps(log: string, minMs: number = SLOW_STEP_MS): string[] {
  const msOf = (line: string): number => Number(/\b(\d+)ms\b/.exec(line)?.[1] ?? Infinity);
  return log
    .split(/\r?\n/)
    .map((line) => line.replace(/^\d+ /, ""))
    .filter((line) => /^(warn|error) |\battempt\b/.test(line) || (msOf(line) >= minMs && msOf(line) < Infinity))
    .sort((a, b) => (msOf(a) === msOf(b) ? 0 : msOf(b) - msOf(a)));
}

/** This function gives the steps that the record keeps: the phases and the warnings first, because a slow network has more requests than the limit. */
export function keptSteps(steps: readonly string[], limit: number = STEP_LIMIT): string[] {
  const isRequest = (step: string): boolean => step.startsWith("http ");
  const kept = [...steps.filter((step) => !isRequest(step)), ...steps.filter(isRequest)].slice(0, limit);
  return steps.length > limit ? [...kept, `${steps.length - limit} more steps are not in this record`] : kept;
}

/** This function reads the slow steps from each debug log of an npm cache. npm writes the logs in `_logs`. */
function npmStepsOf(cache: string): string[] {
  const logs = join(cache, "_logs");
  if (!existsSync(logs)) return [];
  const names = readdirSync(logs).filter((name) => name.endsWith(".log")).sort();
  return keptSteps(names.flatMap((name) => slowSteps(readFileSync(join(logs, name), "utf8"))));
}

/** This function counts the packages, the files and the bytes of each install of npx in an npm cache. npx installs in `_npx`. */
export function installedIn(cache: string): Installed {
  const root = join(cache, "_npx");
  let packages = 0;
  let files = 0;
  let bytes = 0;
  if (!existsSync(root)) return { packages, files, bytes };
  for (const entry of readdirSync(root, { withFileTypes: true, recursive: true })) {
    const folder = entry.parentPath.split(sep);
    if (!entry.isFile() || !folder.includes("node_modules")) continue;
    files++;
    bytes += statSync(join(entry.parentPath, entry.name)).size;
    // The manifest of a package is in `node_modules/<name>` or in `node_modules/@<scope>/<name>`
    const name = folder.slice(folder.lastIndexOf("node_modules") + 1);
    if (entry.name === "package.json" && name.length === (name[0]?.startsWith("@") === true ? 2 : 1)) packages++;
  }
  return { packages, files, bytes };
}

/** This function does one cold run: an empty npm cache and an empty folder. */
async function coldRun(npx: string, tarballs: readonly string[]): Promise<ColdStart> {
  const folder = mkdtempSync(join(tmpdir(), "mcp-cold-start-"));
  try {
    const project = join(folder, "project");
    mkdirSync(project);
    const cache = join(folder, "cache");
    const run = await timeStart({
      args: [npx, ...npxArguments(tarballs)],
      cwd: project,
      // npm writes the time of each phase in its debug log only with "timing"
      env: { ...process.env, npm_config_cache: cache, npm_config_timing: "true", npm_config_update_notifier: "false", MCP_BUNDLES: "@procedures/mcp-server" },
    });
    return { ...run, npm: npmStepsOf(cache), installed: installedIn(cache) };
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/** This function reads a count from the command line. */
function countOf(text: string | undefined, fallback: number, flag: string): number {
  if (text === undefined) return fallback;
  const value = Number(text);
  if (!Number.isInteger(value) || value < 1) throw new Error(`${flag} is not a count: ${text}`);
  return value;
}

if (import.meta.main) {
  const line = readCommandLine(process.argv.slice(2), { values: ["tarballs", "runs", "limit-ms", "out"], switches: ["report-only"] }, USAGE);
  const folder = line.value("tarballs");
  const out = line.value("out");
  if (folder === undefined || out === undefined) {
    console.error(USAGE);
    process.exit(2);
  }
  const wanted = countOf(line.value("runs"), DEFAULT_RUNS, "--runs");
  const limitMs = countOf(line.value("limit-ms"), DEFAULT_LIMIT_MS, "--limit-ms");
  const tarballs = readdirSync(folder)
    .filter((file) => file.endsWith(".tgz"))
    .sort()
    .map((file) => resolve(folder, file));
  const npx = npxCli();
  const runs: ColdStart[] = [];
  for (let index = 0; index < wanted; index++) {
    const run = await coldRun(npx, tarballs);
    runs.push(run);
    console.log(`run ${index + 1}: ${"error" in run ? run.error : `${Math.round(run.ms)} ms, ${run.tools} tools`}`);
    if (run.installed) console.log(`  ${run.installed.packages} packages, ${run.installed.files} files, ${(run.installed.bytes / 1e6).toFixed(1)} MB`);
    if ("error" in run || run.ms >= limitMs) for (const step of run.npm ?? []) console.log(`  npm: ${step}`);
  }
  const verdict = verdictOf(runs, limitMs, wanted);
  writeFileSync(out, `${JSON.stringify({ format: COLD_START_FORMAT, platform: process.platform, node: process.version, tarballs: tarballs.length, runs, verdict }, null, 2)}\n`);
  console.log(`${verdict.pass ? "PASS" : "FAIL"}: ${verdict.reason}`);
  const slowOnly = !verdict.pass && verdict.valueMs !== undefined && line.on("report-only");
  if (slowOnly) console.log(`::warning title=MCP cold start::${process.platform}: ${verdict.reason}`);
  process.exitCode = verdict.pass || slowOnly ? 0 : 1;
}
