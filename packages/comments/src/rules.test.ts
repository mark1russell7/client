/** The rules of comments and threads: cases by hand, and seeded properties of the order, the reactions and the read marks. */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { commentDoc } from "../test/comments.js";
import { COMMENT_REACTIONS_MAX, COMMENT_VERSIONS_MAX, type CommentDoc, type ReadMark, type ReadMarksDoc } from "./records.js";
import { commentOrder, editionOf, historyFull, laterMark, markAt, mentionsIn, reactionsFull, threadComments, threadsOf, timeAfter, unreadOf, withEnd, withMarks, withReaction, withText } from "./rules.js";

const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`comments rules: ${name}`), numRuns: 200 });
const at = (minute: number): string => new Date(Date.UTC(2026, 11, 1, 10, minute)).toISOString();

/** A thread with a comment of each writer, one minute apart. The ids are `c0`, `c1` and so on. */
const threadBy = (...writers: readonly string[]) =>
  threadsOf(writers.map((by, index) => commentDoc(`c${index}`, { by, at: at(index), ...(index === 0 ? {} : { thread: "c0" }) })))[0]!;

const PEOPLE = ["ana", "ben", "cleo"] as const;
const mark: fc.Arbitrary<ReadMark> = fc.record({ at: fc.integer({ min: 0, max: 5 }).map(at), id: fc.constantFrom("c0", "c1", "c2"), n: fc.integer({ min: 1, max: 5 }) });
const NO_MARKS: ReadMarksDoc = { kind: "comment-marks", target: { kind: "page", id: "beds" }, reader: "ana", threads: [], revision: 0 };

describe("the threads", () => {
  it("puts each reply in its thread, the oldest first, and leaves out a reply with no first comment", () => {
    const docs = [
      commentDoc("late", { at: at(5) }),
      commentDoc("r2", { thread: "early", at: at(4) }),
      commentDoc("early", { at: at(1) }),
      commentDoc("lost", { thread: "nothing", at: at(2) }),
      commentDoc("r1", { thread: "early", at: at(3) }),
    ];
    expect(threadsOf(docs).map((thread) => threadComments(thread).map(({ id }) => id))).toEqual([["early", "r1", "r2"], ["late"]]);
  });

  it("gives the same threads for each order of the stored comments", () => {
    const docs = fc.uniqueArray(fc.record({ id: fc.integer({ min: 0, max: 20 }), minute: fc.integer({ min: 0, max: 3 }), reply: fc.boolean() }), { selector: ({ id }) => id, maxLength: 12 });
    fc.assert(
      fc.property(docs.chain((list) => fc.tuple(fc.constant(list), fc.shuffledSubarray(list, { minLength: list.length }))), ([list, shuffled]) => {
        const threads = (items: typeof list) => threadsOf(items.map(({ id, minute, reply }) => commentDoc(`c${id}`, { at: at(minute), ...(reply ? { thread: "c0" } : {}) })));
        expect(threads(shuffled)).toEqual(threads(list));
      }),
      params("order"),
    );
  });

  it("orders two comments of the same time by their ids", () => {
    expect(commentOrder({ at: at(1), id: "a" }, { at: at(1), id: "b" })).toBeLessThan(0);
    expect(commentOrder({ at: at(2), id: "a" }, { at: at(1), id: "b" })).toBeGreaterThan(0);
  });

  it("gives a reply a time after the last comment, also when the clock is behind", () => {
    expect(timeAfter(new Date(at(5)), at(1))).toBe(at(5));
    expect(timeAfter(new Date(at(1)), at(1))).toBe("2026-12-01T10:01:00.001Z");
    expect(timeAfter(new Date(at(0)), at(5))).toBe("2026-12-01T10:05:00.001Z");
  });
});

describe("the changes of a comment", () => {
  it("keeps each earlier text with the time of its write", () => {
    const first = commentDoc("c0", { mentions: ["ben"] });
    const second = withText(first, "Two", [], at(1));
    const third = withText(second, "Three", ["cleo"], at(2));
    expect(second).not.toHaveProperty("mentions");
    expect(third).toMatchObject({ text: "Three", mentions: ["cleo"], editedAt: at(2), revision: 3 });
    expect(third.versions).toEqual([{ text: "The text of c0", at: first.at }, { text: "Two", at: at(1) }]);
    expect([first, second, third].map(editionOf)).toEqual([1, 2, 3]);
    expect(withText(third, "Three", [], at(3))).toBe(third);
  });

  it("tells when the history is full", () => {
    const versions = (count: number) => Array.from({ length: count }, () => ({ text: "x", at: at(0) }));
    expect(historyFull(commentDoc("c0", { versions: versions(COMMENT_VERSIONS_MAX - 1) }))).toBe(false);
    expect(historyFull(commentDoc("c0", { versions: versions(COMMENT_VERSIONS_MAX) }))).toBe(true);
  });

  it("keeps the first end of a thread, and takes the end away when it opens", () => {
    const open = commentDoc("c0");
    const ended = withEnd(open, true, "ben", at(1));
    expect(ended).toEqual({ ...open, resolved: { by: "ben", at: at(1) }, revision: 2 });
    expect(withEnd(ended, true, "ana", at(2))).toBe(ended);
    expect(withEnd(ended, false, "ana", at(2))).toEqual({ ...open, revision: 3 });
    expect(withEnd(open, false, "ana", at(2))).toBe(open);
  });

  it("holds the last state of each person and reaction, with no double person and no empty reaction", () => {
    const step = fc.record({ reaction: fc.constantFrom("+1", "eyes"), by: fc.constantFrom(...PEOPLE), on: fc.boolean() });
    fc.assert(
      fc.property(fc.array(step, { maxLength: 15 }), (steps) => {
        let doc: CommentDoc = commentDoc("c0");
        const model = new Set<string>();
        for (const { reaction, by, on } of steps) {
          const known = model.has(`${reaction} ${by}`);
          const next = withReaction(doc, reaction, by, on);
          expect(next === doc).toBe(known === on);
          expect(next.revision).toBe(doc.revision + (known === on ? 0 : 1));
          if (on) model.add(`${reaction} ${by}`);
          else model.delete(`${reaction} ${by}`);
          doc = next;
        }
        const given = (doc.reactions ?? []).flatMap(({ reaction, by }) => by.map((person) => `${reaction} ${person}`));
        expect(given.sort()).toEqual([...model].sort());
        expect((doc.reactions ?? []).every(({ by }) => by.length > 0)).toBe(true);
        expect("reactions" in doc).toBe(model.size > 0);
      }),
      params("reactions"),
    );
  });

  it("has room for a known reaction only when the comment is full of reactions", () => {
    const reactions = Array.from({ length: COMMENT_REACTIONS_MAX }, (_, index) => ({ reaction: `r${index}`, by: ["ana"] }));
    expect(reactionsFull(commentDoc("c0", { reactions }), "new")).toBe(true);
    expect(reactionsFull(commentDoc("c0", { reactions }), "r3")).toBe(false);
    expect(reactionsFull(commentDoc("c0", { reactions: reactions.slice(1) }), "new")).toBe(false);
    expect(reactionsFull(commentDoc("c0"), "new")).toBe(false);
  });
});

describe("the mentions", () => {
  it.each([
    ["Ask @ben and @cleo", ["ben", "cleo"]],
    ["@cleo, then @ben. And @cleo again", ["cleo", "ben"]],
    ["(@Ben)", ["ben"]],
    ["Is it ready, @ben-", ["ben"]],
    ["Write to ana@ben or @nobody", []],
    ["@benjamin is a different name", []],
    ["the package @ben/tools", []],
    ["a path /@ben", []],
    ["@@ben", []],
  ])("finds the persons of %j", (text, persons) => {
    expect(mentionsIn(text, PEOPLE)).toEqual(persons);
  });
});

describe("the read marks", () => {
  it("counts the comments of other persons after the last own comment", () => {
    expect(unreadOf(threadBy("ana"), "ana", undefined)).toBe(0);
    expect(unreadOf(threadBy("ben", "ben"), "ana", undefined)).toBe(2);
    expect(unreadOf(threadBy("ben", "ana", "ben", "cleo"), "ana", undefined)).toBe(2);
    expect(unreadOf(threadBy("ben", "ana"), "ana", undefined)).toBe(0);
  });

  it("counts from the mark, and also a comment that came in before the mark later", () => {
    const thread = threadBy("ben", "ben", "ben", "ben");
    expect(unreadOf(thread, "ana", markAt(thread, "c2", 3))).toBe(1);
    // The reader saw two comments up to c2. The third one came in from a different host
    expect(unreadOf(thread, "ana", markAt(thread, "c2", 2))).toBe(2);
    expect(unreadOf(thread, "ana", markAt(thread, "c3", 4))).toBe(0);
  });

  it("keeps the count of a mark in the range of its comments, and gives no mark for an unknown comment", () => {
    const thread = threadBy("ben", "ben");
    expect(markAt(thread, "c0", 9)).toEqual({ at: at(0), id: "c0", n: 1 });
    expect(markAt(thread, "c1", 0)).toEqual({ at: at(1), id: "c1", n: 1 });
    expect(markAt(thread, "c9", 1)).toBeUndefined();
  });

  it("merges marks in any order to the same mark (commutative, associative, idempotent)", () => {
    fc.assert(
      fc.property(mark, mark, mark, (a, b, c) => {
        expect(laterMark(a, b)).toEqual(laterMark(b, a));
        expect(laterMark(laterMark(a, b), c)).toEqual(laterMark(a, laterMark(b, c)));
        expect(laterMark(a, a)).toEqual(a);
      }),
      params("marks"),
    );
  });

  it("gives the same threads for each order of the marks, and the same record when no mark is later", () => {
    const added = fc.array(fc.record({ thread: fc.constantFrom("t1", "t2"), mark }), { maxLength: 8 });
    fc.assert(
      fc.property(added.chain((list) => fc.tuple(fc.constant(list), fc.shuffledSubarray(list, { minLength: list.length }))), ([list, shuffled]) => {
        const doc = withMarks(NO_MARKS, list);
        expect(withMarks(NO_MARKS, shuffled).threads).toEqual(doc.threads);
        expect(withMarks(doc, shuffled)).toBe(doc);
        expect(doc.revision).toBe(list.length === 0 ? 0 : 1);
      }),
      params("marks of a reader"),
    );
  });
});
