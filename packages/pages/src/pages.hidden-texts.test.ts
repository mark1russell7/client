/**
 * The hidden texts of a page. Each text of a page that names a workspace that the reader cannot read has a marker in
 * its place. The marker keeps the form of the page, and `pages.change` refuses it. A seeded property reads random pages
 * as random readers, and finds no name of a workspace that the reader cannot read in any answer.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { subjectOf } from "@procedures/access";
import { canIn, type WorkspaceModel } from "@procedures/access/workspaces";
import type { PageValue } from "@mark1russell7/render-page";
import { as, GARDEN, memoryStore, MODEL, pageOf, rowsOf, testHost } from "../test/pages.js";
import { HIDDEN_ARGUMENTS } from "./page-actions.js";
import { HIDDEN_TEXT, HIDDEN_TEXT_WORDS, HIDDEN_VALUE, holdsWorkspace, namesWorkspace } from "./page-texts.js";

/** The grant that lets the page read `orchard` too. Then only the rights of the reader hide a text. */
const OPEN: WorkspaceModel = { ...MODEL, grants: [...MODEL.grants, { from: "garden", to: "orchard", access: ["read"] }] };

const on = { block: "pick", event: "pick" };

/** A page with a name of `orchard` in each place of a text. */
const NAMED: PageValue = {
  ...GARDEN,
  title: "Garden and Orchard",
  layout: { tabs: [{ label: "Beds", node: { column: [{ block: "own" }, { block: "pick" }] } }, { label: "orchard-trees", node: { block: "notes" } }] },
  blocks: {
    own: { view: "table", bind: "own", title: "Rows of the orchard", note: "Plain note" },
    pick: { view: "picker", rows: { rows: [{ id: "bed-1" }] } },
    notes: { view: "table", props: { columns: ["See ORCHARD/notes"] }, rows: { rows: [{ orchard: 1 }] }, note: "From the orchard" },
  },
  bindings: { own: rowsOf("garden"), named: { ...rowsOf("garden"), source: { kind: "procedure", name: "rows.read", args: { workspace: "garden", also: "orchard" } } } },
  actions: [
    { id: "choose", label: "Move to orchard", on, command: { set: "place", value: "orchard" } },
    { id: "keep", label: "Keep the bed", on, command: { set: "bed", value: { type: "ref", value: ["event", "id"] } } },
  ],
  state: {
    ...GARDEN.state,
    place: { schema: { type: "string", description: "A place, for example orchard" }, initial: "orchard" },
    plain: { schema: { type: "string" }, initial: "garden" },
  },
};

/** The answer of `pages.read` for one reader of the page `NAMED`. */
async function readNamed(who: string, model: WorkspaceModel = OPEN) {
  const host = testHost({ store: memoryStore(pageOf("garden", "garden", NAMED)), pages: { workspaces: model } });
  return { host, read: await host.call("pages.read", { id: "garden" }, who) };
}

describe("the hidden texts of a page", () => {
  it("puts a marker in each place of a text that names a workspace that the reader cannot read", async () => {
    const { read } = await readNamed("ben");
    const { value } = read.page;
    expect(value.title).toBe(HIDDEN_TEXT);
    expect(value.layout.tabs.map((tab: { label: string }) => tab.label)).toEqual(["Beds", HIDDEN_TEXT]);
    expect(value.blocks.own).toEqual({ view: "table", bind: "own", title: HIDDEN_TEXT, note: "Plain note" });
    expect(value.blocks.notes).toEqual({ view: "table", props: HIDDEN_VALUE, rows: HIDDEN_VALUE, note: HIDDEN_TEXT });
    expect(value.blocks.pick).toEqual(NAMED.blocks["pick"]);
    expect(Object.keys(value.bindings)).toEqual(["own"]);
    expect(value.actions).toEqual([
      { id: "choose", label: HIDDEN_TEXT, on, command: { set: "place", value: HIDDEN_ARGUMENTS } },
      NAMED.actions[1],
    ]);
    expect(value.state.place).toEqual({ schema: HIDDEN_VALUE, initial: HIDDEN_VALUE });
    expect(value.state.plain).toEqual(NAMED.state["plain"]);
    expect(read.withheld).toEqual([
      { binding: "named", words: HIDDEN_TEXT_WORDS },
      ...["/title", "/layout/tabs/1/label", "/blocks/own/title", "/blocks/notes/props", "/blocks/notes/rows", "/blocks/notes/note"].map((pointer) => ({ pointer, words: HIDDEN_TEXT_WORDS })),
      ...["/actions/0/label", "/actions/0/command/value"].map((pointer) => ({ pointer, action: "choose", words: HIDDEN_TEXT_WORDS })),
      ...["/state/place/initial", "/state/place/schema"].map((pointer) => ({ pointer, words: HIDDEN_TEXT_WORDS })),
    ]);
    expect(JSON.stringify(read)).not.toMatch(/orchard/i);
  });

  it("shows each text to a reader with the right, and hides it from a reader through a page with no right", async () => {
    const ana = (await readNamed("ana")).read;
    expect(ana.withheld).toEqual([]);
    expect(ana.page.value).toEqual(NAMED);
    // ana reads orchard, but no grant lets the workspace of the page read it
    const through = (await readNamed("ana", MODEL)).read;
    expect(through.page.value.title).toBe(HIDDEN_TEXT);
    expect(JSON.stringify(through)).not.toMatch(/orchard/i);
  });

  it("hides the note and the words of a proposal that name a hidden workspace", async () => {
    const host = testHost({ pages: { workspaces: OPEN } });
    const proposed = await host.call("pages.change", { id: "garden", base: 1, changes: [{ op: "title.set", title: "Beds" }, { op: "title.set", title: "Orchard beds" }], propose: { note: "Move it to orchard" } }, "ana");
    expect(proposed).toMatchObject({ ok: true, proposal: 1 });
    const ben = await host.call("pages.read", { id: "garden" }, "ben");
    expect(ben.proposals).toEqual([expect.objectContaining({ number: 1, note: HIDDEN_TEXT, words: [expect.not.stringMatching(/orchard/i), HIDDEN_TEXT] })]);
    expect(ben.withheld.filter((part: { proposal?: number }) => part.proposal !== undefined)).toEqual([
      { proposal: 1, pointer: "/note", words: HIDDEN_TEXT_WORDS },
      { proposal: 1, pointer: "/words/1", words: HIDDEN_TEXT_WORDS },
    ]);
    const ana = await host.call("pages.read", { id: "garden" }, "ana");
    expect(ana.proposals[0].note).toBe("Move it to orchard");
  });

  it("refuses to save a marker in each place, and keeps the other changes open", async () => {
    const { host, read } = await readNamed("ben");
    const { value } = read.page;
    const changes = [
      { op: "title.set", title: value.title },
      { op: "block.set", key: "notes", field: "props", value: value.blocks.notes.props },
      { op: "block.set", key: "own", field: "title", value: value.blocks.own.title },
      { op: "action.set", action: value.actions[0] },
      { op: "state.set", key: "place", field: value.state.place },
      { op: "layout.set", layout: value.layout },
    ];
    const pointers = ["/changes/0/title", "/changes/1/value", "/changes/2/value", "/changes/3/action/label", "/changes/3/action/command/value", "/changes/4/field/schema", "/changes/4/field/initial", "/changes/5/layout/tabs/1/label"];
    for (const more of [{}, { propose: { note: "a new page" } }]) {
      const saved = await host.call("pages.change", { id: "garden", base: 1, changes, ...more }, "ben");
      expect(saved).toMatchObject({ ok: false, code: "INVALID" });
      expect(saved.problems.map((p: { pointer: string }) => p.pointer)).toEqual(pointers);
    }
    expect(await host.call("pages.change", { id: "garden", base: 1, changes: [{ op: "title.set", title: "Beds" }], propose: { note: HIDDEN_TEXT } }, "ben")).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/propose/note" }] });
    expect(host.store.writes).toEqual([]);
    expect(await host.call("pages.change", { id: "garden", base: 1, changes: [{ op: "block.set", key: "notes", field: "note", value: "New note" }] }, "ben")).toMatchObject({ ok: true, version: 2 });
  });

  it("finds a workspace only as a whole word, in any case of the letters", () => {
    const ids = ["orchard", "team-a"];
    for (const text of ["orchard", "The Orchard.", "orchard-notes", "see/ORCHARD/x", "a team-a b", "(team-a)"]) expect(namesWorkspace(text, ids), text).toBe(true);
    for (const text of ["orchards", "porchard", "orchard2", "team-ab", "steam-a", ""]) expect(namesWorkspace(text, ids), text).toBe(false);
    expect(holdsWorkspace({ a: [1, { orchard: 2 }] }, ids)).toBe(true);
    expect(holdsWorkspace({ a: [1, { b: "plain" }] }, ids)).toBe(false);
    expect(holdsWorkspace(2026, ["2026"])).toBe(true);
    expect(holdsWorkspace("orchard", [])).toBe(false);
  });
});

/** The texts of the property: plain words, and the ids of the workspaces in other forms. */
const WORDS = ["Beds", "of", "the", "garden", "Weather", "ORCHARD", "orchard", "orchards", "weather-notes", "rain"] as const;

/** This function gives each text of a value: the texts, the numbers and the keys of the records. */
function textsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "number") return [String(value)];
  if (Array.isArray(value)) return value.flatMap(textsOf);
  return value !== null && typeof value === "object" ? Object.entries(value).flatMap(([key, item]) => [key, ...textsOf(item)]) : [];
}

/** This function gives the words of a text: the parts between the characters that are not letters or digits. */
const wordsOf = (text: string): string[] => text.toLowerCase().split(/[^\p{L}\p{N}]+/u);

describe("the hidden texts of a page (seeded property)", () => {
  it("gives no reader a name of a workspace that the reader cannot read, in any part of the answer", async () => {
    const text = fc.array(fc.constantFrom(...WORDS), { minLength: 1, maxLength: 4 }).chain((words) => fc.constantFrom(" ", "-", "/", ".").map((joint) => words.join(joint)));
    const json = fc.oneof(text, fc.dictionary(text, text, { maxKeys: 2 }), fc.array(text, { maxLength: 2 }));
    const columns = fc.array(text, { maxLength: 2 });
    const page = fc.record({ title: text, tab: text, blockTitle: text, note: text, props: columns, rows: text, label: text, set: json, initial: text, description: text, note2: text, words: text, arg: fc.constantFrom("garden", "orchard", "weather"), extra: text });
    const reader = fc.constantFrom("ana", "ben", "cleo", "dov");
    const model = fc.constantFrom(MODEL, OPEN);
    const made = { proposals: 0, hidden: 0 };
    await fc.assert(
      fc.asyncProperty(page, reader, model, async (t, who, rights) => {
        const value: PageValue = {
          title: t.title,
          layout: { tabs: [{ label: t.tab, node: { column: [{ block: "a" }, { block: "pick" }] } }] },
          blocks: {
            a: { view: "table", bind: "a", title: t.blockTitle, note: t.note, props: { columns: t.props } },
            pick: { view: "picker", rows: { rows: [{ id: t.rows }] } },
          },
          bindings: { a: { ...rowsOf("garden"), source: { kind: "procedure", name: "rows.read", args: { workspace: "garden", also: t.extra } } } },
          actions: [
            { id: "set", label: t.label, on: { block: "pick", event: "pick" }, command: { set: "f", value: { type: "lit", value: t.set } } },
            { id: "count", label: "Count", on: { block: "pick", event: "pick" }, command: { call: { type: ["rows", "count"], value: { workspace: t.arg, note: t.extra } }, into: "count" } },
          ],
          state: { f: { schema: { description: t.description }, initial: t.initial }, count: { schema: { type: "integer" }, initial: 0 } },
        };
        const host = testHost({ store: memoryStore(pageOf("garden", "garden", value)), pages: { workspaces: rights } });
        const proposed = await host.call("pages.change", { id: "garden", base: 1, changes: [{ op: "title.set", title: t.words }], propose: { note: t.note2 } }, "ana");
        const read = await host.call("pages.read", { id: "garden" }, who);
        if (proposed.ok) made.proposals += 1;
        if (read.ok && read.withheld.some((part: { pointer?: string }) => part.pointer !== undefined)) made.hidden += 1;
        const unreadable = rights.workspaces.map(({ id }) => id).filter((id) => !canIn(rights, "read", id, subjectOf(as(who))));
        const leaked = textsOf(read).filter((item) => wordsOf(item).some((word) => unreadable.includes(word)));
        expect(leaked, `the texts with a hidden name (proposal ${String(proposed.ok)})`).toEqual([]);
        if (who === "ana") expect(read.page.value.blocks.pick, "a text with no hidden name stays").toEqual(rights === OPEN ? value.blocks["pick"] : expect.anything());
      }),
      { seed: seedOf("pages read rule: hidden texts"), numRuns: 120 },
    );
    // The runs make proposals and hide texts, so the property reads each part of an answer
    expect(made.proposals).toBeGreaterThan(100);
    expect(made.hidden).toBeGreaterThan(30);
  });
});
