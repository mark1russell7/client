# @procedures/datastore

[![npm](https://img.shields.io/npm/v/@procedures/datastore?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/datastore)

The catalog of a datastore as data. The catalog tells which tables, columns and links a store has. This package has the form of its records and the checks of its rules. It has no store.

## Install

```bash
pnpm add @procedures/datastore @procedures/client
```

A host registers the procedure with `createRegistry(datastoreModule)`, or with `import "@procedures/datastore/register"` for the global registry. The package root and `./module` register nothing.

## The records

A catalog has three collections: `tables`, `columns` and `links`.

- The `id` is the identity of a record, and it does not change. Each reference in a record, a query or a formula is an id.
- The `name` is for a person, and it can change. A rename writes one record.
- The `stored` name is the key in the store, and it does not change. Thus a rename writes no row.
- A drop sets `dropped`, and the record stays. Thus the catalog does not give its id or its stored name again.

A view is a table record with a query, and a formula is a column record with a program. The join table of a link from many to many is a table record of the kind `join`.

## The rules

| Rule | What it holds |
| --- | --- |
| C1 | Each id is in the catalog one time. |
| C2 | A live name is in its table one time, with the names of the link sides. A capital letter makes no difference. |
| C3 | A stored name is given one time, also after a drop. |
| C4 | The table of each live column is live. |
| C5 | A `ref` column names a live link and its side. No other column does. |
| C6 | Each side of a live link names a live table. |
| C7 | A link has the correct number of `ref` columns, join tables and side names. |
| C8 | The delete rule agrees with the cardinality and with a `required` column. |
| C9 | A view and a formula read only live ids. |

```ts
import { checkCatalog, type Catalog } from "@procedures/datastore/catalog";

const catalog: Catalog = {
  workspace: "garden",
  tables: [{ id: "tbl-plants0000", name: "plants", title: "Plants", kind: "table", stored: "plants" }],
  columns: [
    { id: "col-name000000", table: "tbl-plants0000", name: "name", stored: "name", type: "text", order: 0 },
    { id: "col-label00000", table: "tbl-plants0000", name: "Name", stored: "label", type: "text", order: 1 },
  ],
  links: [],
};

checkCatalog(catalog).problems[0];
// { rule: "C2", record: "col-label00000", path: ["columns", 1, "name"], pointer: "/columns/1/name", message: "..." }
```

`CATALOG_RULES` gives the text of each rule.

## The catalog of the catalog

`CATALOG_OF_CATALOG` describes the three collections in the form of each other catalog: the tables `catalog-tables`, `catalog-columns` and `catalog-links`. It passes the same checks. `catalogRows` gives the records of a catalog as rows of these tables.

## The procedure

| Procedure | Input | What it does |
| --- | --- | --- |
| `datastore.catalog.check` | `{ catalog }` | It gives `{ ok, problems }`. Each problem has its rule, its record, its path and a message. |

A broken rule is an answer, not an error. A record of a wrong form is an input error.

## Telemetry

Each call has a span with the name of the procedure, in the scope `@procedures/datastore`. The histogram `procedures.datastore.duration` holds the duration of each call. Its count gives the rate, and its points with `error.type` give the errors. A failure also emits one log record in the trace.

The attribute `procedures.datastore.outcome` is `ok`, `problems` or `error`. The span also has the count of the problems and the rules that the catalog breaks. No span, point or log record holds a name or an id of the catalog.
