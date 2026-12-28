// Read the release history of the packages for the releases page of the site.
//
// `@mark1russell7/site-pages` reads the changelogs and the dates. Each release has a new version of
// `@procedures/client`, so the versions come from its changelog. The date of a version
// is the date of its git tag `@procedures/client@<version>`, else of its GitHub release, else its
// publication time on npm, else the commit that added its heading to that changelog. The Pages
// workflow and the Site job of CI check out the full history (fetch-depth 0), so git has the tags
// and the commits.
//
// Up to 0.77.0, all packages had one version together, so a section of a package belongs to the
// release with the same version. Since then, each package has a version of its own. The version
// commit tells which sections belong to one release: it adds the headings of them all.
//
// This module keeps what only this site needs: the name of the group, the sections of each release,
// and the split of the data into the index of the page and the changes of each version.

import { execFileSync } from "node:child_process";
import { parseChangelog, readChangelogs, readReleases as readRepositoryReleases, type Release } from "@mark1russell7/site-pages";
import type { ReleaseChange, ReleaseEntry, ReleaseKind, ReleasesIndex } from "../src/data/index.ts";

/** The package that names a release: each release has a section in its changelog. */
export const GROUP = "@procedures/client";
/** The repository on GitHub, for the GitHub releases and the links. */
export const REPOSITORY = "mark1russell7/client";

/** The version commit of 0.77.0: the last release with one version for all packages. */
const LAST_SHARED_RELEASE = "3c6a81f6043177730df63d8babc76e9fe0577ccf";

/** One changelog of the repository, as `readChangelogs` gives it. */
export interface Changelog {
  readonly name: string;
  readonly file: string;
  readonly markdown: string;
}

/**
 * This function reads the headings that each commit added to the changelogs. The text is the output of `git log -p`
 * with the line `commit <sha>` before each commit. The result has a set for each release: `<file> <version>` of each
 * section, by the version of `@procedures/client`. A commit with no new section of the client is not a release.
 */
export function sectionsOfReleases(log: string, groupFile: string): Map<string, Set<string>> {
  const releases = new Map<string, Set<string>>();
  for (const commit of log.split(/^commit (?=[0-9a-f]{40}$)/m)) {
    const sections = new Set<string>();
    let file = "";
    let release: string | undefined;
    for (const line of commit.split(/\r?\n/)) {
      if (line.startsWith("+++ b/")) file = line.slice("+++ b/".length);
      const version = /^\+## (\d+\.\d+\.\d+\S*)/.exec(line)?.[1];
      if (version === undefined) continue;
      sections.add(`${file} ${version}`);
      if (file === groupFile) release = version;
    }
    if (release !== undefined) releases.set(release, sections);
  }
  return releases;
}

/** This function gives each release the changes of the sections of its version commit. A release that `sections` does not have stays as it is. */
export function withSectionsOfReleases<T extends { version: string; changes: ReleaseChange[] }>(releases: readonly T[], changelogs: readonly Changelog[], sections: ReadonlyMap<string, ReadonlySet<string>>): T[] {
  const parsed = changelogs.map(({ name, file, markdown }) => ({ name, file, sections: parseChangelog(markdown) }));
  return releases.map((release) => {
    const own = sections.get(release.version);
    if (own === undefined) return release;
    const changes = new Map<string, ReleaseChange>();
    for (const { name, file, sections: all } of parsed) {
      for (const { commit, text } of all.filter(({ version }) => own.has(`${file} ${version}`)).flatMap(({ entries }) => entries)) {
        const key = commit ?? `text:${text}`;
        const change = changes.get(key) ?? { commit, text, packages: [] };
        changes.set(key, { ...change, packages: [...new Set([...change.packages, name])].sort() });
      }
    }
    return { ...release, changes: [...changes.values()].sort((a, b) => b.packages.length - a.packages.length || a.text.localeCompare(b.text)) };
  });
}

/** The release data of the repository, as `readReleases` gives it. */
export interface RepositoryReleases {
  group: string;
  releases: Release[];
}

/** A version for `splitReleases`. `@mark1russell7/site-pages` also knows the kind "major", and it adds the links. */
export interface SplitRelease {
  version: string;
  date: string;
  kind: ReleaseKind | "major";
  changes: ReleaseChange[];
  links?: unknown;
}

/**
 * The data of the page in two modules. The index has each version with its number of changes,
 * and the changes of the newest version only: the releases page shows them first. The other changes
 * load when the reader selects another version, so the first load of the page stays small. The
 * page makes its own links, so the index does not keep the links of a version.
 */
export function splitReleases(data: { group: string; releases: SplitRelease[] }): { index: ReleasesIndex; changes: Record<string, ReleaseChange[]> } {
  const newest = data.releases[0];
  return {
    index: {
      group: data.group,
      releases: data.releases.map(({ changes, links: _links, ...release }) => ({ ...release, changeCount: changes.length }) as ReleaseEntry),
      changes: newest ? { [newest.version]: newest.changes } : {},
    },
    changes: Object.fromEntries(data.releases.map((release) => [release.version, release.changes])),
  };
}

/**
 * The release data of the repository: the changelog of each package, the git tags, the npm
 * publication times of the group and, with a token, the GitHub releases. A failure of GitHub or npm
 * gives a warning, not an error.
 *
 * @throws ReleaseDataError of `@mark1russell7/site-pages` when the group has no changelog
 */
export async function readReleases({
  repoDir,
  token,
  ref,
  warn = () => {},
}: {
  repoDir: string;
  token?: string | undefined;
  ref?: string | undefined;
  warn?: (message: string) => void;
}): Promise<RepositoryReleases> {
  const releases = await readRepositoryReleases({ repoDir, repository: REPOSITORY, group: GROUP, packages: [GROUP], token, ref, warn });
  const changelogs = readChangelogs(repoDir);
  const groupFile = changelogs.find(({ name }) => name === GROUP)?.file ?? "";
  try {
    // A version commit is one commit of main, or one merge, so the first parents are sufficient
    const log = execFileSync("git", ["-C", repoDir, "log", "--first-parent", "--diff-merges=first-parent", "-p", "-U0", "--format=commit %H", `${LAST_SHARED_RELEASE}..HEAD`, "--", ...changelogs.map(({ file }) => file)], { encoding: "utf8", maxBuffer: 1 << 28 });
    return { group: GROUP, releases: withSectionsOfReleases(releases, changelogs, sectionsOfReleases(log, groupFile)) };
  } catch (error) {
    warn(`git gives no version commits after 0.77.0, so a release shows only the sections with its own version: ${error instanceof Error ? error.message : String(error)}`);
    return { group: GROUP, releases };
  }
}
