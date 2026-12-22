/**
 * Each file of this repository that a script writes, and the one rule for these files.
 *
 * The rule:
 *
 * 1. A view is a file that a script makes from other files of the repository. A person reads it, but
 *    does not review it line by line (for example the procedure catalog). Git does not keep
 *    a view: `.gitignore` ignores it. CI and the site make it from the commit. Thus a merge of main
 *    cannot make a view stale, and two pull requests cannot conflict on it.
 * 2. A record is a file that a script writes and that a person reviews in the diff (for example the
 *    report of a public API, or a floor that only goes up). Git keeps a record. It has one file for
 *    each package, in the folder of the package. Two branches that change two packages change two
 *    files, so they merge with no conflict. Two branches that change one package conflict on its
 *    record, and the author of the second branch reviews the two changes together.
 * 3. A record of the whole repository is an exception. Its entry states the reason and the end of
 *    the exception: the change that moves it to one file for each package.
 * 4. A merge commutes with each generator: the generator on the merge of two branches gives the
 *    merge of the generated files. `scripts/check-generated-merge.ts` holds the rule. It makes a
 *    fixture repository with two branches that each add a procedure, merges them, and fails on a
 *    conflict or a stale file.
 *
 * A new script that writes a file adds the file here, in the same pull request.
 */

/** A file that a script makes from other files, and that git does not keep. */
export interface ViewFile {
  readonly kind: "view";
  /** The path from the root of the repository. */
  readonly path: string;
  /** The command that writes the file. */
  readonly writer: string;
  /** Where a person reads the file without a build. */
  readonly readAt: string;
}

/** A file that a script writes and that a person reviews in the diff. Git keeps it. */
export interface RecordFile {
  readonly kind: "record";
  /** The path from the root of the repository. `*` is the folder of a package. */
  readonly path: string;
  /** The command that writes the file. */
  readonly writer: string;
  /** `package`: one file for each package. `repository`: one file for all packages (an exception). */
  readonly scope: "package" | "repository";
  /** Why git keeps the file. */
  readonly reason: string;
  /** For a record of the repository: the change that ends the exception. */
  readonly end?: string;
}

export type GeneratedFile = ViewFile | RecordFile;

/** The procedure catalog of the site. It shows the same packages and procedures as the two catalogs. */
export const SITE_CATALOG = "https://mark1russell7.github.io/client/catalog/";

/** Each file that a script of this repository writes. */
export const GENERATED_FILES: readonly GeneratedFile[] = [
  {
    kind: "view",
    path: "packages/documentation/PROCEDURES.md",
    writer: "node packages/documentation/scripts/generate-procedures.ts",
    readAt: SITE_CATALOG,
  },
  {
    kind: "view",
    path: "packages/documentation/PACKAGES.md",
    writer: "node packages/documentation/scripts/generate-packages.ts",
    readAt: SITE_CATALOG,
  },
  {
    kind: "record",
    path: "packages/*/test/api/public-api.txt",
    writer: "pnpm exec api-report update",
    scope: "package",
    reason: "A person reviews each change of a public API in the diff.",
  },
  {
    kind: "record",
    path: "packages/*/src/manifest.ts",
    writer: "node scripts/wraps.ts generate",
    scope: "package",
    reason: "The build of a wrap package imports its manifest, and a person reviews each change of the home in the diff.",
  },
  {
    kind: "record",
    path: "packages/*/src/manifests/*.ts",
    writer: "node scripts/wraps.ts generate",
    scope: "package",
    reason: "A wrap of many entries of a home has one manifest for each more entry, with the same rule as its first manifest.",
  },
  {
    kind: "record",
    path: "packages/*/wraps.coverage.json",
    writer: "node scripts/wraps.ts generate",
    scope: "package",
    reason: "The ratchet of the wraps only goes up, so a person reviews each change.",
  },
  {
    kind: "record",
    path: "packages/*/wraps.programs.json",
    writer: "node scripts/wraps.ts generate",
    scope: "package",
    reason: "A person writes the programs, and the generator records their results.",
  },
  {
    kind: "record",
    path: "packages/*/wraps.unwrapped.json",
    writer: "node scripts/wraps.ts generate",
    scope: "package",
    reason: "A person writes each entry with its reason, and the generator removes the stale entries.",
  },
  {
    kind: "record",
    path: "packages/*/wraps.entries.json",
    writer: "node scripts/wraps.ts generate",
    scope: "package",
    reason: "A person writes each decision of an entry of a wrapped home with its reason, and the generator removes the stale decisions.",
  },
  {
    kind: "record",
    path: "coverage-baseline.json",
    writer: "node scripts/coverage.ts --out <file> (CI), then a copy of the file of a green run",
    scope: "repository",
    reason: "The coverage floors only go up, so a person reviews each change.",
    end: "One floor file in the folder of each package.",
  },
];

/** The facts of a repository that the rule examines. */
export interface RepositoryFacts {
  /** True when git keeps the file. */
  readonly tracked: (path: string) => boolean;
  /** True when `.gitignore` ignores the file. */
  readonly ignored: (path: string) => boolean;
}

/** The folder of a package in the path of a record. */
const PACKAGE_FOLDER = "packages/*/";

/** This function gives one text for each file of `files` that breaks the rule. */
export function ruleProblems(files: readonly GeneratedFile[], facts: RepositoryFacts): string[] {
  const problems: string[] = [];
  for (const file of files) {
    if (file.kind === "view") {
      if (facts.tracked(file.path)) {
        problems.push(`${file.path} is a view, but git keeps it. Start git rm --cached ${file.path}: ${file.writer} writes it, and ${file.readAt} shows it.`);
      }
      if (!facts.ignored(file.path)) problems.push(`${file.path} is a view, but .gitignore does not ignore it.`);
      continue;
    }
    if (file.reason.trim() === "") problems.push(`${file.path} is a record with no reason.`);
    if (file.scope === "package" && !file.path.startsWith(PACKAGE_FOLDER)) {
      problems.push(`${file.path} is a record of a package, but it is not in the folder of a package (${PACKAGE_FOLDER}).`);
    }
    if (file.scope === "repository" && (file.end ?? "").trim() === "") {
      problems.push(`${file.path} is a record of the whole repository with no end. State the change that moves it to one file for each package.`);
    }
  }
  return problems;
}
