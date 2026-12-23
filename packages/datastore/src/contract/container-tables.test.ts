/** The tables that a query reads from the containers: their names, their columns and their links. */

import { describe, expect, it } from "vitest";
import type { Catalog, ContainerRecord, FieldRecord } from "../catalog/index.js";
import { columnTypeOf, containerTables, placeOf, storedOf } from "./container-tables.js";

const container = (shape: ContainerRecord["shape"], name: string, more: Partial<ContainerRecord> = {}): ContainerRecord => ({ id: `ctr-${name.toLowerCase().replaceAll(/[^a-z]/g, "").slice(0, 10).padEnd(10, "0")}`, shape, name, title: name, stored: name, ...more });

/** This function makes a type of a container with its fields. */
function typeOf(owner: ContainerRecord, name: string, fields: Readonly<Record<string, Partial<FieldRecord>>> = {}, more: Partial<FieldRecord> = {}): FieldRecord[] {
  const word = name.toLowerCase().replaceAll(/[^a-z]/g, "x");
  const id = `fld-${word.slice(0, 10).padEnd(10, "0")}`;
  const parts = Object.entries(fields).map(([field, own], order): FieldRecord => ({ id: `fld-${`${word.slice(0, 4)}${field.toLowerCase().replaceAll(/[^a-z]/g, "x")}`.slice(0, 10).padEnd(10, "0")}`, container: owner.id, parent: id, kind: "field", name: field, stored: field, order, value: { type: "string" }, ...own }));
  return [{ id, container: owner.id, kind: "type", name, stored: name, order: 0, ...more }, ...parts];
}

const catalogOf = (containers: ContainerRecord[], fields: FieldRecord[] = [], tables: string[] = []): Catalog => ({
  workspace: "test",
  tables: tables.map((name) => ({ id: `tbl-${name.padEnd(10, "0")}`, name, title: name, kind: "table", stored: name })),
  columns: [],
  links: [],
  containers,
  fields,
});

/** This function gives each derived table as its name and its columns with their types. */
function shown(catalog: Catalog): Record<string, string[]> {
  const { tables, columns } = containerTables(catalog);
  return Object.fromEntries(tables.map(({ id, name }) => [name, columns.filter(({ table }) => table === id).map((column) => `${column.name} ${column.type}`)]));
}

describe("the tables of the containers", () => {
  it("gives each shape its tables and its fixed columns", () => {
    const [log, series, files, keys] = [container("event", "log"), container("time", "garden"), container("file", "photos"), container("key", "cache")];
    const catalog = catalogOf([log, series, files, keys], [...typeOf(log, "order.paid", { amount: { value: { type: "number" } }, time: {} }), ...typeOf(series, "warmth", { bed: {} })]);
    expect(shown(catalog)).toEqual({
      "log": ["type text", "time text", "subject text", "source text", "workspace text", "actor text", "data json"],
      "log-readers": ["consumer text", "position text", "lag number", "time text"],
      // A field with the name of a fixed column gets a longer name.
      "order-paid": ["time text", "subject text", "source text", "workspace text", "actor text", "amount number", "data_time text"],
      "warmth": ["time text", "value number", "hour text", "day date", "bed text"],
      "photos": ["name text", "folder text", "type text", "size number", "time text", "metadata json"],
    });
    const { tables, sources } = containerTables(catalog);
    expect(tables.map(({ stored }) => placeOf(stored))).toEqual([{ container: log.id }, { container: log.id, readers: true }, { container: log.id, type: "order.paid" }, { container: series.id, type: "warmth" }, { container: files.id }]);
    expect(new Set([...sources.values()].map(({ readOnly }) => typeof readOnly))).toEqual(new Set(["string"]));
  });

  it("gives an object of a service a table when it has an id, and a link to an object with a table", () => {
    const service = container("graphql", "shop");
    const [price, genre] = [typeOf(service, "Price", { amount: { value: { type: "number" } } }), typeOf(service, "Genre", {}, { value: { type: "string", format: "enum" } })];
    const author = typeOf(service, "Author", { id: {}, name: {} });
    const book = typeOf(service, "BookItem", {
      id: {},
      author: { value: { type: "object" }, of: author[0]!.id },
      price: { value: { type: "object" }, of: price[0]!.id },
      genre: { of: genre[0]!.id },
      tags: { value: { type: "array", items: { type: "string" } } },
      others: { value: { type: "array", items: { type: "object" } }, of: author[0]!.id },
      cover: {},
      page: { value: { type: "string", format: "uri" } },
    });
    const cover = book.find(({ name }) => name === "cover")!;
    const argument: FieldRecord = { id: "fld-argwidth00", container: service.id, parent: cover.id, kind: "argument", name: "width", stored: "width", order: 0, required: true };
    const input = typeOf(service, "BookInput", { id: {} }, { value: { type: "object", format: "input" } });
    const catalog = catalogOf([service], [...price, ...genre, ...author, ...book, ...input, argument]);
    // The id is the id of the row. An object with no id, a list of objects and a field that needs an argument have no column.
    expect(shown(catalog)).toEqual({ "author": ["name text"], "book-item": ["author ref", "genre text", "tags json", "page link"] });
    expect(shown({ ...catalog, fields: catalog.fields!.map((one) => (one.id === argument.id ? { ...argument, required: false } : one)) })["book-item"]).toContain("cover text");
    const { links, columns, sources } = containerTables(catalog);
    expect(links).toEqual([{ id: book[2]!.id, cardinality: "one-to-many", left: { table: author[0]!.id, name: "author" }, right: { table: book[0]!.id }, onDelete: "refuse" }]);
    expect(columns.find(({ name }) => name === "author")).toMatchObject({ link: links[0]!.id, side: "left" });
    expect(sources.get(author[0]!.id)).toEqual({ container: service.id, stored: "shop", shape: "graphql" });
  });

  it("gives each table a free name that a query can have", () => {
    const [shop, second] = [container("graphql", "shop"), container("graphql", "shopTwo")];
    const long = "a".repeat(60);
    const fields = [...typeOf(shop, "Order", { "id": {}, "a-b": {}, "a b": {}, "a.b": {}, "9a": {}, [long]: {} }), ...typeOf(shop, "Order_", { id: {} }), ...typeOf(shop, "2ndÉtage", { id: {} }), ...typeOf(shop, long, { id: {} })];
    const same = typeOf(second, "Order", { id: {} }).map((one) => ({ ...one, id: one.id.replace("fld-order", "fld-other") })).map((one) => (one.parent === undefined ? one : { ...one, parent: "fld-other00000" }));
    const catalog = catalogOf([shop, second], [...fields, ...same], ["order"]);
    expect(shown(catalog)).toEqual({
      "shop-order": ["a_b text", "data_a_b text", "data_a_b_2 text", "f_9a text", `${"a".repeat(40)} text`],
      "shop-order-2": [],
      "t-2ndetage": [],
      [long.slice(0, 40)]: [],
      "shop-two-order": [],
    });
  });

  it("gives no table the name of a container of keys, because a call finds the two by the name", () => {
    const [shop, keys] = [container("graphql", "shop"), container("key", "order")];
    expect(shown(catalogOf([shop, keys], typeOf(shop, "Order", { id: {} })))).toEqual({ "shop-order": [] });
  });

  it("gives a dropped container no table, and reads only the stored names of its form", () => {
    expect(containerTables(catalogOf([container("file", "photos", { dropped: true })])).tables).toEqual([]);
    expect(storedOf("ctr-0123456789", "A/b")).toBe("ctr-0123456789/A/b");
    expect(["plants", "ctr-short/a", "ctr-0123456789/A/b"].map(placeOf)).toEqual([undefined, undefined, { container: "ctr-0123456789", type: "A/b" }]);
  });

  it("gives each type of a value the type of a column", () => {
    const types = [{ type: "integer" }, { type: "number" }, { type: "boolean" }, { type: "array" }, { type: "object" }, { type: "string" }, ...["date", "date-time", "uri", "uri-reference"].map((format) => ({ type: "string", format }))] as const;
    expect(types.map((one) => columnTypeOf(one as Parameters<typeof columnTypeOf>[0]))).toEqual(["number", "number", "yes-no", "json", "json", "text", "date", "text", "link", "link"]);
  });
});
