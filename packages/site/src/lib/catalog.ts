/**
 * The filters of the catalog and the data of its chart. The chart has one bar for each package.
 * The length of a bar is the count of its procedures. Its fill is the count that matches the filters.
 */

import { keyToPath } from "@procedures/client/browser";

/** What the filters and the chart need of a procedure. */
export interface CatalogEntry {
  key: string;
  package: string;
  description: string;
  registered: boolean;
  cli: boolean;
  browser: boolean;
  mcp: boolean;
}

/** The filters of the catalog. The page keeps them in the query of the URL. */
export interface CatalogFilters {
  query: string;
  /** The folder of the selected package, or "" for all packages. */
  pkg: string;
  onlyMcp: boolean;
  onlyCli: boolean;
  onlyBrowser: boolean;
  showUnregistered: boolean;
}

/** This function tells if a procedure matches all the filters except the package filter. */
export function matchesExceptPackage(entry: CatalogEntry, filters: CatalogFilters): boolean {
  if (filters.onlyMcp && !entry.mcp) return false;
  if (filters.onlyCli && !entry.cli) return false;
  if (filters.onlyBrowser && !entry.browser) return false;
  if (!filters.showUnregistered && !entry.registered) return false;
  const text = filters.query.trim().toLowerCase();
  if (text && !entry.key.toLowerCase().includes(text) && !entry.description.toLowerCase().includes(text)) return false;
  return true;
}

/** This function tells if a procedure matches all the filters. */
export function matchesFilters(entry: CatalogEntry, filters: CatalogFilters): boolean {
  if (filters.pkg && entry.package !== filters.pkg) return false;
  return matchesExceptPackage(entry, filters);
}

/** This function tells if a filter other than the package filter removes procedures. */
export function narrows(filters: CatalogFilters): boolean {
  return filters.query.trim() !== "" || filters.onlyMcp || filters.onlyCli || filters.onlyBrowser || !filters.showUnregistered;
}

/** One bar of the chart. */
export interface PackageBar {
  /** The folder of the package. */
  pkg: string;
  /** All the procedures of the package. */
  total: number;
  /** The procedures that match the filters, without the package filter. */
  matching: number;
  /** The procedures that Claude gets as MCP tools, that the CLI has as commands, and that run in the browser. */
  mcp: number;
  cli: number;
  browser: number;
}

/**
 * This function gives one bar for each package that has procedures. The order is the total, from
 * the largest to the smallest, then the name. The filters do not change the order, so a bar stays
 * at its position when the filters change.
 */
export function packageBars(entries: readonly CatalogEntry[], filters: CatalogFilters): PackageBar[] {
  const bars = new Map<string, PackageBar>();
  for (const entry of entries) {
    let bar = bars.get(entry.package);
    if (!bar) {
      bar = { pkg: entry.package, total: 0, matching: 0, mcp: 0, cli: 0, browser: 0 };
      bars.set(entry.package, bar);
    }
    bar.total += 1;
    if (entry.mcp) bar.mcp += 1;
    if (entry.cli) bar.cli += 1;
    if (entry.browser) bar.browser += 1;
    if (matchesExceptPackage(entry, filters)) bar.matching += 1;
  }
  return [...bars.values()].sort((a, b) => b.total - a.total || a.pkg.localeCompare(b.pkg));
}

/**
 * This function gives the bars that show when the chart is collapsed. They are the first `count`
 * bars, and the bar of the selected package when it is not one of them.
 */
export function visibleBars(bars: readonly PackageBar[], count: number, selected: string): PackageBar[] {
  const first = bars.slice(0, count);
  if (!selected || first.some((bar) => bar.pkg === selected)) return first;
  const extra = bars.find((bar) => bar.pkg === selected);
  return extra ? [...first, extra] : first;
}

/**
 * The count of the procedures of one package in one namespace. The page of the catalog has these
 * counts at once, and it loads the procedures of a package only when it shows them. Thus the page
 * does not grow with each package of procedures (`scripts/gen-data.ts` writes the counts).
 */
export interface CatalogCount {
  /** The folder of the package. */
  pkg: string;
  /** The first part of the path of each procedure. */
  namespace: string;
  total: number;
  /** The procedures in the registry by default. */
  registered: number;
  mcp: number;
  cli: number;
  browser: number;
}

/**
 * This function gives the namespace of a procedure: the first segment of the path of its key. The
 * codec of `@procedures/client` decodes the key, so a segment with a dot stays one segment.
 */
export function namespaceOf(key: string): string {
  return keyToPath(key)[0] ?? "";
}

/** This function gives the counts of the procedures, one for each package and namespace, in the order of the package and the namespace. */
export function countCatalog(entries: readonly CatalogEntry[]): CatalogCount[] {
  const counts = new Map<string, CatalogCount>();
  for (const entry of entries) {
    const namespace = namespaceOf(entry.key);
    const id = `${entry.package} ${namespace}`;
    let count = counts.get(id);
    if (!count) {
      count = { pkg: entry.package, namespace, total: 0, registered: 0, mcp: 0, cli: 0, browser: 0 };
      counts.set(id, count);
    }
    count.total += 1;
    if (entry.registered) count.registered += 1;
    if (entry.mcp) count.mcp += 1;
    if (entry.cli) count.cli += 1;
    if (entry.browser) count.browser += 1;
  }
  return [...counts.values()].sort((a, b) => a.pkg.localeCompare(b.pkg) || a.namespace.localeCompare(b.namespace));
}

/**
 * This function tells if the filters need the procedures themselves. A search text needs them, and
 * so does a filter of the MCP tools, the CLI commands or the browser procedures. The counts answer
 * the other filters.
 */
export function needsProcedures(filters: CatalogFilters): boolean {
  return filters.query.trim() !== "" || filters.onlyMcp || filters.onlyCli || filters.onlyBrowser;
}

/** The count of the procedures of a namespace that the filters keep, and the packages that have them. */
export interface NamespaceCount {
  namespace: string;
  count: number;
  packages: string[];
}

/** The count of a package and namespace that the package filter and the filter of the registry keep. */
function kept(count: CatalogCount, filters: CatalogFilters): number {
  if (filters.pkg && count.pkg !== filters.pkg) return 0;
  return filters.showUnregistered ? count.total : count.registered;
}

/**
 * This function gives the namespaces that the filters keep, from the counts, in the order of the
 * name. It is right for each filter that `needsProcedures` does not need.
 */
export function namespaceCounts(counts: readonly CatalogCount[], filters: CatalogFilters): NamespaceCount[] {
  const namespaces = new Map<string, NamespaceCount>();
  for (const count of counts) {
    const number = kept(count, filters);
    if (number === 0) continue;
    const entry = namespaces.get(count.namespace) ?? { namespace: count.namespace, count: 0, packages: [] };
    entry.count += number;
    if (!entry.packages.includes(count.pkg)) entry.packages.push(count.pkg);
    namespaces.set(count.namespace, entry);
  }
  return [...namespaces.values()].sort((a, b) => a.namespace.localeCompare(b.namespace));
}

/** This function gives the bars of the chart from the counts. It is right for each filter that `needsProcedures` does not need. */
export function countBars(counts: readonly CatalogCount[], filters: CatalogFilters): PackageBar[] {
  const bars = new Map<string, PackageBar>();
  for (const count of counts) {
    let bar = bars.get(count.pkg);
    if (!bar) {
      bar = { pkg: count.pkg, total: 0, matching: 0, mcp: 0, cli: 0, browser: 0 };
      bars.set(count.pkg, bar);
    }
    bar.total += count.total;
    bar.mcp += count.mcp;
    bar.cli += count.cli;
    bar.browser += count.browser;
    bar.matching += filters.showUnregistered ? count.total : count.registered;
  }
  return [...bars.values()].sort((a, b) => b.total - a.total || a.pkg.localeCompare(b.pkg));
}
