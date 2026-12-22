#!/usr/bin/env node
/**
 * This script profiles the setup measure of the core workloads in two trees (O90): which files give
 * the time from the start of the process to the end of call 1, and how many bytes each one loads.
 *
 *   node scripts/setup-profile.ts --base <folder> --head <folder> [--base-ref <sha>] [--head-ref <sha>]
 *     [--inputs <id>,<id>] [--repeats <n>] [--head-cache <folder>] --out <file.json>
 *
 * Each repeat starts the child `bench-paired-child.ts` once in each tree, with `--input <id>`,
 * `--cpu-prof` and the hook `setup-profile-hook.ts`. The order of the trees changes at each repeat.
 * The self time of a file is the time of the CPU samples in the code of that file: its compile, its
 * evaluation and the calls of its functions. Samples with no file go to their name, for example
 * `(garbage collector)`. The bytes of a file are the bytes of its source. A file of a package of
 * `node_modules` counts as its package (`npm:<name>`). The modules of a key are the count of the
 * modules that the hook saw for it. The counts and the bytes do not depend on the time: they show
 * the work of the module loader without noise.
 *
 * The profiler and the hook make the process slower, so the setup time of this script is not the
 * setup measure of the paired bench. Use the difference of the two trees, file by file, and the share
 * of each file in the added self time.
 *
 * With `--head-cache`, each child of the head uses the V8 compile cache in that folder (O90). Before
 * the repeats, the script starts the head child once for each input to fill the cache. Thus the
 * head shows a warm cache, and the base and the head can be the same tree.
 *
 * The script writes the JSON record to `--out`, and the same tables as Markdown next to it (`.md`).
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readCommandLine } from "./lib/command-line.ts";

const HERE = dirname(fileURLToPath(import.meta.url));

/** The setup measures that the script profiles when `--inputs` is not given. */
export const SETUP_INPUTS = ["exec-one-call-setup", "exec-chain-50-setup", "exec-map-100-setup", "hydrate-200-refs-setup"];

/** A CPU profile of V8, as `--cpu-prof` writes it: only the fields that the script reads. */
export interface CpuProfile {
  readonly nodes: readonly { readonly id: number; readonly callFrame: { readonly url: string; readonly functionName: string } }[];
  readonly samples: readonly number[];
  readonly timeDeltas: readonly number[];
}

/** One profiled process: its setup time, and the self time, the bytes and the modules of each key. */
export interface Repeat {
  readonly setupMs: number;
  readonly self: Readonly<Record<string, number>>;
  readonly bytes: Readonly<Record<string, number>>;
  readonly modules: Readonly<Record<string, number>>;
}

/** The summary of the repeats of one tree. */
export interface Summary {
  readonly repeats: number;
  readonly setupMs: number;
  readonly totalMs: number;
  readonly totalBytes: number;
  readonly totalModules: number;
  readonly files: Readonly<Record<string, { ms: number; bytes: number; modules: number }>>;
}

/** A row of the difference of the two trees: one key or one group. */
export interface DiffRow {
  readonly key: string;
  readonly baseMs: number;
  readonly headMs: number;
  readonly baseBytes: number;
  readonly headBytes: number;
  readonly baseModules: number;
  readonly headModules: number;
  readonly addedMs: number;
  readonly addedBytes: number;
  readonly addedModules: number;
  /** The share of the row in the added self time of all keys. */
  readonly share: number;
}

/** The difference of the head and the base. */
export interface Diff {
  readonly addedMs: number;
  readonly addedBytes: number;
  readonly addedModules: number;
  readonly files: readonly DiffRow[];
  readonly groups: readonly DiffRow[];
}

/** The record of one input. */
export interface InputRecord {
  readonly base: Summary;
  readonly head: Summary;
  readonly diff: Diff;
}

/**
 * This function gives the key of a file: its path in the tree with `/`, `npm:<name>` for a package
 * of `node_modules`, `node:internal` for a module of Node.js, or `other`.
 */
export function keyOf(url: string, tree: string): string {
  if (url.startsWith("node:")) return "node:internal";
  if (!url.startsWith("file:")) return "other";
  const path = fileURLToPath(url).split(sep).join("/");
  const at = path.lastIndexOf("/node_modules/");
  if (at !== -1) {
    const parts = path.slice(at + "/node_modules/".length).split("/");
    return `npm:${parts[0].startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0]}`;
  }
  const rel = relative(tree, fileURLToPath(url)).split(sep).join("/");
  return rel.startsWith("..") ? "other" : rel;
}

/**
 * This function gives the group of a key: `packages/<folder>` for a file of a package of the tree,
 * `npm` for a package of `node_modules`, or the key.
 */
export function groupOf(key: string): string {
  if (key.startsWith("npm:")) return "npm";
  const m = /^packages\/[^/]+/.exec(key);
  return m === null ? key : m[0];
}

/**
 * This function gives the self time of each key in a CPU profile, in milliseconds. The time of a
 * sample is the time to the next sample.
 */
export function selfTimesOf(profile: CpuProfile, tree: string): Record<string, number> {
  // V8 gives names such as "(garbage collector)" and "(program)" to the samples with no file
  const nameOf = (name: string) => (name.startsWith("(") ? name : `(${name || "native"})`);
  const keyOfNode = new Map(profile.nodes.map((n) => [n.id, n.callFrame.url === "" ? nameOf(n.callFrame.functionName) : keyOf(n.callFrame.url, tree)]));
  const ms: Record<string, number> = {};
  for (let i = 0; i < profile.samples.length; i++) {
    const key = keyOfNode.get(profile.samples[i]) ?? "other";
    ms[key] = (ms[key] ?? 0) + (profile.timeDeltas[i + 1] ?? 0) / 1000;
  }
  return ms;
}

/** This function gives the bytes of each key, from the list of the hook. */
export function bytesOf(modules: readonly { url: string; bytes: number }[], tree: string): Record<string, number> {
  const bytes: Record<string, number> = {};
  for (const m of modules) {
    const key = keyOf(m.url, tree);
    bytes[key] = (bytes[key] ?? 0) + m.bytes;
  }
  return bytes;
}

/** This function gives the count of the modules of each key, from the list of the hook. */
export function modulesOf(modules: readonly { url: string }[], tree: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const m of modules) {
    const key = keyOf(m.url, tree);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

const median = (values: readonly number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length === 0 ? NaN : s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/**
 * This function gives the summary of the repeats of one tree: the median setup time, and for each
 * key the mean self time, the bytes and the modules.
 */
export function summaryOf(repeats: readonly Repeat[]): Summary {
  const files: Record<string, { ms: number; bytes: number; modules: number }> = {};
  const fileOf = (key: string) => (files[key] ??= { ms: 0, bytes: 0, modules: 0 });
  for (const r of repeats) {
    for (const [key, ms] of Object.entries(r.self)) fileOf(key).ms += ms / repeats.length;
    for (const [key, bytes] of Object.entries(r.bytes)) fileOf(key).bytes = Math.max(fileOf(key).bytes, bytes);
    for (const [key, count] of Object.entries(r.modules)) fileOf(key).modules = Math.max(fileOf(key).modules, count);
  }
  const sum = (field: "ms" | "bytes" | "modules") => Object.values(files).reduce((s, f) => s + f[field], 0);
  return { repeats: repeats.length, setupMs: median(repeats.map((r) => r.setupMs)), totalMs: sum("ms"), totalBytes: sum("bytes"), totalModules: sum("modules"), files };
}

/**
 * This function gives the difference of the head and the base, for each key and for each group,
 * with the share of each row in the added self time. The rows go from the largest added time.
 */
export function diffOf(base: Summary, head: Summary): Diff {
  const added = head.totalMs - base.totalMs;
  const rowsBy = (by: (key: string) => string): DiffRow[] => {
    const rows = new Map<string, { key: string; baseMs: number; headMs: number; baseBytes: number; headBytes: number; baseModules: number; headModules: number }>();
    const add = (summary: Summary, side: "base" | "head") => {
      for (const [key, f] of Object.entries(summary.files)) {
        const row = rows.get(by(key)) ?? { key: by(key), baseMs: 0, headMs: 0, baseBytes: 0, headBytes: 0, baseModules: 0, headModules: 0 };
        if (side === "base") (row.baseMs += f.ms), (row.baseBytes += f.bytes), (row.baseModules += f.modules);
        else (row.headMs += f.ms), (row.headBytes += f.bytes), (row.headModules += f.modules);
        rows.set(row.key, row);
      }
    };
    add(base, "base");
    add(head, "head");
    return [...rows.values()]
      .map((r) => ({ ...r, addedMs: r.headMs - r.baseMs, addedBytes: r.headBytes - r.baseBytes, addedModules: r.headModules - r.baseModules, share: (r.headMs - r.baseMs) / added }))
      .sort((a, b) => b.addedMs - a.addedMs);
  };
  return { addedMs: added, addedBytes: head.totalBytes - base.totalBytes, addedModules: head.totalModules - base.totalModules, files: rowsBy((k) => k), groups: rowsBy(groupOf) };
}

/**
 * This function gives the Markdown of a record: for each input, the totals, the groups and the
 * files with the largest added self time.
 */
export function markdownOf(record: { base: { ref: string }; head: { ref: string; compileCache?: string }; inputs: Record<string, InputRecord> }, top = 25): string {
  const f = (x: number, d = 2) => x.toFixed(d);
  const kb = (b: number) => (b / 1024).toFixed(1);
  const lines = [`# Setup profile`, "", `Base \`${record.base.ref}\`, head \`${record.head.ref}\`. Self time: the mean of the repeats, in ms, with the profiler on.${record.head.compileCache === undefined ? "" : ` The head uses a ${record.head.compileCache} compile cache.`}`];
  const table = (rows: readonly DiffRow[]) => [
    "| File | Base ms | Head ms | Added ms | Share | Base KB | Head KB | Added KB | Base modules | Head modules | Added modules |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
    ...rows.map((r) => `| \`${r.key}\` | ${f(r.baseMs)} | ${f(r.headMs)} | ${f(r.addedMs)} | ${f(r.share * 100, 1)} % | ${kb(r.baseBytes)} | ${kb(r.headBytes)} | ${kb(r.addedBytes)} | ${r.baseModules} | ${r.headModules} | ${r.addedModules} |`),
  ];
  for (const [id, x] of Object.entries(record.inputs)) {
    lines.push(
      "",
      `## \`${id}\``,
      "",
      `Setup (median, profiler on): ${f(x.base.setupMs, 1)} ms to ${f(x.head.setupMs, 1)} ms. Self time of all samples: ${f(x.base.totalMs, 1)} ms to ${f(x.head.totalMs, 1)} ms (added ${f(x.diff.addedMs, 1)} ms). Loaded source: ${kb(x.base.totalBytes)} KB to ${kb(x.head.totalBytes)} KB, in ${x.base.totalModules} to ${x.head.totalModules} modules. Repeats: ${x.head.repeats}.`,
      "",
      "### Groups",
      "",
      ...table(x.diff.groups),
      "",
      `### The ${top} files with the largest added self time`,
      "",
      ...table(x.diff.files.slice(0, top)),
    );
  }
  return `${lines.join("\n")}\n`;
}

/**
 * This function starts the setup child once in a tree, with the profiler and the hook, and gives
 * its setup time, and the self time, the bytes and the modules of each key.
 */
function profileOnce(tree: string, input: string, cache?: string): Repeat {
  const dir = mkdtempSync(join(tmpdir(), "setup-profile-"));
  try {
    const modulesFile = join(dir, "modules.json");
    const r = spawnSync(
      process.execPath,
      ["--cpu-prof", "--cpu-prof-dir", dir, "--cpu-prof-interval", "100", "--import", pathToFileURL(join(HERE, "setup-profile-hook.ts")).href, join(HERE, "bench-paired-child.ts"), "--tree", tree, "--input", input, "--warmup", "0", ...(cache === undefined ? [] : ["--compile-cache", cache])],
      { encoding: "utf8", env: { ...process.env, SETUP_PROFILE_MODULES: modulesFile } },
    );
    if (r.status !== 0) throw new Error(`${tree} ${input}: the child exited with ${r.status}: ${r.stderr}`);
    const last = r.stdout.trim().split("\n").at(-1) ?? "{}";
    const profileFile = readdirSync(dir).find((name) => name.endsWith(".cpuprofile"));
    if (profileFile === undefined) throw new Error(`${tree} ${input}: the child wrote no CPU profile`);
    const loaded = JSON.parse(readFileSync(modulesFile, "utf8")) as { url: string; bytes: number }[];
    return {
      setupMs: JSON.parse(last).ms,
      self: selfTimesOf(JSON.parse(readFileSync(join(dir, profileFile), "utf8")), tree),
      bytes: bytesOf(loaded, tree),
      modules: modulesOf(loaded, tree),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const usage = "node scripts/setup-profile.ts --base <folder> --head <folder> [--base-ref <sha>] [--head-ref <sha>] [--inputs <ids>] [--repeats <n>] [--head-cache <folder>] --out <file.json>";
  const line = readCommandLine(process.argv.slice(2), { values: ["base", "head", "base-ref", "head-ref", "inputs", "repeats", "head-cache", "out"] }, usage);
  const [baseArg, headArg, out] = [line.value("base"), line.value("head"), line.value("out")];
  if (baseArg === undefined || headArg === undefined || out === undefined) {
    console.error(`Usage: ${usage}`);
    process.exit(2);
  }
  const trees = { base: resolve(baseArg), head: resolve(headArg) };
  const inputs = (line.value("inputs") ?? SETUP_INPUTS.join(",")).split(",").filter((s) => s !== "");
  const repeats = Number(line.value("repeats") ?? "10");
  const headCacheArg = line.value("head-cache");
  const cache = { base: undefined, head: headCacheArg === undefined ? undefined : resolve(headCacheArg) };
  const result: Record<string, InputRecord> = {};
  for (const input of inputs) {
    // The first child of the head writes the cache, with the same flags as the profiled children
    if (cache.head !== undefined) profileOnce(trees.head, input, cache.head);
    const runs: { base: Repeat[]; head: Repeat[] } = { base: [], head: [] };
    for (let r = 0; r < repeats; r++) {
      const order = r % 2 === 0 ? (["base", "head"] as const) : (["head", "base"] as const);
      for (const side of order) runs[side].push(profileOnce(trees[side], input, cache[side]));
    }
    const base = summaryOf(runs.base);
    const head = summaryOf(runs.head);
    result[input] = { base, head, diff: diffOf(base, head) };
    console.log(`${input}: self time ${base.totalMs.toFixed(1)} ms to ${head.totalMs.toFixed(1)} ms`);
  }
  const record = {
    format: "setup-profile/2",
    node: process.version,
    base: { ref: line.value("base-ref") ?? trees.base },
    head: { ref: line.value("head-ref") ?? trees.head, ...(cache.head === undefined ? {} : { compileCache: "warm" }) },
    repeats,
    inputs: result,
  };
  writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`);
  writeFileSync(`${out.replace(/\.json$/, "")}.md`, markdownOf(record));
}
