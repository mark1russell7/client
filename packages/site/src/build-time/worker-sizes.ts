/**
 * The bytes of each module of a Web Worker of the site, after gzip, and the check of their growth.
 * `scripts/worker-sizes.ts` builds the workers and compares them with `worker-sizes.json`.
 *
 * A total alone does not tell what grew. The report here names the modules, so the author of a
 * change sees which import brought the bytes.
 */

import { SourceMap, type SourceMapPayload } from "node:module";
import { gzipSync } from "node:zlib";

/** A worker can grow or shrink by this part of its recorded size before the check fails. */
export const LIMIT = 0.01;

/** The bytes that belong to no module: the frame of gzip and the code that the bundler adds. */
export const NO_MODULE = "(bundler)";

/** The size of a worker: the script that it needs at its start. */
export interface WorkerSize {
  /** The bytes after gzip of the script. */
  readonly gzip: number;
  /** The bytes after gzip of the scripts that load later, at a first use. The check only reports them. */
  readonly later: number;
  /** The bytes of each module in the script. Their sum is `gzip`. */
  readonly modules: Readonly<Record<string, number>>;
}

/** The size of each worker, by its name. */
export type WorkerSizes = Readonly<Record<string, WorkerSize>>;

/** This function gives the size of a script after gzip. */
export const gzipSize = (code: string): number => gzipSync(code).length;

/**
 * The short name of a source: its path in its package or in the repository. It has no version, no hash of a build
 * and no path of a machine, so the name stays the same in the next release of a package.
 */
export function moduleName(source: string): string {
  const path = source.split("\\").join("/").split("?")[0]!.replace(/-[0-9a-f]{8}(?=\.m?js$)/, "");
  const installed = path.lastIndexOf("/node_modules/");
  if (installed >= 0) return path.slice(installed + "/node_modules/".length);
  return path.replace(/^.*\/packages\//, "").replace(/^(?:\.\.?\/)+/, "").replace(/^\0/, "");
}

/** A part of a script that comes from one module. It ends before the character `end`. */
interface Span {
  readonly name: string;
  end: number;
}

/** This function divides a minified script into the parts of its modules, with its source map. */
function spansOf(code: string, map: SourceMapPayload): Span[] {
  const source = new SourceMap(map);
  const spans: Span[] = [];
  let at = 0;
  code.split("\n").forEach((line, row) => {
    for (let column = 0; column < line.length; column++) {
      const entry = source.findEntry(row, column);
      const name = "originalSource" in entry && entry.originalSource ? moduleName(entry.originalSource) : NO_MODULE;
      const last = spans.at(-1);
      if (last?.name === name) last.end = at + column + 1;
      else spans.push({ name, end: at + column + 1 });
    }
    at += line.length + 1;
  });
  const last = spans.at(-1);
  if (last) last.end = code.length;
  return spans;
}

/**
 * This function gives the bytes of each module in the gzip of a script. The bytes of a part are the
 * growth of the gzip when the script gets that part. Thus the sum is the exact size of the script,
 * and a module whose text repeats an earlier module costs little.
 */
export function moduleBytes(code: string, map: SourceMapPayload): Record<string, number> {
  let before = gzipSize("");
  const bytes = new Map<string, number>([[NO_MODULE, before]]);
  for (const { name, end } of spansOf(code, map)) {
    const size = gzipSize(code.slice(0, end));
    bytes.set(name, (bytes.get(name) ?? 0) + size - before);
    before = size;
  }
  return Object.fromEntries([...bytes].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1)));
}

/** The change of one module between two sizes of a worker. */
export interface ModuleChange {
  readonly name: string;
  readonly before: number;
  readonly after: number;
}

/** This function gives the modules whose bytes changed, the largest growth first. */
export function moduleChanges(before: WorkerSize, after: WorkerSize): ModuleChange[] {
  const names = new Set([...Object.keys(before.modules), ...Object.keys(after.modules)]);
  return [...names]
    .map((name) => ({ name, before: before.modules[name] ?? 0, after: after.modules[name] ?? 0 }))
    .filter((change) => change.after !== change.before)
    .sort((a, b) => b.after - b.before - (a.after - a.before) || (a.name < b.name ? -1 : 1));
}

const signed = (value: number): string => (value > 0 ? `+${value}` : String(value));

/** One line for each of the first `count` changes. */
function changeLines(changes: readonly ModuleChange[], count: number): string[] {
  return changes.slice(0, count).map(({ name, before, after }) => `  ${signed(after - before)} bytes  ${name} (${before === 0 ? "new" : before} -> ${after})`);
}

/** The command that writes the record again. */
const WRITE = "node scripts/worker-sizes.ts --write";

/**
 * This function compares the workers with their record, and gives one problem for each worker that
 * is out of the limit. A worker that grew names the modules that grew. A worker that shrank by more
 * than the limit also fails: with its old record, a later growth of the same size stays hidden.
 */
export function sizeProblems(record: WorkerSizes, now: WorkerSizes): string[] {
  const problems: string[] = [];
  for (const [name, after] of Object.entries(now)) {
    const before = record[name];
    if (!before) {
      problems.push(`${name} has no record. Write it: ${WRITE}`);
      continue;
    }
    const change = after.gzip - before.gzip;
    if (Math.abs(change) <= before.gzip * LIMIT) continue;
    const percent = signed(Number(((change / before.gzip) * 100).toFixed(1)));
    const sizes = `${before.gzip} -> ${after.gzip} bytes after gzip, ${percent} percent, limit ${LIMIT * 100} percent`;
    const changes = moduleChanges(before, after);
    if (change > 0) {
      const grown = changes.filter((module) => module.after > module.before);
      problems.push([`${name} grew: ${sizes}. The modules that grew:`, ...changeLines(grown, 10), `Remove the bytes, or load the module at its first use. If the growth is correct, write the record: ${WRITE}`].join("\n"));
    } else {
      problems.push([`${name} shrank: ${sizes}. The modules that shrank:`, ...changeLines([...changes].reverse(), 5), `Write the record, so a later growth does not hide: ${WRITE}`].join("\n"));
    }
  }
  for (const name of Object.keys(record)) if (!(name in now)) problems.push(`The record has ${name}, and the site has no such worker. Write the record: ${WRITE}`);
  return problems;
}
