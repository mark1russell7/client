// This script examines the bytes of the Web Workers of the site after gzip, module by module. It builds each worker with
// the options of `vite.config.ts` and compares it with `worker-sizes.json`. It fails when a worker grew by more than
// 1 percent, and it names the modules that grew. The browser test (`e2e/seo.spec.ts`) keeps the budget of the total.
//
//   node scripts/worker-sizes.ts           examine the workers (part of `pnpm build`)
//   node scripts/worker-sizes.ts --write   write the record again
//   node scripts/worker-sizes.ts --table   print the bytes of each module

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createPrinter } from "@mark1russell7/text/print";
import { build, type Rollup } from "vite";
import { SCRIPT_ESBUILD, WORKER_FORMAT, WORKER_ROLLUP } from "../src/build-time/worker-build.ts";
import { LIMIT, gzipSize, moduleBytes, sizeProblems, type WorkerSize, type WorkerSizes } from "../src/build-time/worker-sizes.ts";

// An unknown flag is an error, before the build
const { values: flags } = parseArgs({ options: { write: { type: "boolean" }, table: { type: "boolean" } } });

const SITE = fileURLToPath(new URL("..", import.meta.url));
const RECORD = join(SITE, "worker-sizes.json");
const ASSETS = join(SITE, "dist", "assets");
/** The workers of the site: each file `src/lib/<name>-worker.ts`. */
const WORKERS = readdirSync(join(SITE, "src", "lib")).filter((file) => file.endsWith("-worker.ts")).map((file) => file.slice(0, -".ts".length));

/** A page that starts one worker. It is in no file. Vite builds the worker of the page as it does for the site. */
const PAGE = join(SITE, "src", "lib", "size-page.js");

/** This function builds one worker in memory. It measures the script of its start and the scripts that load later. */
async function sizeOf(name: string): Promise<WorkerSize> {
  const result = await build({
    configFile: false,
    root: SITE,
    base: "/client/",
    logLevel: "error",
    esbuild: SCRIPT_ESBUILD,
    worker: { format: WORKER_FORMAT, rollupOptions: WORKER_ROLLUP },
    plugins: [
      {
        name: "size-page",
        resolveId: (id) => (id === PAGE ? id : null),
        load: (id) => (id === PAGE ? `new Worker(new URL("./${name}.ts", import.meta.url), { type: "module" });` : null),
      },
    ],
    build: { write: false, sourcemap: "hidden", rollupOptions: { input: PAGE } },
  });
  const { output } = (Array.isArray(result) ? result[0] : result) as Rollup.RollupOutput;
  const text = new Map(output.map((file) => [file.fileName, file.type === "chunk" ? file.code : String(file.source)]));
  const scripts = [...text.keys()].filter((file) => file.endsWith(".js") && !file.includes("size-page"));
  const [start, ...others] = scripts.filter((file) => file.startsWith(`assets/${name}-`));
  if (start === undefined || others.length > 0) throw new Error(`The build gave ${others.length + (start ? 1 : 0)} scripts for the worker ${name}, and not one`);
  const code = text.get(start)!;
  // A script that the start imports also loads at the start, so its bytes must not stay out of the size
  if (/^\s*import\s*["'{*\w$]/.test(code)) throw new Error(`The worker ${name} imports another script at its start. The size does not have those bytes`);
  examineShipped(name, gzipSize(code));
  const later = scripts.filter((file) => file !== start).reduce((sum, file) => sum + gzipSize(text.get(file)!), 0);
  return { gzip: gzipSize(code), later, modules: moduleBytes(code, JSON.parse(text.get(`${start}.map`)!)) };
}

/** After `vite build`, the script in `dist` has the measured size. With another size, the options of the two builds are not the same. */
function examineShipped(name: string, measured: number): void {
  if (!existsSync(ASSETS)) return;
  for (const file of readdirSync(ASSETS).filter((entry) => entry.startsWith(`${name}-`) && entry.endsWith(".js"))) {
    const size = gzipSize(readFileSync(join(ASSETS, file), "utf8"));
    if (Math.abs(size - measured) > size * LIMIT) throw new Error(`dist/assets/${file} has ${size} bytes after gzip, and this script measured ${measured}. The options of the two builds are not the same`);
  }
}

const print = createPrinter({ out: process.stdout, err: process.stderr });
const sizes: WorkerSizes = Object.fromEntries(await Promise.all(WORKERS.map(async (name) => [name, await sizeOf(name)] as const)));
if (flags.write) writeFileSync(RECORD, `${JSON.stringify(sizes, null, 2)}\n`);
const record: WorkerSizes = existsSync(RECORD) ? (JSON.parse(readFileSync(RECORD, "utf8")) as WorkerSizes) : {};
for (const [name, { gzip, later, modules }] of Object.entries(sizes)) {
  print.line(`${name}: ${gzip} bytes after gzip (the record has ${record[name]?.gzip ?? "none"}), and ${later} bytes in scripts that load later`);
  if (flags.table) print.table(Object.entries(modules).map(([module, bytes]) => [bytes, module]), { align: ["end", "start"] });
}
const problems = sizeProblems(record, sizes);
for (const problem of problems) print.status("fail", problem);
if (problems.length > 0) process.exitCode = 1;
