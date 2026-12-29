/**
 * The procedures of each package, without their schemas. `scripts/gen-data.ts` writes one module
 * for each package, and the counts of the procedures of each package and namespace.
 *
 * The page of the catalog shows the counts at once, and it loads the procedures of a package only
 * when it shows them. The page of a procedure loads only the packages of its namespace. Thus these
 * pages do not grow with each library that becomes procedures: they grow by one
 * count for each package.
 */

import countsJson from "./generated/catalog-counts.js";
import { namespaceOf, type CatalogCount } from "../lib/catalog";
import type { ProcedureSummary } from "./index";

/** The count of the procedures of each package and namespace, in the order of the package and the namespace. */
export const catalogCounts: CatalogCount[] = countsJson as unknown as CatalogCount[];

/** The folders of the packages that have procedures, in the order of the name. */
export const packageDirs: string[] = [...new Set(catalogCounts.map((count) => count.pkg))].sort((a, b) => a.localeCompare(b));

/** The module of each package, by its file: "./generated/summaries/client-git.js". */
// Stryker disable next-line StringLiteral: Vite reads the pattern as text when it builds, so a mutant of it cannot start
const modules = import.meta.glob<{ default: unknown }>("./generated/summaries/*.js");

/** The loads that started, by the folder of the package. */
const loads = new Map<string, Promise<ProcedureSummary[]>>();

/**
 * This function loads the procedures of one package, by the folder of the package. It loads each
 * module one time. It rejects when the site data has no module for the package, and a failed
 * load can start again.
 */
export function loadPackage(dir: string): Promise<ProcedureSummary[]> {
  const started = loads.get(dir);
  if (started) return started;
  const load = modules[`./generated/summaries/${dir}.js`];
  const promise = load
    ? load().then((module) => module.default as ProcedureSummary[])
    : Promise.reject(new Error(`The site data has no procedures for the package ${dir}.`));
  promise.catch(() => loads.delete(dir));
  loads.set(dir, promise);
  return promise;
}

/** This function loads the procedures of some packages, in the order of the key. */
export async function loadPackages(dirs: Iterable<string>): Promise<ProcedureSummary[]> {
  const lists = await Promise.all([...new Set(dirs)].map(loadPackage));
  return lists.flat().sort((a, b) => a.key.localeCompare(b.key));
}

/** This function gives the folders of the packages that have procedures in the namespace of a key. */
export function packagesOfKey(key: string): string[] {
  const namespace = namespaceOf(key);
  return [...new Set(catalogCounts.filter((count) => count.namespace === namespace).map((count) => count.pkg))];
}

/**
 * This function gives the procedure at a key ("client.add") without its schemas, or undefined
 * when no procedure has the key. It loads only the packages of the namespace of the key.
 */
export async function findProcedure(key: string): Promise<ProcedureSummary | undefined> {
  const list = await loadPackages(packagesOfKey(key));
  return list.find((procedure) => procedure.key === key);
}
