/**
 * The check of the start chunks of the site. Each page loads the entry chunk and each chunk that
 * the entry chunk imports statically. The catalog of the procedures and the list of the packages
 * grow with each library that becomes procedures. Thus they must not be in a
 * start chunk: only the pages that show procedures or packages load them.
 *
 * Before this check, the main bundle held the catalog: 585 procedures, and each wrap of a library
 * made each page larger (the geo wrap put the largest page 846 bytes over its budget).
 *
 * The check also reads the chunks of some pages that load with their own code. The Composer and the
 * architecture page need no whole catalog. Before this part of the check, the Composer loaded it, and
 * new procedures put its scripts 256 bytes over their budget.
 */

import type { Plugin } from "vite";

const CATALOG = /\/src\/data\/generated\/catalog(-texts)?\.js$/;
const PACKAGES = /\/src\/data\/generated\/packages\.js$/;

/** The generated modules that no start chunk can hold. */
export const LAZY_MODULES: readonly RegExp[] = [CATALOG, PACKAGES];

/** A page that loads with its own code, and the generated modules that it can load only on demand. */
export interface PageRule {
  /** The module of the page. */
  readonly page: RegExp;
  readonly lazy: readonly RegExp[];
}

/** The rules of the pages. The architecture page shows each package, so it can hold the list of the packages. */
export const PAGE_RULES: readonly PageRule[] = [
  { page: /\/src\/pages\/Composer\.tsx$/, lazy: [CATALOG, PACKAGES] },
  { page: /\/src\/pages\/Catalog\.tsx$/, lazy: [CATALOG] },
  { page: /\/src\/pages\/Architecture\.tsx$/, lazy: [CATALOG] },
];

/** One chunk of the bundle: its file, its entry flag, the chunks that it imports statically and its modules. */
export interface ChunkNode {
  readonly fileName: string;
  readonly isEntry: boolean;
  readonly imports: readonly string[];
  readonly modules: readonly string[];
}

/** One generated module in a chunk that cannot hold it. */
export interface EagerModule {
  readonly chunk: string;
  readonly module: string;
}

/** This function gives the start chunks: each entry chunk and each chunk that a start chunk imports statically. */
export function startChunks(chunks: readonly ChunkNode[]): string[] {
  return chunksFrom(chunks, (chunk) => chunk.isEntry);
}

/** This function gives the chunks that match, and each chunk that one of them imports statically, also through other chunks. */
function chunksFrom(chunks: readonly ChunkNode[], isRoot: (chunk: ChunkNode) => boolean): string[] {
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const start = new Set<string>();
  const queue = chunks.filter(isRoot).map((chunk) => chunk.fileName);
  while (queue.length > 0) {
    const name = queue.pop()!;
    if (start.has(name)) continue;
    start.add(name);
    queue.push(...(byName.get(name)?.imports ?? []));
  }
  return [...start].sort();
}

/** This function gives the path of a module id with no query and with forward slashes. A module id can have Windows separators. */
function modulePath(id: string): string {
  return id.split("?")[0]!.split("\\").join("/");
}

/** This function gives each module of a start chunk that matches a lazy pattern. */
export function eagerModules(chunks: readonly ChunkNode[], patterns: readonly RegExp[] = LAZY_MODULES): EagerModule[] {
  return modulesIn(chunks, startChunks(chunks), patterns);
}

/** This function gives each module that a page loads with its code against the rule of the page. */
export function eagerPageModules(chunks: readonly ChunkNode[], rules: readonly PageRule[] = PAGE_RULES): EagerModule[] {
  return rules.flatMap(({ page, lazy }) => modulesIn(chunks, chunksFrom(chunks, (chunk) => holdsModule(chunk, page)), lazy));
}

function holdsModule(chunk: ChunkNode, pattern: RegExp): boolean {
  return chunk.modules.some((id) => pattern.test(modulePath(id)));
}

/** This function gives each module of the named chunks that matches a pattern. */
function modulesIn(chunks: readonly ChunkNode[], names: readonly string[], patterns: readonly RegExp[]): EagerModule[] {
  const byName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const found: EagerModule[] = [];
  for (const name of names) {
    for (const id of byName.get(name)?.modules ?? []) {
      const module = modulePath(id);
      if (patterns.some((pattern) => pattern.test(module))) found.push({ chunk: name, module });
    }
  }
  return found;
}

/**
 * This function gives each lazy pattern that matches no module of any chunk. The check cannot read
 * such a pattern: a renamed or moved module then goes into a start chunk, and the check finds nothing.
 */
export function unmatchedPatterns(chunks: readonly ChunkNode[], patterns: readonly RegExp[] = LAZY_MODULES): RegExp[] {
  return patterns.filter((pattern) => !chunks.some((chunk) => holdsModule(chunk, pattern)));
}

/**
 * This function gives the Vite plugin that stops the build when a start chunk or the code of a page holds a lazy module.
 * The plugin also stops the build when a lazy pattern matches no module, because the check then reads nothing.
 */
export function startChunksPlugin(): Plugin {
  return {
    name: "site:start-chunks",
    apply: "build",
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).flatMap((chunk) =>
        chunk.type === "chunk" ? [{ fileName: chunk.fileName, isEntry: chunk.isEntry, imports: chunk.imports, modules: Object.keys(chunk.modules) }] : [],
      );
      const unmatched = unmatchedPatterns(chunks, [...LAZY_MODULES, ...PAGE_RULES.map((rule) => rule.page)]);
      if (unmatched.length > 0) {
        this.error(
          [
            "The check of the start chunks found no module for these patterns of LAZY_MODULES or PAGE_RULES:",
            ...unmatched.map((pattern) => `  ${pattern.source}`),
            "Update the patterns in src/build-time/start-chunks-plugin.ts to the new path of each module.",
          ].join("\n"),
        );
      }
      const inPages = eagerPageModules(chunks);
      if (inPages.length > 0) {
        this.error(
          [
            "The code of a page loads these modules at the start, but the page can load them only on demand:",
            ...inPages.map((entry) => `  ${entry.module} in the chunk ${entry.chunk}`),
            "In the Composer, import src/data/composer.ts. In another page, import src/data/packages.ts or src/data/summaries.ts, not src/data/index.ts.",
          ].join("\n"),
        );
      }
      const found = eagerModules(chunks);
      if (found.length === 0) return;
      this.error(
        [
          "Each page loads these modules, but only the pages that show procedures or packages can load them:",
          ...found.map((entry) => `  ${entry.module} in the start chunk ${entry.chunk}`),
          "Import the facts of each page from src/data/site.ts. Import src/data/index.ts only in a page that loads with its own code.",
        ].join("\n"),
      );
    },
  };
}
