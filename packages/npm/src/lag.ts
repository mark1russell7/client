/**
 * The lag of the dependencies of repositories: how far each resolved version is behind the newest version. Each function
 * here is pure. The caller reads the lockfile, and the release dates come from `registryReleasesRequest` of `./measures`.
 *
 * - `importersText` and `lockDeps`: the direct dependencies of a pnpm lockfile, with the resolved version.
 * - `versionGap` and `lagDays`: the gap of one version, as a SemVer step and in days.
 * - `depLags`, `repoLag` and `packageLags`: the lag of each dependency, of each repository and of each package.
 * - `lagSummary`: the numbers over all repositories, with the open update pull requests.
 * - `updateKind`: the kind of an update pull request of the shared Renovate preset, from its title.
 */
import { isRecord } from "@mark1russell7/optional/read";
import { median } from "@mark1russell7/rigor-statistics";

/** One direct dependency of one importer (a package folder) of a lockfile. */
export interface LockDep {
  readonly importer: string;
  readonly name: string;
  readonly type: "dependencies" | "devDependencies" | "optionalDependencies";
  readonly specifier: string;
  readonly version: string;
}

const DEP_TYPES = ["dependencies", "devDependencies", "optionalDependencies"] as const;

/**
 * This function gives the version of a lockfile entry with no peer suffix. A link, a file or a workspace package gives null.
 * For a package with peers, pnpm writes `5.1.0(typescript@7.0.0)`. For a package of the same workspace, it writes `link:../x`.
 */
export function plainVersion(version: string): string | null {
  const bare = version.split("(", 1)[0]!.trim();
  return /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.+-]*)?$/.test(bare) ? bare : null;
}

/**
 * This function gives the importers part of a pnpm lockfile. Only this part names the direct dependencies, and a parse of the whole file costs more.
 * pnpm 12 writes two YAML documents. The first is for the package manager (`packageManagerDependencies`), and the last is for the project.
 * A lockfile with only the document of the package manager gives null, because it does not name the dependencies.
 */
export function importersText(lock: string): string | null {
  const start = [...lock.matchAll(/^importers:\s*$/gm)].at(-1)?.index;
  if (start === undefined) return null;
  const part = topLevelPart(lock.slice(start));
  return /^\s+packageManagerDependencies:/m.test(part) ? null : part;
}

/** This function gives the first top-level key of a YAML text with its value. */
function topLevelPart(rest: string): string {
  const body = rest.indexOf("\n") + 1;
  if (body === 0) return rest;
  const next = rest.slice(body).search(/^\S/m);
  return next < 0 ? rest : rest.slice(0, body + next);
}

/** This function gives the direct dependencies of each importer of a parsed pnpm lockfile (lockfile versions 5 to 9). */
export function lockDeps(lock: unknown): LockDep[] {
  const importers = isRecord(lock) ? lock["importers"] : undefined;
  if (!isRecord(importers)) return [];
  const out: LockDep[] = [];
  for (const [importer, value] of Object.entries(importers)) {
    if (!isRecord(value)) continue;
    for (const type of DEP_TYPES) {
      const deps = value[type];
      if (!isRecord(deps)) continue;
      for (const [name, dep] of Object.entries(deps)) {
        // Version 5 of the lockfile gives the version as a text. Each later version gives a record.
        const fields = isRecord(dep) ? dep : { version: dep };
        const version = typeof fields["version"] === "string" ? plainVersion(fields["version"]) : null;
        if (version === null) continue;
        out.push({ importer, name, type, specifier: typeof fields["specifier"] === "string" ? fields["specifier"] : "", version });
      }
    }
  }
  return out;
}

/** How far a resolved version is behind the latest version. */
export type Gap = "current" | "patch" | "minor" | "major" | "ahead" | "unknown";

function triple(version: string): [number, number, number] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** This function gives the gap from a resolved version to the latest version. Before 1.0.0 a minor step counts as major (SemVer). */
export function versionGap(resolved: string, latest: string): Gap {
  const a = triple(resolved);
  const b = triple(latest);
  if (!a || !b) return "unknown";
  for (let i = 0; i < 3; i++) {
    if (a[i]! < b[i]!) {
      if (i === 0) return "major";
      if (i === 1) return a[0] === 0 ? "major" : "minor";
      return a[0] === 0 && a[1] === 0 ? "major" : "patch";
    }
    if (a[i]! > b[i]!) return "ahead";
  }
  return "current";
}

const DAY_MS = 86_400_000;

/** This function gives the days from the release of the resolved version to the release of the latest version, or null with no dates. */
export function lagDays(times: Readonly<Record<string, string>>, resolved: string, latest: string): number | null {
  const from = times[resolved];
  const to = times[latest];
  if (from === undefined || to === undefined) return null;
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS;
  return Number.isFinite(days) ? Math.max(0, Math.round(days * 10) / 10) : null;
}

/** The latest version and the release dates of one npm package. */
export interface NpmFacts {
  readonly latest: string;
  readonly times: Readonly<Record<string, string>>;
}

/** The lag of one direct dependency. */
export interface DepLag extends LockDep {
  readonly latest: string | null;
  readonly gap: Gap;
  readonly days: number | null;
}

/** This function gives the lag of each dependency. A dependency with no npm facts has the gap unknown. */
export function depLags(deps: readonly LockDep[], facts: (name: string) => NpmFacts | undefined): DepLag[] {
  return deps.map((dep) => {
    const f = facts(dep.name);
    if (!f) return { ...dep, latest: null, gap: "unknown", days: null };
    const gap = versionGap(dep.version, f.latest);
    return { ...dep, latest: f.latest, gap, days: gap === "current" || gap === "ahead" ? 0 : lagDays(f.times, dep.version, f.latest) };
  });
}

/** The counts of one repository. A dependency counts once for each name and version, over all its importers. */
export interface RepoLag {
  readonly repo: string;
  readonly deps: number;
  readonly current: number;
  readonly patch: number;
  readonly minor: number;
  readonly major: number;
  readonly unknown: number;
  /** The sum of the days of lag (the libyear measure, in days). */
  readonly lagDaysSum: number;
  /** The dependencies that are behind, the most days first. */
  readonly behind: readonly DepLag[];
}

/** This function gives the counts of one repository. */
export function repoLag(repo: string, lags: readonly DepLag[]): RepoLag {
  const seen = new Map<string, DepLag>();
  for (const lag of lags) {
    const key = `${lag.name}@${lag.version}`;
    if (!seen.has(key)) seen.set(key, lag);
  }
  const unique = [...seen.values()];
  const count = (gap: Gap): number => unique.filter((l) => l.gap === gap).length;
  const behind = unique.filter((l) => l.gap === "patch" || l.gap === "minor" || l.gap === "major").sort((a, b) => (b.days ?? 0) - (a.days ?? 0));
  return {
    repo,
    deps: unique.length,
    current: count("current") + count("ahead"),
    patch: count("patch"),
    minor: count("minor"),
    major: count("major"),
    unknown: count("unknown"),
    lagDaysSum: Math.round(behind.reduce((sum, l) => sum + (l.days ?? 0), 0)),
    behind,
  };
}

/** An open update pull request. */
export interface OpenUpdate {
  /** The name of its repository. Two owners can have the same name: a join to a repository uses `full`. */
  readonly repo: string;
  /** Its repository as `owner/name`. */
  readonly full: string;
  readonly url: string;
  readonly title: string;
  readonly createdAt: string;
  /** The state of the checks of its newest commit: SUCCESS, FAILURE, ERROR, PENDING, EXPECTED, or null with no checks. */
  readonly checks: string | null;
  readonly mergeable: string;
}

/** The kind of an update pull request: its group in the shared Renovate preset of `mark1russell7/template`. */
export type UpdateKind = "train" | "npm-patch" | "npm-minor" | "npm-dev-minor" | "npm-zero-minor" | "template-pins" | "actions" | "package-manager" | "major" | "onboarding" | "single";

/** The kinds that the preset merges with no person. */
export const AUTOMERGE_KINDS: readonly UpdateKind[] = ["npm-patch", "npm-dev-minor"];

// The first rule that a title matches gives the kind. The preset names its groups, so a group has a fixed text.
const UPDATE_KINDS: readonly (readonly [RegExp, UpdateKind])[] = [
  [/release train update/, "train"],
  [/configure renovate/, "onboarding"],
  [/npm patch updates/, "npm-patch"],
  [/npm 0\.x minor/, "npm-zero-minor"],
  [/npm dev dependencies \(minor\)/, "npm-dev-minor"],
  [/npm dependencies \(minor\)/, "npm-minor"],
  [/template workflows/, "template-pins"],
  [/update (?:dependency )?pnpm to v/, "package-manager"],
  [/github actions \(major\)/, "major"],
  [/github actions/, "actions"],
  // A title with a bare major version, for example "to v7". A full version ("to v5.1.0") is one single update.
  [/\bto v\d+(?![\d.]*\.\d)\b/, "major"],
];

/**
 * This function gives the kind of an update pull request from its title. It reads the titles of the shared Renovate preset. A title of no
 * group is `major` for a bare major version, and `single` for each other update. Give it to `lagSummary` as `kindOf`.
 */
export function updateKind(title: string): UpdateKind {
  const text = title.toLowerCase();
  return UPDATE_KINDS.find(([rule]) => rule.test(text))?.[1] ?? "single";
}

/** The numbers over all repositories. */
export interface LagSummary {
  readonly repos: number;
  readonly deps: number;
  /** The share of the dependencies at the latest version, 0 to 1. */
  readonly currentShare: number;
  readonly patch: number;
  readonly minor: number;
  readonly major: number;
  readonly lagDaysSum: number;
  readonly openUpdates: number;
  /** The median age in days of the open updates, or null with none. */
  readonly openMedianDays: number | null;
  /** The open updates that are late. */
  readonly openStale: number;
  readonly byKind: Readonly<Record<string, number>>;
  readonly byChecks: Readonly<Record<string, number>>;
}

/** An open update is late after this count of days, when the caller gives no `staleDays`. */
export const STALE_DAYS = 7;

/** The options of `lagSummary`. */
export interface LagSummaryOptions {
  /** This function gives the kind of an update from its title. `updateKind` reads the titles of the shared preset. Each other update bot has its own titles. */
  readonly kindOf?: (title: string) => string;
  /** The count of days after which an open update is late. The default is `STALE_DAYS`. */
  readonly staleDays?: number;
}

/** This function gives the numbers over all repositories. `now` is the time of the read, in milliseconds. */
export function lagSummary(rows: readonly RepoLag[], updates: readonly OpenUpdate[], now: number, options: LagSummaryOptions = {}): LagSummary {
  const { kindOf = () => "update", staleDays = STALE_DAYS } = options;
  const deps = rows.reduce((n, r) => n + r.deps, 0);
  const known = rows.reduce((n, r) => n + r.deps - r.unknown, 0);
  const current = rows.reduce((n, r) => n + r.current, 0);
  const ages = updates.map((u) => (now - Date.parse(u.createdAt)) / DAY_MS);
  const tally = (keys: readonly string[]): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const k of keys) out[k] = (out[k] ?? 0) + 1;
    return out;
  };
  return {
    repos: rows.length,
    deps,
    currentShare: known === 0 ? 1 : Math.round((current / known) * 1000) / 1000,
    patch: rows.reduce((n, r) => n + r.patch, 0),
    minor: rows.reduce((n, r) => n + r.minor, 0),
    major: rows.reduce((n, r) => n + r.major, 0),
    lagDaysSum: rows.reduce((n, r) => n + r.lagDaysSum, 0),
    openUpdates: updates.length,
    openMedianDays: ages.length === 0 ? null : Math.round(median(ages) * 10) / 10,
    openStale: ages.filter((a) => a > staleDays).length,
    byKind: tally(updates.map((u) => kindOf(u.title))),
    byChecks: tally(updates.map((u) => u.checks ?? "NONE")),
  };
}

/** The gaps that are behind, the worst first. */
export const BEHIND_GAPS = ["major", "minor", "patch"] as const;
/** A gap that is behind. */
export type BehindGap = (typeof BEHIND_GAPS)[number];

/** One repository that uses an old version of a package. */
export interface PackageUse {
  readonly repo: string;
  readonly version: string;
  readonly gap: BehindGap;
  readonly days: number | null;
}

/** One package that is behind in one repository or more. */
export interface PackageLag {
  readonly name: string;
  readonly latest: string;
  /** The worst gap of its uses. */
  readonly gap: BehindGap;
  /** The most days of its uses, or null when no use has a date. */
  readonly days: number | null;
  /** The old uses, the worst gap first and then the most days. */
  readonly uses: readonly PackageUse[];
}

/** The packages that are behind: the packages of others, and the packages of the caller, with their consumers on old versions. */
export interface PackageLags {
  readonly outside: readonly PackageLag[];
  readonly own: readonly PackageLag[];
}

const worstFirst = (a: { readonly gap: BehindGap; readonly days: number | null }, b: { readonly gap: BehindGap; readonly days: number | null }): number =>
  BEHIND_GAPS.indexOf(a.gap) - BEHIND_GAPS.indexOf(b.gap) || (b.days ?? -1) - (a.days ?? -1);

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * This function turns the rows of the repositories into rows of the packages: each package that is behind, with its consumers on an old
 * version. `isOwn` tells the packages of the caller from the packages of others. The worst gap comes first, then the most days, then the name.
 */
export function packageLags(rows: readonly RepoLag[], isOwn: (name: string) => boolean): PackageLags {
  const uses = new Map<string, { latest: string; uses: PackageUse[] }>();
  for (const row of rows) {
    for (const lag of row.behind) {
      const gap = BEHIND_GAPS.find((g) => g === lag.gap);
      if (gap === undefined || lag.latest === null) continue;
      const entry = uses.get(lag.name) ?? { latest: lag.latest, uses: [] };
      entry.uses.push({ repo: row.repo, version: lag.version, gap, days: lag.days });
      uses.set(lag.name, entry);
    }
  }
  const all = [...uses].map(([name, entry]): PackageLag => {
    const sorted = entry.uses.sort((a, b) => worstFirst(a, b) || byText(a.repo, b.repo) || byText(a.version, b.version));
    const days = sorted.reduce<number | null>((most, use) => (use.days === null ? most : Math.max(most ?? 0, use.days)), null);
    return { name, latest: entry.latest, gap: sorted[0]!.gap, days, uses: sorted };
  });
  all.sort((a, b) => worstFirst(a, b) || byText(a.name, b.name));
  return { outside: all.filter((p) => !isOwn(p.name)), own: all.filter((p) => isOwn(p.name)) };
}

/** This function counts the packages by their worst gap. A gap with no package has the count 0. */
export function gapCounts(packages: readonly PackageLag[]): Record<BehindGap, number> {
  const out: Record<BehindGap, number> = { major: 0, minor: 0, patch: 0 };
  for (const p of packages) out[p.gap] += 1;
  return out;
}
