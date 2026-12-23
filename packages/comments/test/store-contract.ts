/**
 * The contract of a store of the comments as one test suite. The memory store of the tests and each adapter get the
 * same suite. An adapter that breaks a rule of `CommentStore` fails a case.
 */

import { describe, expect, it } from "vitest";
import type { ReadMarksDoc } from "../src/records.js";
import type { CommentStore } from "../src/store.js";
import { BEDS, commentDoc } from "./comments.js";

const PATHS = { kind: "page", id: "paths" };
const FIRST = commentDoc("c0");
const REPLY = commentDoc("c1", { thread: "c0", by: "ben" });
const OTHER = commentDoc("c2");
const FAR = commentDoc("c3", { target: PATHS });
const marksOf = (reader: string, revision = 1): ReadMarksDoc => ({ kind: "comment-marks", target: BEDS, reader, threads: [{ thread: "c0", mark: { at: FIRST.at, id: "c0", n: revision } }], revision });

/** This function gives the ids of a list in one order, because a store gives the comments in any order. */
const idsOf = (list: readonly unknown[]): string[] => (list as { id: string }[]).map(({ id }) => id).sort();

/** This function adds the contract suite for the stores of a factory. */
export function describeCommentStoreContract(name: string, create: () => CommentStore | Promise<CommentStore>): void {
  const filled = async (): Promise<CommentStore> => {
    const store = await create();
    for (const doc of [FIRST, REPLY, OTHER, FAR]) expect(await store.commit({ doc, before: null })).toBe(true);
    return store;
  };

  describe(`the contract of a store of the comments: ${name}`, () => {
    it("gives nothing when it is empty", async () => {
      const store = await create();
      expect(await store.comments(BEDS)).toEqual([]);
      expect(await store.comment(BEDS, "c0")).toBeUndefined();
      expect(await store.marks(BEDS, "ana")).toBeUndefined();
    });

    it("gives the comments of one target, and at least the comments of the thread", async () => {
      const store = await filled();
      expect(idsOf(await store.comments(BEDS))).toEqual(["c0", "c1", "c2"]);
      expect(idsOf(await store.comments(PATHS))).toEqual(["c3"]);
      expect(idsOf(await store.comments(BEDS, "c0"))).toEqual(expect.arrayContaining(["c0", "c1"]));
      expect(idsOf(await store.comments({ kind: "row", id: "beds" }))).toEqual([]);
    });

    it("gives a comment by its id on its target only, with each field", async () => {
      const store = await filled();
      expect(await store.comment(BEDS, "c1")).toEqual(REPLY);
      expect(await store.comment(PATHS, "c1")).toBeUndefined();
    });

    it("writes a comment only over the revision that the caller read", async () => {
      const store = await filled();
      const next = { ...FIRST, text: "Two", revision: 2 };
      expect(await store.commit({ doc: next, before: null })).toBe(false);
      expect(await store.commit({ doc: next, before: 2 })).toBe(false);
      expect(await store.comment(BEDS, "c0")).toEqual(FIRST);
      expect(await store.commit({ doc: next, before: 1 })).toBe(true);
      expect(await store.comment(BEDS, "c0")).toEqual(next);
      expect(await store.commit({ doc: { ...commentDoc("c9"), revision: 2 }, before: 1 })).toBe(false);
      expect(await store.comment(BEDS, "c9")).toBeUndefined();
    });

    it("keeps the id of a comment unique over all targets", async () => {
      const store = await filled();
      expect(await store.commit({ doc: commentDoc("c0", { target: PATHS }), before: null })).toBe(false);
    });

    it("lets one of two writes over the same revision write", async () => {
      const store = await filled();
      const write = (text: string) => store.commit({ doc: { ...FIRST, text, revision: 2 }, before: 1 });
      const done = await Promise.all([write("A"), write("B")]);
      expect([...done].sort()).toEqual([false, true]);
      expect(await store.comment(BEDS, "c0")).toMatchObject({ text: done[0] ? "A" : "B" });
    });

    it("keeps one record of read marks for each reader, and no mark in the comments", async () => {
      const store = await filled();
      expect(await store.commit({ doc: marksOf("ana"), before: null })).toBe(true);
      expect(await store.commit({ doc: marksOf("ben"), before: null })).toBe(true);
      expect(await store.commit({ doc: marksOf("ana", 2), before: null })).toBe(false);
      expect(await store.commit({ doc: marksOf("ana", 2), before: 1 })).toBe(true);
      expect(await store.marks(BEDS, "ana")).toEqual(marksOf("ana", 2));
      expect(await store.marks(BEDS, "ben")).toEqual(marksOf("ben"));
      expect(await store.marks(PATHS, "ana")).toBeUndefined();
      expect(idsOf(await store.comments(BEDS))).toEqual(["c0", "c1", "c2"]);
    });
  });
}
