// The context of a question: the words of its page, and the limits that the procedure holds for each field that a page can send.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { PAT } from "../test/sample-app.js";
import { all, sampleHost } from "../test/sample-host.js";
import { SEEN_MAX, seenPage, type CopilotSeen } from "./context.js";

const { call, say, sessions } = sampleHost();

describe("the context of a question", () => {
  it("tells the page by its title, or by its path with no query and no hash", () => {
    expect(seenPage({ page: "/plans/?view=all#one", title: "Plans" })).toBe("Plans");
    expect(seenPage({ page: "/plans/?view=all#one" })).toBe("/plans/");
    expect(seenPage({ page: "/plans/#one?two\nthree" })).toBe("/plans/");
    fc.assert(
      fc.property(fc.string({ unit: "binary" }), (rest) => {
        expect(seenPage({ page: `/plans/?${rest}` })).toBe("/plans/");
        expect(seenPage({ page: `/plans/#${rest}` })).toBe("/plans/");
      }),
      { seed: 71, numRuns: 200 },
    );
  });

  it("goes to the model for each context at its limits", async () => {
    const context: CopilotSeen = { page: "/plans/", title: "t".repeat(SEEN_MAX.title), record: { kind: "note", id: "i".repeat(SEEN_MAX.id) }, selection: "s".repeat(SEEN_MAX.selection) };
    await all(await say({ text: "What is this?", context }, PAT));
    for (const part of [context.title!, context.record!.id, context.selection!]) expect(sessions.at(-1)!.asked.at(-1)).toContain(part);
  });

  it.each<[string, Record<string, unknown>]>([
    ["a title over the limit", { page: "/plans/", title: "t".repeat(SEEN_MAX.title + 1) }],
    ["an id of a record over the limit", { page: "/plans/", record: { kind: "note", id: "i".repeat(SEEN_MAX.id + 1) } }],
    ["a selection over the limit", { page: "/plans/", selection: "s".repeat(SEEN_MAX.selection + 1) }],
    ["a page of another host", { page: "//example.test/" }],
    ["a field that is not known", { page: "/plans/", more: 1 }],
  ])("is refused for %s, before the model gets it", async (_name, context) => {
    const before = sessions.flatMap((session) => session.asked).length;
    await expect(call("copilot.say", { text: "What is this?", context }, PAT)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(sessions.flatMap((session) => session.asked)).toHaveLength(before);
  });
});
