/**
 * The filters of the catalog and the data of its chart of packages.
 */

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  countBars,
  countCatalog,
  matchesExceptPackage,
  matchesFilters,
  namespaceCounts,
  namespaceOf,
  narrows,
  needsProcedures,
  packageBars,
  visibleBars,
  type CatalogEntry,
  type CatalogFilters,
} from "./catalog";

const ALL: CatalogFilters = { query: "", pkg: "", onlyMcp: false, onlyCli: false, onlyBrowser: false, showUnregistered: true };

function entry(key: string, pkg: string, flags: Partial<CatalogEntry> = {}): CatalogEntry {
  return { key, package: pkg, description: "", registered: true, cli: false, browser: false, mcp: false, ...flags };
}

const ENTRIES: CatalogEntry[] = [
  entry("git.status", "client-git", { cli: true, mcp: true, description: "The status of the work tree" }),
  entry("git.log", "client-git", { cli: true }),
  entry("git.commit", "client-git", { cli: true }),
  entry("docker.ps", "client-docker", { cli: true, mcp: true }),
  entry("docker.run", "client-docker", { registered: false }),
  entry("math.add", "client", { browser: true }),
  entry("json.parse", "client-json", { browser: true, cli: true }),
];

describe("the filters", () => {
  it("matches each procedure without a filter", () => {
    expect(ENTRIES.every((candidate) => matchesFilters(candidate, ALL))).toBe(true);
    expect(narrows(ALL)).toBe(false);
  });

  it("applies each flag, the search and the package", () => {
    const keys = (filters: CatalogFilters): string[] => ENTRIES.filter((candidate) => matchesFilters(candidate, filters)).map((candidate) => candidate.key);
    expect(keys({ ...ALL, onlyMcp: true })).toEqual(["git.status", "docker.ps"]);
    expect(keys({ ...ALL, onlyBrowser: true, onlyCli: true })).toEqual(["json.parse"]);
    expect(keys({ ...ALL, showUnregistered: false })).not.toContain("docker.run");
    expect(keys({ ...ALL, query: "  WORK tree " })).toEqual(["git.status"]);
    expect(keys({ ...ALL, pkg: "client-docker" })).toEqual(["docker.ps", "docker.run"]);
  });

  it("ignores the package filter in matchesExceptPackage", () => {
    const filters = { ...ALL, pkg: "client-docker" };
    expect(matchesFilters(ENTRIES[0]!, filters)).toBe(false);
    expect(matchesExceptPackage(ENTRIES[0]!, filters)).toBe(true);
    expect(narrows(filters)).toBe(false);
    expect(narrows({ ...ALL, query: "git" })).toBe(true);
    expect(narrows({ ...ALL, showUnregistered: false })).toBe(true);
  });
});

describe("packageBars", () => {
  it("gives one bar for each package, the largest first, then by name", () => {
    const bars = packageBars(ENTRIES, ALL);
    expect(bars.map((bar) => bar.pkg)).toEqual(["client-git", "client-docker", "client", "client-json"]);
    expect(bars[0]).toEqual({ pkg: "client-git", total: 3, matching: 3, mcp: 1, cli: 3, browser: 0 });
  });

  it("counts the matches without the package filter, and keeps the order", () => {
    const all = packageBars(ENTRIES, ALL).map((bar) => bar.pkg);
    const bars = packageBars(ENTRIES, { ...ALL, onlyMcp: true, pkg: "client-git" });
    expect(bars.map((bar) => bar.pkg)).toEqual(all);
    expect(bars.map((bar) => bar.matching)).toEqual([1, 1, 0, 0]);
    expect(bars.map((bar) => bar.total)).toEqual([3, 2, 1, 1]);
  });

  it("never counts more matches than procedures", () => {
    for (const filters of [ALL, { ...ALL, onlyCli: true }, { ...ALL, query: "zzz" }]) {
      for (const bar of packageBars(ENTRIES, filters)) expect(bar.matching).toBeLessThanOrEqual(bar.total);
    }
  });

  it("gives no bar without procedures", () => {
    expect(packageBars([], ALL)).toEqual([]);
  });
});

describe("visibleBars", () => {
  const bars = packageBars(ENTRIES, ALL);

  it("gives the first bars", () => {
    expect(visibleBars(bars, 2, "").map((bar) => bar.pkg)).toEqual(["client-git", "client-docker"]);
    expect(visibleBars(bars, 2, "client-git").map((bar) => bar.pkg)).toEqual(["client-git", "client-docker"]);
  });

  it("adds the selected package when it is not one of the first bars", () => {
    expect(visibleBars(bars, 2, "client-json").map((bar) => bar.pkg)).toEqual(["client-git", "client-docker", "client-json"]);
    expect(visibleBars(bars, 2, "no-such-package")).toHaveLength(2);
  });
});

describe("namespaceOf", () => {
  it("gives the first segment of the path of a key, also a segment with a dot", () => {
    expect(namespaceOf("git.status")).toBe("git");
    expect(namespaceOf("collections.graph.shortestPath")).toBe("collections");
    // The codec of @procedures/client encodes a dot in a segment as %2E
    expect(namespaceOf("v1%2E2.read")).toBe("v1.2");
    expect(namespaceOf("")).toBe("");
  });
});

describe("the counts of the catalog", () => {
  /** A fixed seed, so each run checks the same cases. */
  const SEED = 40_12_12;
  const entries = fc.array(
    fc.record({
      key: fc.tuple(fc.constantFrom("git", "docker", "math", "json"), fc.constantFrom("a", "b", "c", "d", "e")).map(([namespace, name]) => `${namespace}.${name}`),
      package: fc.constantFrom("client-git", "client-docker", "client", "client-json"),
      description: fc.constant(""),
      registered: fc.boolean(),
      cli: fc.boolean(),
      browser: fc.boolean(),
      mcp: fc.boolean(),
    }),
    { maxLength: 30 },
  );
  /** The filters that the counts answer: a package and the filter of the registry. */
  const countFilters = fc.record({ pkg: fc.constantFrom("", "client-git", "client", "no-such-package"), showUnregistered: fc.boolean() }).map((change) => ({ ...ALL, ...change }));

  it("give one count for each package and namespace", () => {
    expect(countCatalog(ENTRIES)).toEqual([
      { pkg: "client", namespace: "math", total: 1, registered: 1, mcp: 0, cli: 0, browser: 1 },
      { pkg: "client-docker", namespace: "docker", total: 2, registered: 1, mcp: 1, cli: 1, browser: 0 },
      { pkg: "client-git", namespace: "git", total: 3, registered: 3, mcp: 1, cli: 3, browser: 0 },
      { pkg: "client-json", namespace: "json", total: 1, registered: 1, mcp: 0, cli: 1, browser: 1 },
    ]);
  });

  it("need the procedures only for a search text and the filters of the MCP tools, the CLI and the browser", () => {
    expect(needsProcedures(ALL)).toBe(false);
    expect(needsProcedures({ ...ALL, pkg: "client-git", showUnregistered: false })).toBe(false);
    expect(needsProcedures({ ...ALL, query: " " })).toBe(false);
    for (const change of [{ query: "git" }, { onlyMcp: true }, { onlyCli: true }, { onlyBrowser: true }]) expect(needsProcedures({ ...ALL, ...change })).toBe(true);
  });

  it("give the same bars as the procedures for each filter that the counts answer", () => {
    fc.assert(
      fc.property(entries, countFilters, (list, filters) => {
        expect(countBars(countCatalog(list), filters)).toEqual(packageBars(list, filters));
      }),
      { seed: SEED, numRuns: 200 },
    );
  });

  it("give the same namespaces and counts as the procedures for each filter that the counts answer", () => {
    fc.assert(
      fc.property(entries, countFilters, (list, filters) => {
        const kept = list.filter((item) => matchesFilters(item, filters));
        const namespaces = namespaceCounts(countCatalog(list), filters);
        expect(namespaces.map((namespace) => namespace.namespace)).toEqual([...new Set(kept.map((item) => item.key.split(".")[0]))].sort((a, b) => (a ?? "").localeCompare(b ?? "")));
        for (const namespace of namespaces) {
          const own = kept.filter((item) => item.key.startsWith(`${namespace.namespace}.`));
          expect(namespace.count).toBe(own.length);
          expect([...namespace.packages].sort()).toEqual([...new Set(own.map((item) => item.package))].sort());
        }
      }),
      { seed: SEED, numRuns: 200 },
    );
  });
});
