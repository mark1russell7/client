/** The merge hot spots: the parsers of the output of git, the rank and the warning of a new hot spot. */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { seedOf } from "@mark1russell7/rigor-generators";
import { conflictFilesOf, HOT_SPOT_LIMIT, hotSpotWarnings, prCommitsOf, rankHotSpots, type PrCommit } from "./hot-spots.js";

const SEEDS = [seedOf("gh: hot spots")];
/** The files of one record each: no hot spots. */
const isRecordFile = (file: string): boolean => file.startsWith("records/");
const skip = isRecordFile;
const KNOWN = { "src/read-paths.ts": "The table of the read paths." };

/** The output of `git log --format=%x1e%cI%x1f%s --name-only` for a list of commits. */
const logOf = (commits: readonly { at: string; subject: string; files: readonly string[] }[]): string =>
  commits.map((c) => `\x1e${c.at}\x1f${c.subject}\n\n${c.files.join("\n")}\n`).join("");

describe("the parsers of git", () => {
  it("reads each squash merge of a pull request, and leaves out the commits with no number and the skipped files", () => {
    const log = logOf([
      { at: "2026-12-12T17:20:30+00:00", subject: "gates: each gate runs (part 2) (#1310)", files: ["src/read-paths.ts", "records/41.json", "package.json"] },
      { at: "2026-12-12T17:21:00+00:00", subject: "records: one more", files: ["records/hub.json"] },
      { at: "2026-12-12T08:11:57+00:00", subject: "site: one stamp (#1316)", files: ["src/workspaces.ts", "src/procedures.ts"] },
    ]);
    expect(prCommitsOf(log, skip)).toEqual([
      { pr: 1310, at: "2026-12-12T17:20:30+00:00", files: ["package.json", "src/read-paths.ts"] },
      { pr: 1316, at: "2026-12-12T08:11:57+00:00", files: ["src/procedures.ts", "src/workspaces.ts"] },
    ]);
    expect(prCommitsOf("")).toEqual([]);
    expect(prCommitsOf(log)[0]?.files).toContain("records/41.json");
  });

  it("reads the real path of a name that git puts in quotes", () => {
    // git writes a byte over 127 as an octal number, and a tab, a line end, a quote and a backslash with a backslash.
    const quoted = ['"docs/\\303\\244rger.md"', '"a\\tb\\n\\"c\\"\\\\d.ts"', "plain name.ts", '"emoji-\\360\\237\\230\\200.ts"'];
    const paths = ["docs/\u00e4rger.md", 'a\tb\n"c"\\d.ts', "plain name.ts", "emoji-\u{1F600}.ts"].sort();
    expect(prCommitsOf(logOf([{ at: "2026-12-12T17:20:30+00:00", subject: "names (#7)", files: quoted }]))[0]?.files).toEqual(paths);
    expect(conflictFilesOf(`4b825dc642cb6eb9a060e54bf8d69288fbee4904\n${quoted.join("\n")}\n`)).toEqual(paths);
    // The option `skip` gets the real path too.
    expect(prCommitsOf(logOf([{ at: "", subject: "names (#7)", files: ['"records/\\303\\244.json"', "a.ts"] }]), skip)[0]?.files).toEqual(["a.ts"]);
  });

  it("reads the files in conflict from git merge-tree, and none from a clean merge", () => {
    const tree = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
    expect(conflictFilesOf(`${tree}\nsrc/read-paths.ts\nsrc/read-paths.test.ts\nsrc/read-paths.ts\n`)).toEqual(["src/read-paths.test.ts", "src/read-paths.ts"]);
    expect(conflictFilesOf(`${tree}\n`)).toEqual([]);
    // With messages, the names end at the first empty line.
    expect(conflictFilesOf(`${tree}\na.ts\n\nAuto-merging a.ts\nCONFLICT (content): Merge conflict in a.ts\n`)).toEqual(["a.ts"]);
  });
});

describe("the rank of the hot spots", () => {
  it("ranks by pull requests, then by conflicts, then by path, and warns of a new file over the limit only", () => {
    const commits: PrCommit[] = [
      ...Array.from({ length: HOT_SPOT_LIMIT + 1 }, (_, i): PrCommit => ({ pr: 2000 + i, at: "", files: ["src/new-table.ts", "src/read-paths.ts"] })),
      { pr: 1316, at: "", files: ["src/workspaces.ts"] },
    ];
    const rows = rankHotSpots(commits, [{ pr: 1310, files: ["src/read-paths.ts"] }, { pr: 1400, files: ["scripts/old.ts", "records/A.json"] }], { skip, known: KNOWN });
    expect(rows.map((row) => [row.file, row.prs, row.conflicts, row.over])).toEqual([
      ["src/read-paths.ts", HOT_SPOT_LIMIT + 1, 1, true],
      ["src/new-table.ts", HOT_SPOT_LIMIT + 1, 0, true],
      ["src/workspaces.ts", 1, 0, false],
      ["scripts/old.ts", 0, 1, false],
    ]);
    expect(rows[0]?.known).toBe(KNOWN["src/read-paths.ts"]);
    expect(rows[0]?.conflictPrs).toEqual([1310]);
    expect(hotSpotWarnings(rows)).toEqual([`src/new-table.ts: ${HOT_SPOT_LIMIT + 1} pull requests in one week, more than ${HOT_SPOT_LIMIT}. Split it so that each entry has its own place, or add it to the known hot spots with its reason.`]);
    expect(rankHotSpots(commits, [], { top: 1 }).map((row) => row.file)).toEqual(["src/new-table.ts"]);
    expect(hotSpotWarnings(rankHotSpots(commits, []), HOT_SPOT_LIMIT)).toHaveLength(2);
  });

  it("warns with the limit and the days of the rank", () => {
    const commits = Array.from({ length: 4 }, (_, i): PrCommit => ({ pr: i + 1, at: "", files: ["a.ts"] }));
    const rows = rankHotSpots(commits, [], { limit: 3, days: 30 });
    expect(rows[0]).toMatchObject({ prs: 4, over: true, limit: 3, days: 30 });
    expect(hotSpotWarnings(rows)[0]).toMatch(/^a\.ts: 4 pull requests in 30 days, more than 3\. /);
    expect(hotSpotWarnings(rankHotSpots(commits, [], { limit: 3, days: 1 }))[0]).toMatch(/^a\.ts: 4 pull requests in one day, more than 3\. /);
    // A row of the caller has no limit and no days, so the text has those of the call.
    expect(hotSpotWarnings([{ file: "b.ts", prs: 9, conflicts: 0, conflictPrs: [], over: true }], 8)[0]).toMatch(/^b\.ts: 9 pull requests in one week, more than 8\. /);
  });

  it("counts each pull request once for each file, keeps the order, and gives each file once, for each seed", () => {
    const file: fc.Arbitrary<string> = fc.constantFrom("a.ts", "b.ts", "c/d.ts", "e.md", "records/X.json");
    const commit = fc.record({ pr: fc.integer({ min: 1, max: 40 }), at: fc.constant(""), files: fc.uniqueArray(file, { maxLength: 4 }) });
    const conflict = fc.record({ pr: fc.integer({ min: 1, max: 40 }), files: fc.uniqueArray(file, { maxLength: 3 }) });
    for (const seed of SEEDS) {
      fc.assert(
        fc.property(fc.array(commit, { maxLength: 30 }), fc.array(conflict, { maxLength: 10 }), fc.integer({ min: 0, max: 5 }), (commits, conflicts, limit) => {
          const rows = rankHotSpots(commits, conflicts, { limit, skip });
          expect(new Set(rows.map((row) => row.file)).size).toBe(rows.length);
          for (const row of rows) {
            expect(isRecordFile(row.file)).toBe(false);
            expect(row.prs).toBe(new Set(commits.filter((c) => c.files.includes(row.file)).map((c) => c.pr)).size);
            expect(row.conflicts).toBe(row.conflictPrs.length);
            expect(row.over).toBe(row.prs > limit);
          }
          for (let i = 1; i < rows.length; i++) {
            const [a, b] = [rows[i - 1]!, rows[i]!];
            expect(a.prs > b.prs || (a.prs === b.prs && (a.conflicts > b.conflicts || (a.conflicts === b.conflicts && a.file < b.file)))).toBe(true);
          }
          // A repeat of the log changes no count: the rank is idempotent in the commits.
          expect(rankHotSpots([...commits, ...commits], conflicts, { limit, skip })).toEqual(rows);
          expect(hotSpotWarnings(rows, limit)).toHaveLength(rows.filter((row) => row.over).length);
        }),
        { seed, numRuns: 200 },
      );
    }
  });
});
