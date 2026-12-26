import { describe, expect, it } from "vitest";
import { AUTOMERGE_KINDS, depLags, gapCounts, importersText, lagDays, lagSummary, lockDeps, packageLags, plainVersion, repoLag, STALE_DAYS, updateKind, versionGap } from "./lag.js";
import type { NpmFacts, OpenUpdate } from "./lag.js";

describe("the kind of an update pull request", () => {
  it("reads the group names of the shared preset", () => {
    const kinds = {
      "chore(deps): release train update of 4 packages": "train",
      "Configure Renovate": "onboarding",
      "chore(deps): update npm patch updates": "npm-patch",
      "chore(deps): update npm dev dependencies (minor)": "npm-dev-minor",
      "fix(deps): update npm dependencies (minor)": "npm-minor",
      "chore(deps): update npm 0.x minor updates (can break)": "npm-zero-minor",
      "chore(deps): update template workflows and actions": "template-pins",
      "chore(deps): update pnpm to v12.18.0": "package-manager",
      "chore(deps): update dependency pnpm to v13": "package-manager",
      "chore(deps): update github actions": "actions",
      "chore(deps): update github actions (major)": "major",
    };
    expect(Object.fromEntries(Object.keys(kinds).map((title) => [title, updateKind(title)]))).toEqual(kinds);
  });

  it("is major for a bare major version, and single for one package to a full version or a title with no version", () => {
    expect(updateKind("chore(deps): update dependency typescript to v7")).toBe("major");
    expect(updateKind("chore(deps): update vitest monorepo to v15")).toBe("major");
    expect(updateKind("chore(deps): update dependency vitest to v5.1.0")).toBe("single");
    expect(updateKind("chore(deps): update node.js to v24.22")).toBe("single");
    expect(updateKind("chore(deps): update node.js to v24.22.2")).toBe("single");
    expect(updateKind("chore(deps): lock file maintenance")).toBe("single");
  });

  it("is the kind of a summary, and two kinds merge with no person", () => {
    const update: OpenUpdate = { repo: "a", full: "o/a", url: "", title: "chore(deps): update npm patch updates", createdAt: "2026-01-01T00:00:00Z", checks: null, mergeable: "" };
    expect(lagSummary([], [update], Date.parse("2026-01-02T00:00:00Z"), { kindOf: updateKind }).byKind).toEqual({ "npm-patch": 1 });
    expect(AUTOMERGE_KINDS).toEqual(["npm-patch", "npm-dev-minor"]);
  });
});

describe("the dependencies of a lockfile", () => {
  it("gives each direct dependency of each importer with its plain version, and skips links and workspace packages", () => {
    const lock = {
      lockfileVersion: "9.0",
      importers: {
        ".": {
          dependencies: { zod: { specifier: "^4.1.0", version: "4.1.2" } },
          devDependencies: { vitest: { specifier: "^5.0.0", version: "5.0.1(@types/node@26.0.0)" }, local: { specifier: "workspace:*", version: "link:packages/local" } },
        },
        "packages/a": { optionalDependencies: { fsevents: { specifier: "2.3.3", version: "2.3.3" } } },
        bad: "text",
      },
    };
    expect(lockDeps(lock)).toEqual([
      { importer: ".", name: "zod", type: "dependencies", specifier: "^4.1.0", version: "4.1.2" },
      { importer: ".", name: "vitest", type: "devDependencies", specifier: "^5.0.0", version: "5.0.1" },
      { importer: "packages/a", name: "fsevents", type: "optionalDependencies", specifier: "2.3.3", version: "2.3.3" },
    ]);
    // Version 5 of the lockfile writes the version as a text.
    expect(lockDeps({ importers: { ".": { dependencies: { zod: "3.0.0", local: "link:../x" } } } })).toEqual([{ importer: ".", name: "zod", type: "dependencies", specifier: "", version: "3.0.0" }]);
    expect(lockDeps({ importers: { ".": { dependencies: { zod: { specifier: "^4.1.0" }, vite: { version: 8 } } } } })).toEqual([]);
    expect(lockDeps(null)).toEqual([]);
    expect(lockDeps({ lockfileVersion: "9.0" })).toEqual([]);
  });

  it("cuts the importers part out of the lockfile text, up to the next key at the top", () => {
    const text = "lockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies:\n      zod:\n        specifier: ^4.1.0\n        version: 4.1.2\n\npackages:\n\n  zod@4.1.2:\n    resolution: {}\n";
    expect(importersText(text)).toBe("importers:\n\n  .:\n    dependencies:\n      zod:\n        specifier: ^4.1.0\n        version: 4.1.2\n\n");
    expect(importersText("importers:\n  .: {}\n")).toBe("importers:\n  .: {}\n");
    expect(importersText("lockfileVersion: '9.0'\npackages: {}\n")).toBeNull();
    // A text that stops at the key has no dependency.
    expect(importersText("importers:")).toBe("importers:");
  });

  it("reads the last document of a lockfile with a pinned package manager", () => {
    const pinned = "---\nlockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    configDependencies: {}\n\npackages:\n\n  x: {}\n\n---\nlockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies: {}\n\npackages:\n";
    expect(importersText(pinned)).toBe("importers:\n\n  .:\n    dependencies: {}\n\n");
    expect(importersText("---\nimporters:\n\n  .: {}\n")).toBe("importers:\n\n  .: {}\n");
  });

  it("reads the project document of a pnpm 12 lockfile, after the document of the package manager", () => {
    const manager = "---\nlockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    packageManagerDependencies:\n      pnpm:\n        specifier: 12.29.0\n        version: 12.29.0\n\npackages: {}\n\n";
    const project = "---\nlockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies:\n      zod:\n        specifier: ^4.1.0\n        version: 4.1.2\n\npackages: {}\n";
    expect(importersText(manager + project)).toBe("importers:\n\n  .:\n    dependencies:\n      zod:\n        specifier: ^4.1.0\n        version: 4.1.2\n\n");
    // A lockfile with CRLF line ends gives the same document.
    expect(importersText((manager + project).replaceAll("\n", "\r\n"))).toContain("zod:");
    // The document of the package manager alone names no dependency of the project. That is no read, not a count of 0.
    expect(importersText(manager)).toBeNull();
  });

  it("keeps a prerelease version, and gives null for a link, a file or a tarball", () => {
    expect(plainVersion("1.2.0-rc.1")).toBe("1.2.0-rc.1");
    expect(plainVersion("5.1.0(a@1.0.0(b@2.0.0))(c@3.0.0)")).toBe("5.1.0");
    // The time grows with the length of the text only: a long text of parentheses is no long wait.
    const start = performance.now();
    expect(plainVersion(`${"(".repeat(200_000)}\n`)).toBeNull();
    expect(performance.now() - start).toBeLessThan(1000);
    expect(plainVersion("link:../x")).toBeNull();
    expect(plainVersion("file:../x.tgz")).toBeNull();
    expect(plainVersion("https://x/y.tgz")).toBeNull();
  });
});

describe("the gap of a version", () => {
  it("gives the first part that differs, and counts a minor step before 1.0.0 as major", () => {
    expect(versionGap("1.2.3", "1.2.3")).toBe("current");
    expect(versionGap("1.2.3", "1.2.4")).toBe("patch");
    expect(versionGap("1.2.3", "1.3.0")).toBe("minor");
    expect(versionGap("1.2.3", "2.0.0")).toBe("major");
    expect(versionGap("0.4.1", "0.6.1")).toBe("major");
    expect(versionGap("0.4.1", "0.4.2")).toBe("patch");
    expect(versionGap("0.0.3", "0.0.4")).toBe("major");
    expect(versionGap("2.0.0", "1.9.9")).toBe("ahead");
    expect(versionGap("x", "1.0.0")).toBe("unknown");
  });

  it("gives the days between the two releases, and null with no date", () => {
    const times = { "1.0.0": "2026-01-01T00:00:00Z", "1.1.0": "2026-01-11T12:00:00Z" };
    expect(lagDays(times, "1.0.0", "1.1.0")).toBe(10.5);
    expect(lagDays(times, "1.1.0", "1.0.0")).toBe(0);
    expect(lagDays(times, "0.9.0", "1.1.0")).toBeNull();
    expect(lagDays({ ...times, "1.0.0": "not a date" }, "1.0.0", "1.1.0")).toBeNull();
  });
});

describe("the counts of a repository and the KPI", () => {
  const facts = (name: string) =>
    ({
      a: { latest: "1.1.0", times: { "1.0.0": "2026-01-01T00:00:00Z", "1.1.0": "2026-01-21T00:00:00Z" } },
      b: { latest: "2.0.0", times: { "2.0.0": "2026-01-01T00:00:00Z" } },
    })[name];

  it("counts each name and version once over the importers, and lists the late ones by days", () => {
    const lags = depLags(
      [
        { importer: ".", name: "a", type: "dependencies", specifier: "^1.0.0", version: "1.0.0" },
        { importer: "packages/x", name: "a", type: "dependencies", specifier: "^1.0.0", version: "1.0.0" },
        { importer: ".", name: "b", type: "devDependencies", specifier: "^2.0.0", version: "2.0.0" },
        { importer: ".", name: "gone", type: "devDependencies", specifier: "^1.0.0", version: "1.0.0" },
      ],
      facts,
    );
    const row = repoLag("r", lags);
    expect(row).toMatchObject({ repo: "r", deps: 3, current: 1, minor: 1, major: 0, unknown: 1, lagDaysSum: 20 });
    expect(row.behind.map((l) => l.name)).toEqual(["a"]);
  });

  it("gives the share at the latest version, the median age and the late updates", () => {
    const now = Date.parse("2026-11-13T00:00:00Z");
    const day = 86_400_000;
    const updates: OpenUpdate[] = [
      { repo: "r", full: "o/r", url: "u1", title: "chore(deps): update npm patch updates", createdAt: new Date(now - 2 * day).toISOString(), checks: "SUCCESS", mergeable: "MERGEABLE" },
      { repo: "r", full: "o/r", url: "u2", title: "chore(deps): update pnpm to v12.18.0", createdAt: new Date(now - (STALE_DAYS + 1) * day).toISOString(), checks: "FAILURE", mergeable: "MERGEABLE" },
      { repo: "s", full: "o/s", url: "u3", title: "Configure Renovate", createdAt: new Date(now - 20 * day).toISOString(), checks: null, mergeable: "MERGEABLE" },
    ];
    const rows = [repoLag("r", depLags([{ importer: ".", name: "a", type: "dependencies", specifier: "", version: "1.0.0" }, { importer: ".", name: "b", type: "dependencies", specifier: "", version: "2.0.0" }], facts))];
    const kindOf = (title: string) => (title.startsWith("Configure") ? "onboarding" : title.includes("pnpm") ? "manager" : "patch");
    const s = lagSummary(rows, updates, now, { kindOf });
    expect(s).toMatchObject({ repos: 1, deps: 2, currentShare: 0.5, minor: 1, openUpdates: 3, openMedianDays: 8, openStale: 2 });
    expect(s.byKind).toEqual({ patch: 1, manager: 1, onboarding: 1 });
    expect(s.byChecks).toEqual({ SUCCESS: 1, FAILURE: 1, NONE: 1 });
    // With no function for the kinds there is one kind, and the caller can give its own limit for a late update.
    expect(lagSummary(rows, updates, now, { staleDays: 1 })).toMatchObject({ byKind: { update: 3 }, openStale: 3 });
    expect(lagSummary([], [], now)).toMatchObject({ currentShare: 1, openMedianDays: null, openStale: 0 });
  });
});

describe("the lag by package", () => {
  const lib: Record<string, NpmFacts> = {
    "@own/lib": { latest: "2.0.0", times: { "1.0.0": "2026-01-01T00:00:00Z", "1.9.0": "2026-02-01T00:00:00Z", "2.0.0": "2026-03-01T00:00:00Z" } },
    zod: { latest: "4.1.0", times: { "4.0.0": "2026-01-01T00:00:00Z", "4.1.0": "2026-01-11T00:00:00Z" } },
    nodate: { latest: "1.0.1", times: {} },
    fresh: { latest: "1.0.0", times: {} },
  };
  const row = (repo: string, ...deps: [string, string][]) =>
    repoLag(repo, depLags(deps.map(([name, version]) => ({ importer: ".", name, type: "dependencies", specifier: "", version })), (n) => lib[n]));
  const isOwn = (name: string) => name.startsWith("@own/");

  it("joins the repositories of one package, the worst gap and the most days first, and splits our own packages", () => {
    const got = packageLags([row("b", ["@own/lib", "1.9.0"], ["zod", "4.0.0"], ["nodate", "1.0.0"]), row("a", ["@own/lib", "1.0.0"], ["fresh", "1.0.0"], ["private", "1.0.0"])], isOwn);
    expect(got.own).toEqual([
      { name: "@own/lib", latest: "2.0.0", gap: "major", days: 59, uses: [{ repo: "a", version: "1.0.0", gap: "major", days: 59 }, { repo: "b", version: "1.9.0", gap: "major", days: 28 }] },
    ]);
    // A current package and a package with no npm facts are not behind.
    expect(got.outside.map((p) => [p.name, p.gap, p.days])).toEqual([["zod", "minor", 10], ["nodate", "patch", null]]);
    expect(gapCounts(got.outside)).toEqual({ major: 0, minor: 1, patch: 1 });
  });

  it("gives one order for all orders of the rows, also with no date and with equal gaps", () => {
    const undated: Record<string, NpmFacts> = { p: { latest: "1.0.9", times: {} }, q: { latest: "1.0.9", times: {} } };
    const old = (repo: string, ...deps: [string, string][]) =>
      repoLag(repo, depLags(deps.map(([name, version]) => ({ importer: ".", name, type: "dependencies", specifier: "", version })), (n) => undated[n]));
    const rows = [old("b", ["q", "1.0.2"], ["q", "1.0.1"]), old("a", ["q", "1.0.3"], ["p", "1.0.1"]), old("c", ["p", "1.0.1"]), old("c", ["p", "1.0.1"])];
    const got = packageLags(rows, isOwn);
    expect(got.outside.map((p) => [p.name, p.uses.map((use) => `${use.repo} ${use.version}`)])).toEqual([
      ["p", ["a 1.0.1", "c 1.0.1", "c 1.0.1"]],
      ["q", ["a 1.0.3", "b 1.0.1", "b 1.0.2"]],
    ]);
    expect(packageLags([...rows].reverse(), isOwn)).toEqual(got);
  });

  it("skips a row that a caller made by hand with no latest version or with no old version", () => {
    const dep = { importer: ".", name: "p", type: "dependencies", specifier: "", version: "1.0.0", days: null } as const;
    const behind = [{ ...dep, latest: null, gap: "major" }, { ...dep, latest: "1.0.0", gap: "current" }] as const;
    expect(packageLags([{ ...repoLag("a", []), behind }], isOwn)).toEqual({ outside: [], own: [] });
  });

  it("gives empty lists with no rows", () => {
    expect(packageLags([], isOwn)).toEqual({ outside: [], own: [] });
  });
});
