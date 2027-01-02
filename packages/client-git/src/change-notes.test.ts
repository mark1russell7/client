/**
 * The change notes that wait for a release (`change-notes.ts`) and the procedure `git.changeNotes`. Each time is a fixed
 * argument of a commit. The property test takes its seed from `rigor-generators`, so each run reads the same cases.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { call, git, useRepos } from "../test/repos.js";
import { changeNotePackages, isChangeNote, oldestChangeNote, readChangeNotes, type ChangeNote } from "./change-notes.js";
import type { GitChangeNotesOutput } from "./types.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.parse("2026-06-10T12:00:00Z");
const note = (path: string, age: number, packages: string[] = ["a"]): ChangeNote => ({ path, addedAt: new Date(NOW - age).toISOString(), packages });

describe("oldestChangeNote", () => {
  it("finds a planted old note between new ones, and gives its age", () => {
    const notes = [note(".changeset/new.md", HOUR), note(".changeset/old.md", 3 * DAY), note(".changeset/day.md", DAY)];
    expect(oldestChangeNote(notes, NOW)).toEqual({ ...notes[1], ageMs: 3 * DAY });
  });

  it("does not count an empty note, and gives nothing when no note asks for a release", () => {
    expect(oldestChangeNote([note("e.md", 9 * DAY, []), note("a.md", HOUR)], NOW)).toMatchObject({ path: "a.md", ageMs: HOUR });
    expect(oldestChangeNote([note("e.md", 9 * DAY, [])], NOW)).toBeUndefined();
    expect(oldestChangeNote([], NOW)).toBeUndefined();
  });

  it("gives the largest age for each order of the notes, and never a negative one", () => {
    const ages = fc.array(fc.integer({ min: -DAY, max: 30 * DAY }), { minLength: 1, maxLength: 12 });
    fc.assert(
      fc.property(ages, (list) => {
        const oldest = oldestChangeNote(list.map((age, index) => note(`${index}.md`, age)), NOW);
        expect(oldest?.ageMs).toBe(Math.max(0, ...list));
      }),
      { seed: seedOf("git change notes: oldest"), numRuns: 300 },
    );
  });
});

describe("the files of the change notes", () => {
  it("reads the packages of the front matter, and nothing of the text", () => {
    expect(changeNotePackages('---\n"@scope/a": minor\n\'b\': patch\nc: major\n---\n\n"d": patch\n')).toEqual(["@scope/a", "b", "c"]);
    expect(changeNotePackages('---\r\n"a": patch\r\n---\r\n\r\nText\r\n')).toEqual(["a"]);
    expect(changeNotePackages('\n\n---\n# why\n"a": "patch" # small\n"b": none\n\n---')).toEqual(["a"]);
    expect(changeNotePackages("---\n---\n\nText: patch\n")).toEqual([]);
  });

  it("throws for a text that it cannot read, so the wait of the note does not disappear", () => {
    for (const text of ["", "a: patch\n", '---\n"a": patch\n', '---\n{ "a": patch }\n---\n', '---\n"a": big\n---\n']) expect(() => changeNotePackages(text), text).toThrow(/change note has/);
  });

  it("reads a text with very many empty lines in a time that grows with its length only", () => {
    const empty = "\n".repeat(200_000);
    expect(() => changeNotePackages(`---\n${empty}`)).toThrow(/no front matter/);
    expect(changeNotePackages(`${empty}---\n${empty}"a": patch\n---\n${empty}`)).toEqual(["a"]);
  });

  it("knows a note from the other files of the folder", () => {
    expect([".changeset/a.md", ".changeset/README.md", ".changeset/config.json", ".changeset/x/a.md", "docs/a.md"].filter(isChangeNote)).toEqual([".changeset/a.md"]);
  });
});

describe("git.changeNotes", () => {
  const repos = useRepos();
  afterEach(() => void vi.useRealTimers());

  /** This function commits the work files at a fixed time. The author time is old, so a test sees which time the reader takes. */
  const commitAt = (at: string, ...args: string[]): void => {
    git(repos.repo, "add", "-A");
    execFileSync("git", args.length > 0 ? args : ["commit", "-q", "-m", "work"], { cwd: repos.repo, stdio: "pipe", env: { ...process.env, GIT_COMMITTER_DATE: at, GIT_AUTHOR_DATE: "2020-01-01T00:00:00Z" } });
  };
  const write = (name: string, text: string): void => {
    mkdirSync(join(repos.repo, ".changeset"), { recursive: true });
    writeFileSync(join(repos.repo, ".changeset", name), text);
  };
  const read = (input: object = {}): Promise<GitChangeNotesOutput> => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    return call<GitChangeNotesOutput>(["git", "changeNotes"], { cwd: repos.repo, ...input });
  };

  it("gives the wait of a planted old note, and an edit does not make it new", async () => {
    write("README.md", "# Changesets\n");
    write("old.md", '---\n"@scope/a": minor\n---\n\nOld\n');
    commitAt("2026-06-07T12:00:00Z");
    write("new.md", '---\n"b": patch\n---\n\nNew\n');
    write("empty.md", "---\n---\n");
    write("old.md", '---\n"@scope/a": minor\n---\n\nOld, with more words\n');
    commitAt("2026-06-10T11:00:00Z");
    const { notes, oldest } = await read();
    expect(notes).toEqual([
      { path: ".changeset/empty.md", addedAt: "2026-06-10T11:00:00.000Z", packages: [] },
      { path: ".changeset/new.md", addedAt: "2026-06-10T11:00:00.000Z", packages: ["b"] },
      { path: ".changeset/old.md", addedAt: "2026-06-07T12:00:00.000Z", packages: ["@scope/a"] },
    ]);
    expect(oldest).toEqual({ ...notes[2], ageMs: 3 * DAY });
  });

  it("ends the wait with the release, and a note that comes back starts a new wait", async () => {
    write("old.md", '---\n"a": patch\n---\n');
    commitAt("2026-06-01T12:00:00Z");
    rmSync(join(repos.repo, ".changeset", "old.md"));
    commitAt("2026-06-02T12:00:00Z");
    expect(await read()).toEqual({ notes: [] });
    vi.useRealTimers();
    write("old.md", '---\n"a": patch\n---\n');
    commitAt("2026-06-10T10:00:00Z");
    expect((await read()).oldest).toMatchObject({ addedAt: "2026-06-10T10:00:00.000Z", ageMs: 2 * HOUR });
  });

  it("counts from the merge, and not from the commit on the merged branch", async () => {
    git(repos.repo, "checkout", "-q", "-b", "topic");
    write("a.md", '---\n"a": patch\n---\n');
    commitAt("2026-06-01T12:00:00Z");
    git(repos.repo, "checkout", "-q", "main");
    commitAt("2026-06-10T09:00:00Z", "merge", "-q", "--no-ff", "-m", "join", "topic");
    expect((await read({ ref: "main" })).oldest?.ageMs).toBe(3 * HOUR);
    expect((await read({ ref: "topic" })).oldest?.ageMs).toBe(9 * DAY);
  });

  it("keeps the time of a note when a branch that started before it is merged later", async () => {
    git(repos.repo, "branch", "-q", "topic");
    write("a.md", '---\n"a": patch\n---\n');
    commitAt("2026-06-09T12:00:00Z");
    git(repos.repo, "checkout", "-q", "topic");
    writeFileSync(join(repos.repo, "topic.txt"), "topic\n");
    commitAt("2026-06-09T13:00:00Z");
    git(repos.repo, "checkout", "-q", "main");
    // Against its second parent, this merge adds the note
    commitAt("2026-06-10T09:00:00Z", "merge", "-q", "--no-ff", "-m", "join", "topic");
    expect((await read({ ref: "main" })).oldest?.ageMs).toBe(DAY);
  });

  it("leaves out the files that Changesets does not read, and names a damaged state of the prerelease mode", async () => {
    for (const name of ["README.md", "AGENTS.md", "CLAUDE.md", "GEMINI.md", ".draft.md"]) write(name, "No note\n");
    write("a.md", '---\n"a": patch\n---\n');
    commitAt("2026-06-01T12:00:00Z");
    expect((await readChangeNotes("HEAD", { cwd: repos.repo })).map(({ path }) => path)).toEqual([".changeset/a.md"]);
    write("pre.json", '{ "mode": ');
    commitAt("2026-06-02T12:00:00Z");
    await expect(readChangeNotes("HEAD", { cwd: repos.repo })).rejects.toThrow(/No read of \.changeset\/pre\.json/);
  });

  it("reads the notes of the top from a folder in the repository", async () => {
    write("a.md", '---\n"a": patch\n---\n');
    commitAt("2026-06-10T11:00:00Z");
    expect((await readChangeNotes("HEAD", { cwd: join(repos.repo, ".changeset") })).map(({ path }) => path)).toEqual([".changeset/a.md"]);
  });

  it("leaves out a note that a prerelease took already", async () => {
    write("used.md", '---\n"a": patch\n---\n');
    write("pre.json", JSON.stringify({ mode: "pre", tag: "next", initialVersions: {}, changesets: ["used"] }));
    commitAt("2026-06-01T12:00:00Z");
    write("next.md", '---\n"b": patch\n---\n');
    commitAt("2026-06-10T11:00:00Z");
    expect((await readChangeNotes("HEAD", { cwd: repos.repo })).map(({ path }) => path)).toEqual([".changeset/next.md"]);
  });

  it("counts the notes of a prerelease again when the prerelease mode ends, from the time when each one came", async () => {
    write("named.md", '---\n"a": patch\n---\n');
    write("moved.md", '---\n"b": patch\n---\n');
    commitAt("2026-06-01T12:00:00Z");
    mkdirSync(join(repos.repo, ".changeset", "pre"));
    git(repos.repo, "mv", ".changeset/moved.md", ".changeset/pre/moved.md");
    write("pre.json", JSON.stringify({ mode: "pre", tag: "next", initialVersions: {}, changesets: ["named"] }));
    commitAt("2026-06-05T12:00:00Z");
    expect(await readChangeNotes("HEAD", { cwd: repos.repo })).toEqual([]);
    write("pre.json", JSON.stringify({ mode: "exit", tag: "next", initialVersions: {}, changesets: ["named"] }));
    commitAt("2026-06-09T12:00:00Z");
    const addedAt = "2026-06-01T12:00:00.000Z";
    expect(await readChangeNotes("HEAD", { cwd: repos.repo })).toEqual([
      { path: ".changeset/named.md", addedAt, packages: ["a"] },
      { path: ".changeset/pre/moved.md", addedAt, packages: ["b"] },
    ]);
  });

  it("names a note that it cannot read", async () => {
    write("bad.md", "No front matter\n");
    commitAt("2026-06-01T12:00:00Z");
    await expect(readChangeNotes("HEAD", { cwd: repos.repo })).rejects.toThrow("No read of .changeset/bad.md: The change note has no front matter");
  });

  it("starts each git command in the trace of its caller, and a refused read is an error in that trace", async () => {
    write("a.md", '---\n"a": patch\n---\n');
    commitAt("2026-06-01T12:00:00Z");
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      await trace.getTracer("test").startActiveSpan("caller", async (span) => {
        await readChangeNotes("HEAD", { cwd: repos.repo });
        await expect(readChangeNotes("none", { cwd: repos.repo })).rejects.toThrow();
        span.end();
      });
      const spans = await capture.spans();
      const caller = spans.find(({ name }) => name === "caller")?.spanContext();
      const commands = spans.filter(({ name }) => /^git( |$)/.test(name));
      expect(commands.length).toBeGreaterThanOrEqual(6);
      for (const command of commands) expect([command.name, command.spanContext().traceId, command.parentSpanContext?.spanId]).toEqual([command.name, caller?.traceId, caller?.spanId]);
      expect(commands.filter(({ status }) => status.code === SpanStatusCode.ERROR)).toHaveLength(1);
    } finally {
      context.disable();
      unregister();
      await capture.shutdown();
    }
  });

  it("fails for a shallow clone, an unknown ref and an option as the ref", async () => {
    write("a.md", '---\n"a": patch\n---\n');
    commitAt("2026-06-01T12:00:00Z");
    git(repos.base, "clone", "-q", "--depth=1", `file://${repos.repo}`, "shallow");
    await expect(call(["git", "changeNotes"], { cwd: join(repos.base, "shallow") })).rejects.toThrow(/shallow.*--unshallow/);
    await expect(call(["git", "changeNotes"], { cwd: repos.repo, ref: "none" })).rejects.toThrow();
    await expect(call(["git", "changeNotes"], { cwd: repos.repo, ref: "--all" })).rejects.toThrow(/must not start with/);
  });
});
