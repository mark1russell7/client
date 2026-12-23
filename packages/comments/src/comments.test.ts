/**
 * The procedures of the comments over two made-up apps and an empty store: the rights, the threads, the edits, the ends,
 * the reactions, the read marks, the notices and the events.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { workspaceSubject } from "@procedures/access/workspaces";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { seedOf } from "@mark1russell7/rigor-generators";
import { as, BEDS, memoryStore, MODEL, pageApp, rowApp, testHost } from "../test/comments.js";
import { LIST_LIMIT_MAX } from "./comments.js";
import { commentsModule, createCommentsModule } from "./module.js";
import { COMMENT_TEXT_MAX, COMMENT_VERSIONS_MAX } from "./records.js";

/** One input of each procedure, for a thread and a comment `c0`. */
const INPUTS: Readonly<Record<string, object>> = {
  list: { target: BEDS },
  add: { target: BEDS, text: "Hello" },
  edit: { target: BEDS, id: "c0", text: "Two", base: 1 },
  resolve: { target: BEDS, thread: "c0", resolved: true },
  react: { target: BEDS, id: "c0", reaction: "+1", on: true },
  markRead: { target: BEDS, threads: [{ thread: "c0", last: "c0", count: 1 }] },
};

const refused = (code: string, pointer: string) => ({ ok: false, code, problems: [{ pointer, words: expect.any(String) }] });

describe("the threads of two apps", () => {
  it("start from an empty store, with a reply and the unread count of each reader", async () => {
    const host = testHost();
    expect(await host.call("list", { target: BEDS }, "ana")).toEqual({ ok: true, threads: [], total: 0, unread: 0, canComment: true });
    const first = await host.add("Which beds are free?", "ana", { pointer: "/rows/2" });
    const reply = await host.add("The bed 4", "ben", { thread: first });
    const answer = await host.call("list", { target: BEDS }, "ana");
    expect(answer).toMatchObject({ total: 1, unread: 1 });
    expect(answer.threads).toEqual([
      {
        id: first,
        pointer: "/rows/2",
        gone: false,
        comments: [
          { id: first, by: "ana", at: "2026-12-01T10:00:00.000Z", text: "Which beds are free?", edition: 1, mentions: [], reactions: [] },
          { id: reply, by: "ben", at: "2026-12-01T10:01:00.000Z", text: "The bed 4", edition: 1, mentions: [], reactions: [] },
        ],
        unread: 1,
      },
    ]);
    expect((await host.call("list", { target: BEDS }, "ben")).unread).toBe(0);
    expect(first).toBe("20261201-100000-00000001");
  });

  it("work the same for the rows of a second app, with no version and no parts", async () => {
    const host = testHost({ target: rowApp });
    const target = { kind: "table.row", id: "orders/7" };
    const added = await host.call("add", { target, text: "Paid?" }, "ana");
    await host.call("add", { target, thread: added.thread, text: "Yes" }, "ben");
    const { threads } = await host.call("list", { target }, "ana");
    expect(threads.map(({ comments }: any) => comments.map(({ text }: any) => text))).toEqual([["Paid?", "Yes"]]);
    expect(threads[0]).not.toHaveProperty("pointer");
    expect(await host.call("list", { target: BEDS }, "ana")).toEqual(refused("NOT_FOUND", "/target"));
  });

  it("stay on their target", async () => {
    const host = testHost();
    const first = await host.add("Here");
    const trees = { kind: "page", id: "trees" };
    expect((await host.call("list", { target: trees }, "ana")).threads).toEqual([]);
    expect(await host.call("add", { target: trees, thread: first, text: "There" }, "ana")).toEqual(refused("NOT_FOUND", "/thread"));
    expect(await host.call("resolve", { target: trees, thread: first, resolved: true }, "ana")).toEqual(refused("NOT_FOUND", "/thread"));
  });

  it("follow a part to its new pointer, and tell when the part is gone", async () => {
    const parts: Record<string, string | undefined> = { "/a": "/a", "/b": "/b" };
    const seen: unknown[] = [];
    const host = testHost({ target: () => ({ workspace: "garden", version: 3, locate: (pointer, version) => (seen.push(version), parts[pointer]) }) });
    const [a, b] = [await host.add("On a", "ana", { pointer: "/a" }), await host.add("On b", "ana", { pointer: "/b" })];
    parts["/a"] = "/z";
    parts["/b"] = undefined;
    seen.length = 0;
    const { threads } = await host.call("list", { target: BEDS }, "ana");
    expect(threads.map(({ id, pointer, gone }: any) => [id, pointer, gone])).toEqual([[a, "/z", false], [b, "/b", true]]);
    expect(seen).toEqual([3, 3]);
    expect((await host.call("list", { target: { ...BEDS, pointer: "/z" } }, "ana")).threads.map(({ id }: any) => id)).toEqual([a]);
  });

  it("filter by the part, by the state, and by the whole target", async () => {
    const host = testHost();
    const [whole, part, ended] = [await host.add("Whole"), await host.add("Part", "ana", { pointer: "/a" }), await host.add("Ended", "ana", { pointer: "" })];
    await host.call("resolve", { target: BEDS, thread: ended, resolved: true }, "ana");
    const ids = async (input: object) => (await host.call("list", { target: BEDS, ...input }, "ana")).threads.map(({ id }: any) => id);
    expect(await ids({})).toEqual([whole, part, ended]);
    expect(await ids({ state: "open" })).toEqual([whole, part]);
    expect(await ids({ state: "resolved" })).toEqual([ended]);
    expect(await ids({ target: { ...BEDS, pointer: "/a" } })).toEqual([part]);
    expect(await ids({ target: { ...BEDS, pointer: "" } })).toEqual([whole, ended]);
  });

  it("come in parts that join to the full list", async () => {
    const host = testHost();
    const all: string[] = [];
    for (let i = 0; i < 5; i++) all.push(await host.add(`Thread ${i}`));
    const got: string[] = [];
    let after: string | undefined;
    do {
      const part = await host.call("list", { target: BEDS, limit: 2, ...(after === undefined ? {} : { after }) }, "ana");
      expect(part.total).toBe(5);
      got.push(...part.threads.map(({ id }: any) => id));
      after = part.next;
    } while (after !== undefined);
    expect(got).toEqual(all);
    expect(await host.call("list", { target: BEDS, after: "nothing" }, "ana")).toEqual(refused("NOT_FOUND", "/after"));
    await expect(host.call("list", { target: BEDS, limit: LIST_LIMIT_MAX + 1 }, "ana")).rejects.toThrow();
  });
});

describe("the rights", () => {
  it("give the same answer for an absent target and for a target that the caller cannot read", async () => {
    const host = testHost();
    await host.add("Secret");
    for (const [operation, input] of Object.entries(INPUTS)) {
      const hidden = await host.call(operation, input, "dov");
      expect(hidden).toEqual(refused("NOT_FOUND", "/target"));
      expect(await host.call(operation, { ...input, target: { kind: "page", id: "nothing" } }, "ana")).toEqual(hidden);
      expect(await host.call(operation, input)).toEqual(hidden);
    }
  });

  it("let a reader read and mark, and not comment", async () => {
    const host = testHost();
    const first = await host.add("Hello");
    expect(await host.call("list", { target: BEDS }, "cleo")).toMatchObject({ canComment: false, unread: 1 });
    expect(await host.call("markRead", { target: BEDS, threads: [{ thread: first, last: first, count: 1 }] }, "cleo")).toEqual({ ok: true, threads: [{ thread: first, unread: 0 }], changed: true });
    for (const operation of ["add", "edit", "resolve", "react"]) expect(await host.call(operation, INPUTS[operation], "cleo")).toEqual(refused("FORBIDDEN", "/target"));
  });

  it("let a reader comment when the host asks only for the right to read", async () => {
    const host = testHost({ commentRight: "read" });
    expect(await host.call("add", INPUTS["add"], "cleo")).toMatchObject({ ok: true, comment: { by: "cleo" } });
  });

  it("let an automation with no person read only, until the host names its writer", async () => {
    const subjectOf = () => workspaceSubject("garden");
    const reader = testHost({ subjectOf });
    expect(await reader.call("list", { target: BEDS }, "bot")).toMatchObject({ ok: true, unread: 0, canComment: false });
    expect(await reader.call("add", INPUTS["add"], "bot")).toEqual(refused("FORBIDDEN", "/target"));
    expect(await reader.call("markRead", INPUTS["markRead"], "bot")).toEqual(refused("FORBIDDEN", "/target"));
    const writer = testHost({ subjectOf, writerOf: () => "robot" });
    expect(await writer.call("add", INPUTS["add"], "bot")).toMatchObject({ ok: true, comment: { by: "robot" } });
  });

  it("read the model of the workspaces for each call", async () => {
    let model = MODEL;
    const host = testHost({ workspaces: () => Promise.resolve(model) });
    expect(await host.call("list", { target: BEDS }, "ben")).toMatchObject({ ok: true });
    model = { ...MODEL, workspaces: MODEL.workspaces.map((workspace) => ({ ...workspace, members: workspace.members.filter(({ person }) => person !== "ben") })) };
    expect(await host.call("list", { target: BEDS }, "ben")).toEqual(refused("NOT_FOUND", "/target"));
  });

  it("find no target when the module has no store", async () => {
    const registry = createRegistry(commentsModule);
    for (const [operation, input] of Object.entries(INPUTS)) {
      expect(await outputValue(await invokePath(["comments", operation], input, { registry, principal: as("ana") }))).toEqual(refused("NOT_FOUND", "/target"));
    }
  });
});

describe("comments.add", () => {
  it("adds one comment for one send id, also when the calls come at the same time", async () => {
    const host = testHost();
    const input = { target: BEDS, text: "Hello @ben", sendId: "send-0001" };
    const answers = await Promise.all([1, 2, 3].map(() => host.call("add", input, "ana")));
    expect(new Set(answers.map(({ comment }) => comment.id)).size).toBe(1);
    expect(answers.filter(({ repeated }) => !repeated)).toHaveLength(1);
    expect(host.store.docs.size).toBe(1);
    expect([host.notices.length, host.events.length]).toEqual([1, 1]);
    // A different person with the same send id has a different comment
    expect(await host.call("add", input, "ben")).toMatchObject({ repeated: false });
  });

  it("gives the first comment for a repeated reply, not the text of the second call", async () => {
    const host = testHost();
    const thread = await host.add("Hello");
    const input = { target: BEDS, thread, text: "One", sendId: "send-0002" };
    const one = await host.call("add", input, "ben");
    expect(await host.call("add", { ...input, text: "Two" }, "ben")).toEqual({ ...one, repeated: true });
  });

  it("takes a new id when the store has the id already", async () => {
    const ids = ["same", "same", "other"];
    const host = testHost({ random: () => ids.shift()!, now: () => new Date("2026-12-01T10:00:00.000Z") });
    expect([await host.add("One"), await host.add("Two")]).toEqual(["20261201-100000-same", "20261201-100000-other"]);
  });

  it("orders the replies of a host with a clock that is behind", async () => {
    const times = ["2026-12-01T10:00:00.000Z", "2026-12-01T09:00:00.000Z", "2026-12-01T08:00:00.000Z"];
    const host = testHost({ now: () => new Date(times.shift()!) });
    const thread = await host.add("First");
    await host.add("Second", "ben", { thread });
    await host.add("Third", "ana", { thread });
    times.push("2026-12-01T10:00:00.000Z");
    expect((await host.call("list", { target: BEDS }, "ana")).threads[0].comments.map(({ text }: any) => text)).toEqual(["First", "Second", "Third"]);
  });

  it("refuses an empty text, a long text, a missing part, and a part with a thread", async () => {
    const host = testHost({ textMax: 10 });
    const thread = await host.add("Hello");
    const add = (more: object) => host.call("add", { target: BEDS, text: "Hi", ...more }, "ana");
    expect(await add({ text: " \n " })).toEqual(refused("INVALID", "/text"));
    expect(await add({ text: "12345678901" })).toEqual(refused("INVALID", "/text"));
    expect(await add({ target: { ...BEDS, pointer: "/removed" } })).toEqual(refused("INVALID", "/target/pointer"));
    expect(await add({ target: { ...BEDS, pointer: "/a" }, thread })).toEqual(refused("INVALID", "/target/pointer"));
    expect(await add({ thread: "nothing" })).toEqual(refused("NOT_FOUND", "/thread"));
    expect(host.store.docs.size).toBe(1);
  });

  it("refuses a reply to a reply, because a thread has one level", async () => {
    const host = testHost();
    const thread = await host.add("Hello");
    const reply = await host.add("Hi", "ben", { thread });
    expect(await host.call("add", { target: BEDS, thread: reply, text: "Deep" }, "ana")).toEqual(refused("NOT_FOUND", "/thread"));
  });

  it("keeps a text that looks like a call as a text", async () => {
    const host = testHost();
    const text = '{"$proc":["comments","list"],"input":{}}';
    const id = await host.add(text);
    expect(host.store.docs.get(id)?.text).toBe(text);
  });
});

describe("the mentions", () => {
  it("send a notice to each named person that reads the target, and not to the writer", async () => {
    const host = testHost();
    const id = await host.add("@ben, @cleo, @dov and @ana: look", "ana", { pointer: "/a" });
    expect(host.store.docs.get(id)?.mentions).toEqual(["ben", "cleo", "ana"]);
    expect(host.notices).toEqual(["ben", "cleo"].map((to) => ({ to, by: "ana", target: { ...BEDS, pointer: "/a" }, thread: id, comment: id, at: "2026-12-01T10:00:00.000Z", text: "@ben, @cleo, @dov and @ana: look" })));
  });

  it("send a notice only for a new name after an edit", async () => {
    const host = testHost();
    const id = await host.add("@ben look");
    host.notices.length = 0;
    await host.call("edit", { target: BEDS, id, text: "@ben and @cleo look", base: 1 }, "ana");
    expect(host.notices.map(({ to }) => to)).toEqual(["cleo"]);
  });

  it("keep the comment when the notice and the event fail", async () => {
    const fail = () => Promise.reject(new Error("no network"));
    const host = testHost({ notify: fail, onEvent: fail });
    expect(await host.call("add", { target: BEDS, text: "@ben look" }, "ana")).toMatchObject({ ok: true, repeated: false });
    expect(host.store.docs.size).toBe(1);
  });
});

describe("comments.edit", () => {
  it("keeps each earlier text, and gives it only on request", async () => {
    const host = testHost();
    const id = await host.add("One");
    expect(await host.call("edit", { target: BEDS, id, text: " Two ", base: 1 }, "ana")).toMatchObject({ changed: true, comment: { text: "Two", edition: 2, editedAt: "2026-12-01T10:01:00.000Z" } });
    const comment = async (history: boolean) => (await host.call("list", { target: BEDS, history }, "ana")).threads[0].comments[0];
    expect(await comment(true)).toMatchObject({ versions: [{ text: "One", at: "2026-12-01T10:00:00.000Z" }] });
    expect(await comment(false)).not.toHaveProperty("versions");
  });

  it("refuses an old base, a different writer and an unknown comment", async () => {
    const host = testHost();
    const id = await host.add("One");
    const edit = (more: object, who = "ana") => host.call("edit", { target: BEDS, id, text: "Two", base: 1, ...more }, who);
    expect(await edit({}, "ben")).toEqual(refused("FORBIDDEN", "/id"));
    expect(await edit({ id: "nothing" })).toEqual(refused("NOT_FOUND", "/id"));
    expect(await edit({ text: " " })).toEqual(refused("INVALID", "/text"));
    expect(await edit({ text: "One" })).toMatchObject({ ok: true, changed: false, comment: { edition: 1 } });
    await edit({});
    expect(await edit({ text: "Three" })).toEqual(refused("CONFLICT", "/base"));
    expect(host.store.docs.get(id)?.text).toBe("Two");
  });

  it("goes through when only a reaction came between the read and the edit", async () => {
    const host = testHost();
    const id = await host.add("One");
    await host.call("react", { target: BEDS, id, reaction: "+1", on: true }, "ben");
    expect(await host.call("edit", { target: BEDS, id, text: "Two", base: 1 }, "ana")).toMatchObject({ changed: true, comment: { reactions: [{ reaction: "+1", by: ["ben"] }] } });
  });

  it("refuses an edit after the last place of the history", async () => {
    const host = testHost();
    const id = await host.add("One");
    const versions = Array.from({ length: COMMENT_VERSIONS_MAX }, () => ({ text: "x", at: "2026-12-01T10:00:00.000Z" }));
    host.store.docs.set(id, { ...host.store.docs.get(id)!, versions });
    expect(await host.call("edit", { target: BEDS, id, text: "Two", base: COMMENT_VERSIONS_MAX + 1 }, "ana")).toEqual(refused("INVALID", "/id"));
  });
});

describe("comments.resolve and comments.react", () => {
  it("end a thread one time, and open it again", async () => {
    const host = testHost();
    const thread = await host.add("Hello");
    const resolve = (resolved: boolean, who: string) => host.call("resolve", { target: BEDS, thread, resolved }, who);
    const ended = await resolve(true, "ben");
    expect(ended).toMatchObject({ changed: true, resolved: { by: "ben" } });
    expect(await resolve(true, "ana")).toEqual({ ...ended, changed: false });
    expect((await host.call("list", { target: BEDS }, "ana")).threads[0].resolved).toEqual(ended.resolved);
    expect(await resolve(false, "ana")).not.toHaveProperty("resolved");
    expect(host.events.map(({ type }) => type)).toEqual(["comment.added", "thread.resolved", "thread.reopened"]);
  });

  it("refuse the id of a reply as a thread", async () => {
    const host = testHost();
    const reply = await host.add("Hi", "ben", { thread: await host.add("Hello") });
    expect(await host.call("resolve", { target: BEDS, thread: reply, resolved: true }, "ana")).toEqual(refused("INVALID", "/thread"));
  });

  it("add one reaction for each person, and take it away", async () => {
    const host = testHost();
    const id = await host.add("Hello");
    const react = (on: boolean, who: string) => host.call("react", { target: BEDS, id, reaction: "👍", on }, who);
    await react(true, "ben");
    expect(await react(true, "ben")).toMatchObject({ changed: false });
    expect((await react(true, "ana")).comment.reactions).toEqual([{ reaction: "👍", by: ["ana", "ben"] }]);
    await react(false, "ana");
    expect((await react(false, "ben")).comment.reactions).toEqual([]);
  });

  it("refuse a new reaction on a comment that is full", async () => {
    const host = testHost();
    const id = await host.add("Hello");
    const reactions = Array.from({ length: 50 }, (_, index) => ({ reaction: `r${index}`, by: ["ben"] }));
    host.store.docs.set(id, { ...host.store.docs.get(id)!, reactions });
    expect(await host.call("react", { target: BEDS, id, reaction: "new", on: true }, "ana")).toEqual(refused("INVALID", "/reaction"));
    expect(await host.call("react", { target: BEDS, id, reaction: "r7", on: true }, "ana")).toMatchObject({ changed: true });
  });
});

describe("comments.markRead", () => {
  it("marks the comments that the caller saw, and does not go back", async () => {
    const host = testHost();
    const thread = await host.add("One");
    const second = await host.add("Two", "ana", { thread });
    const third = await host.add("Three", "ana", { thread });
    const mark = (last: string, count: number) => host.call("markRead", { target: BEDS, threads: [{ thread, last, count }] }, "ben");
    expect(await mark(second, 2)).toEqual({ ok: true, threads: [{ thread, unread: 1 }], changed: true });
    expect(await mark(thread, 1)).toEqual({ ok: true, threads: [{ thread, unread: 1 }], changed: false });
    expect(await mark(third, 3)).toEqual({ ok: true, threads: [{ thread, unread: 0 }], changed: true });
    // The mark of a person changes nothing for a different person
    expect((await host.call("list", { target: BEDS }, "cleo")).unread).toBe(1);
  });

  it("marks some threads in one call, and leaves out an unknown one", async () => {
    const host = testHost();
    const [a, b] = [await host.add("A"), await host.add("B")];
    const threads = [a, b, "nothing"].map((thread) => ({ thread, last: thread, count: 1 }));
    expect(await host.call("markRead", { target: BEDS, threads }, "ben")).toEqual({ ok: true, threads: [a, b].map((thread) => ({ thread, unread: 0 })), changed: true });
    expect(host.store.markDocs.size).toBe(1);
  });
});

describe("writes at the same time", () => {
  it("read again after a different write, and end with CONFLICT when the store refuses each try", async () => {
    const store = memoryStore();
    let refusals = 0;
    const host = testHost({ store: { ...store, commit: (write) => (refusals > 0 ? (refusals--, false) : store.commit(write)) } });
    const id = await host.add("Hello");
    const react = () => host.call("react", { target: BEDS, id, reaction: "+1", on: true }, "ben");
    refusals = 1000;
    expect(await react()).toEqual(refused("CONFLICT", ""));
    expect(await host.call("add", INPUTS["add"], "ana")).toEqual(refused("CONFLICT", ""));
    expect(await host.call("markRead", { target: BEDS, threads: [{ thread: id, last: id, count: 1 }] }, "ben")).toEqual(refused("CONFLICT", ""));
    refusals = 3;
    expect(await react()).toMatchObject({ ok: true, changed: true });
  });

  it("give one event with a new revision for each change that the store has (seeded property)", async () => {
    const step = fc.record({ who: fc.constantFrom("ana", "ben"), what: fc.constantFrom("add", "reply", "edit", "resolve", "open", "react", "away") });
    await fc.assert(
      fc.asyncProperty(fc.array(step, { maxLength: 12 }), async (steps) => {
        const host = testHost();
        const id = await host.add("Hello");
        for (const [index, { who, what }] of steps.entries()) {
          const edition = (host.store.docs.get(id)!.versions?.length ?? 0) + 1;
          if (what === "add") await host.add(`Text ${index}`, who);
          else if (what === "reply") await host.add(`Text ${index}`, who, { thread: id });
          else if (what === "edit") await host.call("edit", { target: BEDS, id, text: `Text ${index}`, base: edition }, who);
          else if (what === "react" || what === "away") await host.call("react", { target: BEDS, id, reaction: "+1", on: what === "react" }, who);
          else await host.call("resolve", { target: BEDS, thread: id, resolved: what === "resolve" }, who);
        }
        expect(host.events.map(({ comment, revision }) => [comment, revision])).toEqual(host.store.writes.map(({ doc }) => [doc.kind === "comment" ? doc.id : "", doc.revision]));
        expect(new Set(host.events.map(({ comment, revision }) => `${comment} ${revision}`)).size).toBe(host.events.length);
        expect(JSON.stringify(host.events)).not.toContain("Text");
      }),
      { seed: seedOf("comments: events"), numRuns: 40 },
    );
  });
});

describe("the options of a host", () => {
  it.each([0, 1.5, COMMENT_TEXT_MAX + 1, Number.NaN])("refuse the limit textMax %s at the start", (textMax) => {
    expect(() => createCommentsModule({ store: memoryStore(), target: pageApp, workspaces: MODEL, textMax })).toThrow(RangeError);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("refuse the time budget %s at the start", (hostBudgetMs) => {
    expect(() => createCommentsModule({ store: memoryStore(), target: pageApp, workspaces: MODEL, hostBudgetMs })).toThrow(RangeError);
  });
});

describe("the calls of the store", () => {
  it("are a fixed count for each procedure, with no growth with the count of the threads", async () => {
    for (const size of [1, 30]) {
      const store = memoryStore();
      const calls: string[] = [];
      const counted = Object.fromEntries(Object.entries(store).map(([name, value]) => [name, typeof value === "function" ? (...args: unknown[]) => (calls.push(name), (value as (...all: unknown[]) => unknown)(...args)) : value])) as unknown as typeof store;
      const host = testHost({ store: counted });
      let id = "";
      for (let i = 0; i < size; i++) id = await host.add(`Thread ${i}`);
      const callsOf = async (operation: string, input: object, who: string) => {
        calls.length = 0;
        expect(await host.call(operation, { target: BEDS, ...input }, who)).toMatchObject({ ok: true });
        return [...calls].sort();
      };
      expect(await callsOf("list", {}, "ben")).toEqual(["comments", "marks"]);
      expect(await callsOf("add", { text: "New" }, "ben")).toEqual(["commit"]);
      expect(await callsOf("add", { text: "Reply", thread: id }, "ben")).toEqual(["comments", "commit"]);
      expect(await callsOf("edit", { id, text: "Two", base: 1 }, "ana")).toEqual(["comment", "commit"]);
      expect(await callsOf("react", { id, reaction: "+1", on: true }, "ben")).toEqual(["comment", "commit"]);
      expect(await callsOf("resolve", { thread: id, resolved: true }, "ben")).toEqual(["comment", "commit"]);
      expect(await callsOf("markRead", { threads: [{ thread: id, last: id, count: 1 }] }, "ben")).toEqual(["comments", "commit", "marks"]);
    }
  });
});
