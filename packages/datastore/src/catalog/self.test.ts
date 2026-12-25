/**
 * The tests of the catalog of the catalog: it passes the same checks, and its tables describe each record of a catalog.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { catalogs } from "../../test/arbitraries.js";
import { fullShapeCatalogs, shapeCatalogs } from "../../test/shapes.js";
import { CatalogSchema } from "../types.js";
import { catalogOfRows } from "./algebra.js";
import { checkCatalog } from "./check.js";
import { CATALOG_PREFIX, type Catalog, type ColumnRecord, type LinkRecord } from "./records.js";
import { CATALOG_OF_CATALOG, catalogRows, type CatalogCell, type CatalogRow, type CatalogTableName } from "./self.js";
import { COLLECTION_NAMES } from "./shapes.js";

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

describe("the catalog of the catalog", () => {
  it("passes the same checks and the same schema as each other catalog", () => {
    expect(checkCatalog(CATALOG_OF_CATALOG)).toEqual({ ok: true, problems: [] });
    expect(CatalogSchema.safeParse(CATALOG_OF_CATALOG).error).toBeUndefined();
  });

  it("has one table for each collection, with a reserved name", () => {
    expect(tables.map(({ stored }) => stored)).toEqual(COLLECTION_NAMES.map((collection) => `catalog-${collection}`));
    for (const { name } of tables) expect(name.startsWith(CATALOG_PREFIX)).toBe(true);
  });

  it("keeps its ids, because a stored query reads them", () => {
    expect([...tables, ...links].map(({ id }) => id)).toMatchInlineSnapshot(`
      [
        "tbl-tables0000",
        "tbl-columns000",
        "tbl-links00000",
        "tbl-namespaces",
        "tbl-containers",
        "tbl-fields0000",
        "tbl-keys000000",
        "tbl-indexes000",
        "tbl-rules00000",
        "tbl-relations0",
        "tbl-features00",
        "lnk-tlink00000",
        "lnk-tnamespace",
        "lnk-ctable0000",
        "lnk-clink00000",
        "lnk-lleft00000",
        "lnk-lright0000",
        "lnk-cnnamespac",
        "lnk-fdcontaine",
        "lnk-fdparent00",
        "lnk-fdof000000",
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
        "col-tnamespace",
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
        "col-nsname0000",
        "col-nsstored00",
        "col-nsdropped0",
        "col-nsby000000",
        "col-nsat000000",
        "col-nschangedb",
        "col-nschangeda",
        "col-cnnamespac",
        "col-cnshape000",
        "col-cnname0000",
        "col-cntitle000",
        "col-cnstored00",
        "col-cntimelimi",
        "col-cnsizelimi",
        "col-cntimefiel",
        "col-cnkeypatte",
        "col-cnvaluetyp",
        "col-cntypes000",
        "col-cnmaxbytes",
        "col-cnversions",
        "col-cnsummarys",
        "col-cndropped0",
        "col-cnby000000",
        "col-cnat000000",
        "col-cnchangedb",
        "col-cnchangeda",
        "col-fdcontaine",
        "col-fdparent00",
        "col-fdkind0000",
        "col-fdname0000",
        "col-fdstored00",
        "col-fdvalue000",
        "col-fdof000000",
        "col-fdoperatio",
        "col-fdorder000",
        "col-fdrequired",
        "col-fddropped0",
        "col-fdby000000",
        "col-fdat000000",
        "col-fdchangedb",
        "col-fdchangeda",
        "col-kycontaine",
        "col-kyname0000",
        "col-kyfields00",
        "col-kyprimary0",
        "col-kydropped0",
        "col-kyby000000",
        "col-kyat000000",
        "col-kychangedb",
        "col-kychangeda",
        "col-ixcontaine",
        "col-ixname0000",
        "col-ixfields00",
        "col-ixkind0000",
        "col-ixmodel000",
        "col-ixdropped0",
        "col-ixby000000",
        "col-ixat000000",
        "col-ixchangedb",
        "col-ixchangeda",
        "col-rucontaine",
        "col-runame0000",
        "col-rufield000",
        "col-ruschema00",
        "col-rudropped0",
        "col-ruby000000",
        "col-ruat000000",
        "col-ruchangedb",
        "col-ruchangeda",
        "col-rename0000",
        "col-releftcont",
        "col-releftpart",
        "col-rerightcon",
        "col-rerightpar",
        "col-revia00000",
        "col-recardinal",
        "col-redropped0",
        "col-reby000000",
        "col-reat000000",
        "col-rechangedb",
        "col-rechangeda",
        "col-ftkind0000",
        "col-ftcontaine",
        "col-ftname0000",
        "col-ftstored00",
        "col-ftdialect0",
        "col-fttext0000",
        "col-fthead0000",
        "col-ftoptions0",
        "col-fttype0000",
        "col-ftkept0000",
        "col-ftunique00",
        "col-ftwhere000",
        "col-ftevent000",
        "col-ftsequence",
        "col-ftroutine0",
        "col-ftargument",
        "col-ftposition",
        "col-ftdropped0",
        "col-ftby000000",
        "col-ftat000000",
        "col-ftchangedb",
        "col-ftchangeda",
      ]
    `);
  });

  it("describes its links: a table has its columns, and a link has its ref columns and its join table", () => {
    const words = links.map(({ left, right }: LinkRecord) => `${tables.find(({ id }) => id === left.table)?.name}.${left.name} -> ${tables.find(({ id }) => id === right.table)?.name}`);
    expect(words).toEqual([
      "catalog-links.joinTables -> catalog-tables",
      "catalog-namespaces.tables -> catalog-tables",
      "catalog-tables.columns -> catalog-columns",
      "catalog-links.refColumns -> catalog-columns",
      "catalog-tables.leftLinks -> catalog-links",
      "catalog-tables.rightLinks -> catalog-links",
      "catalog-namespaces.containers -> catalog-containers",
      "catalog-containers.fields -> catalog-fields",
      "catalog-fields.fields -> catalog-fields",
      "catalog-fields.usedBy -> catalog-fields",
    ]);
  });

  it("describes its own rows", () => {
    expect(rowFaults(CATALOG_OF_CATALOG)).toEqual([]);
  });

  it("describes each row of a random catalog, and catalogOfRows reads the same catalog back", () => {
    fc.assert(
      fc.property(fc.oneof(catalogs, shapeCatalogs, fullShapeCatalogs), (catalog) => {
        expect(rowFaults(catalog)).toEqual([]);
        expect(catalogOfRows(catalog.workspace, catalogRows(catalog))).toEqual({ tag: "ok", value: catalog });
      }),
      { seed: seedOf("datastore: the rows of a catalog"), numRuns: 200 },
    );
  });

  it("reads the rows of an older store, which has no table for the newer collections", () => {
    const { "catalog-tables": own, "catalog-columns": cells, "catalog-links": ends } = catalogRows(CATALOG_OF_CATALOG);
    expect(catalogOfRows(CATALOG_OF_CATALOG.workspace, { "catalog-tables": own, "catalog-columns": cells, "catalog-links": ends })).toEqual({ tag: "ok", value: CATALOG_OF_CATALOG });
    expect(catalogOfRows("empty", {})).toEqual({ tag: "ok", value: { workspace: "empty", tables: [], columns: [], links: [] } });
  });

  it("gives the problems of rows that are no catalog: a bad field, and a broken rule", () => {
    const rows = catalogRows(CATALOG_OF_CATALOG);
    const bad = catalogOfRows("w", { ...rows, "catalog-tables": [{ id: "tables", cells: { name: "x" } }] });
    expect(bad).toMatchObject({ tag: "err", error: expect.arrayContaining([expect.objectContaining({ code: "BAD_CATALOG" })]) });
    const broken = catalogOfRows("w", { ...rows, "catalog-links": [] });
    expect(broken).toMatchObject({ tag: "err", error: expect.arrayContaining([expect.objectContaining({ code: "BROKEN_RULE" })]) });
  });
});
