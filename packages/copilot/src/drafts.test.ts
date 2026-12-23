// The title of a draft comes from the text of a model, so its length and its characters have no limit before this code.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { COPILOT_TITLE_MAX, draftOf } from "./drafts.js";

/** The title by its rule in one expression. It is slow on a long run of spaces, so it gets only short lines here. */
const titleByRule = (line: string): string => line.replace(/^[#*\s]+|[*\s]+$/g, "");

describe("the title of a draft", () => {
  it("has no mark of a heading or of bold text at its ends, for each short line", () => {
    fc.assert(
      fc.property(fc.string({ unit: fc.constantFrom("#", "*", " ", "\t", "\u00A0", "a", "é"), maxLength: 24 }), (line) => {
        const title = titleByRule(line.trim());
        expect(draftOf(line)?.title).toBe(title === "" ? undefined : title);
      }),
    );
  });

  it("keeps the marks between its words", () => {
    expect(draftOf("## **Fix the # 3 * 4 sum** \nThe text.")).toEqual({ title: "Fix the # 3 * 4 sum", text: "The text." });
  });

  // The expression above needs a time that grows with the square of the run, so it passes the time limit of the test here.
  it("comes in linear time from a line with a long run of tabs", () => {
    expect(draftOf(`a${"\t".repeat(400_000)}b`)?.title).toBe(`a${"\t".repeat(COPILOT_TITLE_MAX - 1)}`);
  });
});
