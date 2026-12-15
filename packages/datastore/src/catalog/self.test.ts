/**
 * The tests of the catalog of the catalog: it passes the same checks, and its tables describe each record of a catalog.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { catalogs } from "../../test/arbitraries.js";
import { CatalogSchema } from "../types.js";
import { checkCatalog } from "./check.js";
import { CATALOG_PREFIX, type Catalog, type ColumnRecord, type LinkRecord } from "./records.js";
import { CATALOG_OF_CATALOG, catalogRows, type CatalogCell, type CatalogRow, type CatalogTableName } from "./self.js";

const { tables, columns, links } = CATALOG_OF_CATALOG;

/** The columns of a table of the catalog, by its stored name. */
const columnsOf = (stored: string): ColumnRecord[] => columns.filter(({ table }) => table === tables.find((one) => one.stored === stored)?.id);

/** The check of a cell of each type. */
const TYPES: Readonly<Record<string, (cell: CatalogCell) => boolean>> = {
  text: (cell) => typeof cell === "string",
  ref: (cell) => typeof cell === "string",
  number: (cell) => typeof cell === "number",
  "yes-no": (cell) => typeof cell === "boolean",
  json: (cell) => typeof cell === "object",
};

/** This function gives the faults of the rows of a catalog, as the catalog of the catalog describes them. */
function rowFaults(catalog: Catalog): string[] {
  const rows = catalogRows(catalog);
  const faults: string[] = [];
  for (const [name, own] of Object.entries(rows) as [CatalogTableName, readonly CatalogRow[]][]) {
    const described = new Map(columnsOf(name).map((column) => [column.stored, column]));
    for (const { id, cells } of own) {
      for (const [key, cell] of Object.entries(cells)) {
        const column = described.get(key);
        if (column === undefined) faults.push(`${name} ${id}: no column ${key}`);
        else if (TYPES[column.type]?.(cell) !== true) faults.push(`${name} ${id}: ${key} is not ${column.type}`);
        else if (column.type === "ref") {
          const target = links.find((link) => link.id === column.link)?.left.table;
          const stored = tables.find((table) => table.id === target)?.stored as CatalogTableName;
          if (!rows[stored].some((row) => row.id === cell)) faults.push(`${name} ${id}: ${key} names no row`);
        }
      }
      for (const column of described.values()) if (column.required === true && cells[column.stored] === undefined) faults.push(`${name} ${id}: ${column.stored} is empty`);
    }
  }
  return faults;
}

/** This function makes the records again from the rows. A field that has no cell is then missing. */
function recordsOf(workspace: string, rows: ReturnType<typeof catalogRows>): unknown {
  const common = ({ id, cells: { changedBy, changedAt, ...cells } }: CatalogRow) => ({ ...cells, id, ...(changedBy === undefined ? {} : { changed: { by: changedBy, at: changedAt } }) });
  const side = (table: unknown, name: unknown) => ({ table, ...(name === undefined ? {} : { name }) });
  return {
    workspace,
    tables: rows["catalog-tables"].map(common),
    columns: rows["catalog-columns"].map(common),
    links: rows["catalog-links"].map((row) => {
      const { left, leftName, right, rightName, ...rest } = common(row) as Record<string, unknown>;
      return { ...rest, left: side(left, leftName), right: side(right, rightName) };
    }),
  };
}

describe("the catalog of the catalog", () => {
  it("passes the same checks and the same schema as each other catalog", () => {
    expect(checkCatalog(CATALOG_OF_CATALOG)).toEqual({ ok: true, problems: [] });
    expect(CatalogSchema.safeParse(CATALOG_OF_CATALOG).error).toBeUndefined();
  });

  it("has one table for each collection, with a reserved name", () => {
    expect(tables.map(({ stored }) => stored)).toEqual(["catalog-tables", "catalog-columns", "catalog-links"]);
    for (const { name } of tables) expect(name.startsWith(CATALOG_PREFIX)).toBe(true);
  });

  it("keeps its ids, because a stored query reads them", () => {
    expect([...tables, ...links].map(({ id }) => id)).toMatchInlineSnapshot(`
      [
        "tbl-tables0000",
        "tbl-columns000",
        "tbl-links00000",
        "lnk-tlink00000",
        "lnk-ctable0000",
        "lnk-clink00000",
        "lnk-lleft00000",
        "lnk-lright0000",
      ]
    `);
    expect(columns.map(({ id }) => id)).toMatchInlineSnapshot(`
      [
        "col-tname00000",
        "col-ttitle0000",
        "col-tkind00000",
        "col-tstored000",
        "col-tlink00000",
        "col-tquery0000",
        "col-tdropped00",
        "col-tby0000000",
        "col-tat0000000",
        "col-tchangedby",
        "col-tchangedat",
        "col-ctable0000",
        "col-cname00000",
        "col-cstored000",
        "col-ctype00000",
        "col-corder0000",
        "col-crequired0",
        "col-clink00000",
        "col-cside00000",
        "col-cresult000",
        "col-cprogram00",
        "col-cdropped00",
        "col-cby0000000",
        "col-cat0000000",
        "col-cchangedby",
        "col-cchangedat",
        "col-lcardinali",
        "col-lleft00000",
        "col-lleftname0",
        "col-lright0000",
        "col-lrightname",
        "col-londelete0",
        "col-ldropped00",
        "col-lby0000000",
        "col-lat0000000",
        "col-lchangedby",
        "col-lchangedat",
      ]
    `);
  });

  it("describes its links: a table has its columns, and a link has its ref columns and its join table", () => {
    const words = links.map(({ left, right }: LinkRecord) => `${tables.find(({ id }) => id === left.table)?.name}.${left.name} -> ${tables.find(({ id }) => id === right.table)?.name}`);
    expect(words).toEqual([
      "catalog-links.joinTables -> catalog-tables",
      "catalog-tables.columns -> catalog-columns",
      "catalog-links.refColumns -> catalog-columns",
      "catalog-tables.leftLinks -> catalog-links",
      "catalog-tables.rightLinks -> catalog-links",
    ]);
  });

  it("describes its own rows", () => {
    expect(rowFaults(CATALOG_OF_CATALOG)).toEqual([]);
  });

  it("describes each row of a random catalog, and no field of a record is lost", () => {
    fc.assert(
      fc.property(catalogs, (catalog) => {
        expect(rowFaults(catalog)).toEqual([]);
        expect(recordsOf(catalog.workspace, catalogRows(catalog))).toEqual(catalog);
      }),
      { seed: seedOf("datastore: the rows of a catalog"), numRuns: 200 },
    );
  });
});
