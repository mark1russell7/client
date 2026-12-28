/** The tests of the parts of an app: the kind of each part, its address, its words, its pointers, and the problems of the workspace. */

import { describe, expect, it } from "vitest";
import { READING_LIST, STOCK } from "../../test/apps.js";
import type { AppManifest } from "../types.js";
import { APP_PART_KINDS, NO_PARTS, partsOfApp, placeProblems, viewShapesOf, type AppLinkPart, type AppWorkspaceFacts } from "./parts.js";

/** An app with each kind of part: two workflows, a page, a need of another app and an upgrade of its table. */
const FULL: AppManifest = {
  ...READING_LIST,
  shapes: [{ ...READING_LIST.shapes[0]!, version: 2 }, ...READING_LIST.shapes.slice(1), { name: "note", kind: "record", version: 1 }],
  operations: [...READING_LIST.operations, { name: "wf.sort", description: "Sorts the books." }, { name: "wf.gone" }, { name: "note.read", output: "note", reads: ["books"] }],
  access: { roles: [...READING_LIST.access.roles, { name: "guest", description: "A visitor." }, { name: "writer" }], grants: [...READING_LIST.access.grants, { role: "writer", operations: ["books.add"] }] },
  needs: { powers: { pages: [], search: ["books"] }, apps: [{ name: "stock", version: "^1.0.0" }] },
  lifecycle: { ...READING_LIST.lifecycle, upgrades: [{ shape: "books", from: 1, to: 2, step: "wf.sort" }] },
};

const href = (part: AppLinkPart): string => `/${part.kind}/${part.name}`;
const facts = (tables: readonly string[], link: AppWorkspaceFacts["link"] = href): AppWorkspaceFacts => ({
  tables: new Set(tables),
  workflowOf: (operation) => (operation.startsWith("wf.") ? { id: operation.slice(3), found: operation === "wf.sort" } : undefined),
  link,
});

describe("the parts of an app", () => {
  it("has the same kinds in the list, in the parts of an app and in the parts of an app that nobody can read", () => {
    expect(Object.keys(partsOfApp(FULL, facts([])))).toEqual(APP_PART_KINDS);
    expect(Object.entries(NO_PARTS)).toEqual(APP_PART_KINDS.map((kind) => [kind, []]));
  });

  it("gives each part with its address, its words and its pointers", () => {
    expect(partsOfApp(FULL, facts(["books"]))).toEqual({
      tables: [{ name: "books", href: "/table/books", pointers: ["/shapes/0", "/lifecycle/upgrades/0"] }],
      views: [
        { name: "long-books", href: "/view/long-books", note: "Reads books.", pointers: ["/shapes/1", "/operations/0"] },
        { name: "books-by-status", href: "/view/books-by-status", note: "Reads books.", pointers: ["/shapes/2", "/operations/1"] },
      ],
      workflows: [
        { name: "sort", href: "/workflow/sort", note: "Sorts the books.", pointers: ["/operations/3"] },
        { name: "gone", href: null, pointers: ["/operations/4"] },
      ],
      pages: [{ name: "Reading list", href: "/page/reading-list", pointers: ["/needs/powers/pages"] }],
      roles: [
        { name: "owner", href: null, note: "Calls each operation.", pointers: ["/access/roles/0", "/access/grants/0"] },
        { name: "reader", href: null, note: "Calls 2 operations.", pointers: ["/access/roles/1", "/access/grants/1"] },
        { name: "guest", href: null, note: "A visitor. Calls no operation.", pointers: ["/access/roles/2"] },
        { name: "writer", href: null, note: "Calls 1 operation.", pointers: ["/access/roles/3", "/access/grants/2"] },
      ],
      needs: [
        { name: "pages", href: null, note: "A power of the platform.", pointers: ["/needs/powers/pages"] },
        { name: "search", href: null, note: "A power of the platform.", pointers: ["/needs/powers/search"] },
        { name: "stock", href: "/app/stock", note: "An app, version ^1.0.0.", pointers: ["/needs/apps/0"] },
      ],
    });
  });

  it("gives a view the address of its first table when the host has none for the view", () => {
    const link = (part: AppLinkPart): string | undefined => (part.kind === "table" ? href(part) : undefined);
    expect(partsOfApp(FULL, facts(["books"], link)).views.map((view) => view.href)).toEqual(["/table/books", "/table/books"]);
    expect(partsOfApp(FULL, facts([], link)).views.map((view) => view.href)).toEqual([null, null]);
    const chained: AppManifest = { ...FULL, operations: [{ name: "a", output: "long-books", reads: ["books-by-status"] }] };
    expect(partsOfApp(chained, facts(["books"], link)).views.map(({ name, href: at }) => [name, at])).toEqual([["long-books", null]]);
  });

  it("gives no address for a table that the workspace does not have. A folder app shows its records on its page", () => {
    expect(partsOfApp(FULL, facts([])).tables).toMatchObject([{ href: null }]);
    expect(partsOfApp(FULL, facts([])).tables[0]).not.toHaveProperty("note");
    expect(partsOfApp(FULL, facts([]), "folder").tables).toMatchObject([{ href: "/page/reading-list", note: "The page of the app shows its records." }]);
    expect(partsOfApp(FULL, facts(["books"]), "folder").tables[0]).toEqual({ name: "books", href: "/table/books", pointers: ["/shapes/0", "/lifecycle/upgrades/0"] });
  });

  it("gives parts with no address when the host has no links and no workflows", () => {
    const parts = partsOfApp(FULL, { tables: new Set(["books"]) });
    expect(Object.values(parts).flat().filter((part) => part.href !== null)).toEqual([]);
    expect(parts.workflows).toEqual([]);
    expect(parts.pages).toMatchObject([{ note: "The app has no page yet." }]);
    expect(partsOfApp(FULL, { tables: new Set() }, "folder").tables[0]).not.toHaveProperty("note");
    expect(partsOfApp(STOCK, { tables: new Set() }).pages).toEqual([]);
  });

  it("gives each view with the first operation that makes it. A stored shape and a record are not views", () => {
    const twice: AppManifest = { ...FULL, operations: [...FULL.operations, { name: "books.other", output: "long-books", reads: ["books"] }, { name: "books.all", output: "books", reads: ["books"] }] };
    expect(viewShapesOf(twice)).toEqual([
      { name: "long-books", kind: "list", operation: "books.long", description: "The books that take a long time.", reads: ["books"] },
      { name: "books-by-status", kind: "list", operation: "books.by-status", description: "The books in groups by their status.", reads: ["books"] },
    ]);
    const table: AppManifest = { ...STOCK, shapes: [...STOCK.shapes.slice(0, 2), { name: "low-parts", kind: "table", version: 1 }] };
    expect(viewShapesOf(table)).toEqual([{ name: "low-parts", kind: "table", operation: "parts.low", reads: ["parts"] }]);
    expect(viewShapesOf({ ...STOCK, operations: [{ name: "parts.low", output: "low-parts" }] })).toEqual([]);
  });

  it("gives the problem of a table and of a workflow that the workspace does not have", () => {
    expect(placeProblems(FULL, facts(["books"]))).toEqual([{ code: "no-workflow", pointer: "/operations/4/name", message: 'The workspace has no saved workflow "wf.gone".' }]);
    expect(placeProblems(STOCK, facts(["orders"]))).toEqual([{ code: "no-table", pointer: "/shapes/0/name", message: 'The workspace has no table "parts". Make the table first.' }]);
    expect(placeProblems(FULL, { tables: new Set(["books"]) })).toEqual([]);
  });
});
