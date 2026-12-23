/** The made-up apps of the tests of the engine: a stock of parts, and a reading list with two views of one table. */

import type { AppManifest } from "../src/types.js";

/** An app with two tables, one view, one scheduled operation and two roles. */
export const STOCK: AppManifest = {
  format: "app/1",
  identity: { name: "stock", title: "Stock", owner: "ana", version: "1.2.0" },
  shapes: [
    { name: "parts", kind: "table", version: 1, stored: true, fields: [{ name: "name", type: "text" }] },
    { name: "orders", kind: "table", version: 1, stored: true },
    { name: "low-parts", kind: "list", version: 1 },
  ],
  operations: [
    { name: "parts.low", output: "low-parts", reads: ["parts"] },
    { name: "orders.weekly", description: "Orders the low parts each week.", writes: ["orders"] },
  ],
  access: {
    roles: [{ name: "buyer", description: "A person who orders parts." }, { name: "reader" }],
    grants: [
      { role: "buyer", operations: ["*"] },
      { role: "reader", operations: ["parts.low"] },
    ],
  },
  needs: { powers: { search: ["parts"] }, apps: [] },
  history: { keepDays: null },
  lifecycle: { upgrades: [], remove: "archive" },
};

/** This function gives the stock app with another name or other parts. */
export const appWith = (name: string, parts: Partial<AppManifest> = {}): AppManifest => ({ ...STOCK, ...parts, identity: { ...STOCK.identity, name, title: name } });

/** This function gives the stock app with another title. */
export const titled = (title: string, manifest: AppManifest = STOCK): AppManifest => ({ ...manifest, identity: { ...manifest.identity, title } });

/** A new app: one table, two views of it and two roles. The view that a test drops comes first, so the other view is an add after a dropped item. */
export const READING_LIST: AppManifest = {
  format: "app/1",
  identity: { name: "reading-list", title: "Reading list", owner: "ana", version: "0.1.0" },
  shapes: [
    {
      name: "books",
      kind: "table",
      version: 1,
      stored: true,
      fields: [
        { name: "title", type: "text" },
        { name: "author", type: "text", optional: true },
        { name: "status", type: "choice", cases: ["to read", "reading", "done"] },
      ],
    },
    { name: "long-books", kind: "list", version: 1 },
    { name: "books-by-status", kind: "list", version: 1 },
  ],
  operations: [
    { name: "books.long", description: "The books that take a long time.", output: "long-books", reads: ["books"] },
    { name: "books.by-status", description: "The books in groups by their status.", output: "books-by-status", reads: ["books"] },
    { name: "books.add", description: "Adds a book.", input: "books", writes: ["books"] },
  ],
  access: {
    roles: [{ name: "owner" }, { name: "reader" }],
    grants: [
      { role: "owner", operations: ["*"] },
      { role: "reader", operations: ["books.long", "books.by-status"] },
    ],
  },
  needs: { powers: {}, apps: [] },
  history: { keepDays: null },
  lifecycle: { upgrades: [], remove: "archive" },
};
