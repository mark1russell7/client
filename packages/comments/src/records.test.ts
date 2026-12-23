/** The forms of the records: the check of a stored record, the text of a comment, and the fields of a target. */

import { describe, expect, it } from "vitest";
import { BEDS, commentDoc } from "../test/comments.js";
import { commentOf, CommentRecordError, commentText, marksOf, POINTER_SCHEMA, REACTION_SCHEMA, TARGET_SCHEMA } from "./records.js";

const SECRET = "secret-7f3a91";

describe("a stored comment", () => {
  it("passes with all its fields", () => {
    const doc = commentDoc("c0", {
      target: { ...BEDS, pointer: "/rows/2" },
      targetVersion: 3,
      mentions: ["ben"],
      versions: [{ text: "One", at: "2026-12-01T09:00:00.000Z" }],
      editedAt: "2026-12-01T11:00:00.000Z",
      reactions: [{ reaction: "👍", by: ["ben"] }],
      resolved: { by: "ben", at: "2026-12-01T12:00:00.000Z" },
    });
    expect(commentOf(doc, BEDS)).toEqual(doc);
  });

  it.each([
    ["a bad time", { ...commentDoc("c0"), at: SECRET }, "/at"],
    ["no revision", { ...commentDoc("c0"), revision: undefined }, "/revision"],
    ["a bad id", { ...commentDoc("c0"), id: `../${SECRET}` }, "/id"],
    ["a value that is no record", SECRET, "/"],
  ])("fails for %s, with the pointer and no content", (_name, data, pointer) => {
    const read = () => commentOf(data, BEDS);
    expect(read).toThrow(CommentRecordError);
    expect(read).toThrow(pointer);
    expect(read).not.toThrow(SECRET);
  });

  it("fails when it is the comment of a different target", () => {
    expect(() => commentOf(commentDoc("c0"), { kind: "page", id: "paths" })).toThrow("a different target");
  });
});

describe("the stored read marks", () => {
  const doc = { kind: "comment-marks", target: BEDS, reader: "ana", threads: [{ thread: "c0", mark: { at: "2026-12-01T10:00:00.000Z", id: "c0", n: 1 } }], revision: 2 };

  it("pass for their reader and target only", () => {
    expect(marksOf(doc, BEDS, "ana")).toEqual(doc);
    expect(() => marksOf(doc, BEDS, "ben")).toThrow(CommentRecordError);
    expect(() => marksOf(doc, { kind: "page", id: "paths" }, "ana")).toThrow(CommentRecordError);
    expect(() => marksOf({ ...doc, threads: [{ thread: "c0" }] }, BEDS, "ana")).toThrow("/threads/0/mark");
  });
});

describe("the text of a comment", () => {
  it("has one form of a new line, no tab and no space at its ends", () => {
    expect(commentText("  One\r\nTwo\rThree\tfour \n")).toEqual({ ok: true, text: "One\nTwo\nThree  four" });
  });

  it.each([
    ["", "empty"],
    [" \n\t", "empty"],
    ["123456", "6 characters, more than the limit of 5"],
    ["a\u0000b", "control character"],
    ["\ud83d", "broken character"],
  ])("refuses %j", (value, words) => {
    expect(commentText(value, 5)).toMatchObject({ ok: false, words: expect.stringContaining(words) });
  });
});

describe("the fields of a target", () => {
  it.each(["", "/", "/a/0", "/a~1b/~0c"])("accepts the pointer %j", (pointer) => {
    expect(POINTER_SCHEMA.safeParse(pointer).success).toBe(true);
  });

  it.each(["a", "/a~2", "/a\nb"])("refuses the pointer %j", (pointer) => {
    expect(POINTER_SCHEMA.safeParse(pointer).success).toBe(false);
  });

  it("refuses a kind with a space, an id with a new line and an unknown field", () => {
    expect(TARGET_SCHEMA.safeParse({ kind: "table.row", id: "orders/7" }).success).toBe(true);
    expect(TARGET_SCHEMA.safeParse({ kind: "a page", id: "x" }).success).toBe(false);
    expect(TARGET_SCHEMA.safeParse({ kind: "page", id: "x\ny" }).success).toBe(false);
    expect(TARGET_SCHEMA.safeParse({ kind: "page", id: "x", app: "y" }).success).toBe(false);
  });

  it("accepts an emoji with joiners as a reaction, and no text with a space", () => {
    expect(REACTION_SCHEMA.safeParse("👩🏽‍🌾").success).toBe(true);
    expect(REACTION_SCHEMA.safeParse("well done").success).toBe(false);
  });
});
