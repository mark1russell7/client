# @procedures/datastore

[![npm](https://img.shields.io/npm/v/@procedures/datastore?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/datastore)

A datastore as data: its catalog, and the contract of a store. The catalog tells which tables, columns and links a store has. The contract tells what a store can do, and one set of tests proves it for each store.

| Entry | What it has |
| --- | --- |
| `./access` | The access rules of a store: the rights of a person in the store, in a container and in a field. It operates in a browser. |
| `./blob` | The common part of the adapters that keep files, and the bridge from an upload to a file. It operates in Node.js, and it needs `@mark1russell7/backup`. |
| `./catalog` | The records of a catalog, the checks of its rules, and its typed changes with undo. |
| `./contract` | The capability list, the interface of an adapter, `openDatastore`, and the live queries: their format, their apply rule and their transports. |
| `./define` | The part of a catalog that a reader sees, the names in a document, and the changes of a define form. It operates in a browser. |
| `./definition-text` | The definitions of a catalog as a text in GraphQL, SQL or JSON Schema, and the typed changes of a new text. |
| `./duckdb` | An adapter that keeps the tables of a catalog in a DuckDB database, and reads Parquet, CSV and JSON files as tables. The caller gives an instance of `@duckdb/node-api`. |
| `./entries` | The save and the delete of documents, keys and files that a person changes on a page. It operates in a browser. |
| `./etcd` | An adapter that keeps keys in etcd. It operates in Node.js. |
| `./events` | An adapter that gives an event log as tables. It reads the log of `@procedures/eventlog`, or an other log with the same form. |
| `./eventlog` | A source of a live query over the durable log of `@procedures/eventlog`. A reader resumes after a restart of the host. |
| `./faults` | The reasons for which a store does not answer, in words for a person. It operates in a browser. |
| `./file-cell` | The client part of a file column: the upload after a drop, the read of a file, and the safe types of a view. It operates in a browser. |
| `./folder` | An adapter that keeps files in a folder of the host. It operates in Node.js, and it needs `@mark1russell7/backup`, `@mark1russell7/sqlite` and `@procedures/fs`. |
| `./graph` | An adapter that keeps the tables of a catalog as a graph, and follows links many steps. Its store on SQLite operates in Node.js, and it needs `@mark1russell7/sqlite`. |
| `./frames` | The frames of the answers of a store: pages, large results, the bytes of a file, and the tables of the containers. It operates in a browser. |
| `./graphql` | An adapter that gives a GraphQL service as tables, and the import of its schema. |
| `./graphql-face` | The GraphQL schema of an open store for a caller, and the answer of a GraphQL request. |
| `./import` | The definitions of a store that exists as catalog records, and the drift check. Its readers are `./import/sqlite` and `./import/mongo`, and they operate in Node.js. |
| `./live` | The apply rule of a live query, with no package. It is for a page that has its own transport. |
| `./memory` | An adapter that keeps its rows, keys and files in memory. |
| `./migrate` | The plan of a change of a live store, and the run of a plan with a stop and a way back. |
| `./mongo` | An adapter that keeps the tables of a catalog in one MongoDB database. It operates in Node.js, and it needs `@procedures/mongo` and `mongodb`. |
| `./move` | The move from schema documents to a catalog, and back. |
| `./mysql` | An adapter that keeps the tables of a catalog in one database of MySQL or MariaDB. The caller gives a pool of `mysql2`. |
| `./postgres` | An adapter that keeps the tables of a catalog in one schema of Postgres, and the tables of each namespace in a schema of their own. The caller gives a pool of `pg`. |
| `./query-text` | The plan of a query in words for a person. It operates in a browser. |
| `./redis` | An adapter that keeps keys in Redis or Valkey. The caller gives the connection. |
| `./s3` | An adapter that keeps files in a bucket with the S3 interface. It operates in Node.js, and it needs `@mark1russell7/backup` and `polite-crawler`. |
| `./series` | An adapter that gives values over time as tables, for example the metrics of `@procedures/sink`. |
| `./source` | The common part of the adapters of others: the import of their definitions, and the reads in pages. |
| `./sql` | The SQL layer of the SQL adapters, for an adapter of a different SQL store. |
| `./sqlite` | An adapter that keeps the tables and the keys of a catalog in one SQLite file. It operates in Node.js, and it needs `@mark1russell7/sqlite`. |
| `./sqlite-file` | A SQLite file as a full store of a host, with its keys, documents and files. It operates in Node.js, and it needs the packages of `./folder`. |
| `./testing` | The contract tests. They operate in Node.js, and they need `@mark1russell7/rigor-testkit`. |
| `./time` | The pages of an event log and of a series, with the newest entry first, and a log with only the events that a reader sees. It operates in a browser. |

## Install

```bash
pnpm add @procedures/datastore @procedures/client
```

A host registers the procedures with `createRegistry(createDatastoreModule({ storeOf }))`. `datastoreModule` is the module with no store, and `import "@procedures/datastore/register"` puts it in the global registry. The package root and `./module` register nothing.

## The records

A catalog has three collections for tables: `tables`, `columns` and `links`. It can have seven more for a store of any shape.

- The `id` is the identity of a record, and it does not change. Each reference in a record, a query or a formula is an id.
- The `name` is for a person, and it can change. A rename writes one record.
- The `stored` name is the key in the store, and it does not change. Thus a rename writes no row.
- A drop sets `dropped`, and the record stays. Thus the catalog does not give its id or its stored name again.

A view is a table record with a query, and a formula is a column record with a program. The join table of a link from many to many is a table record of the kind `join`.

## A store of any shape

A store holds namespaces, a namespace holds containers, and each container has one shape. The table is the first shape. A catalog with tables only has no new list, and it operates as before.

| Collection | What one record is |
| --- | --- |
| `namespaces` | A group of containers with their own names, for example a schema or a database. |
| `containers` | One container of the shape `document`, `key`, `file`, `graph`, `graphql`, `event` or `time`, with its settings. |
| `fields` | One field of a container. It can have a parent, so an object and a list of objects hold nested fields. |
| `keys` | Columns or fields whose values are in the container one time. |
| `indexes` | Columns or fields that a read finds fast, by their order, their words or their nearest vectors. |
| `rules` | A JSON Schema for a value, or for the full record. |
| `relations` | A relation between two containers of any shape. |

- `SHAPE_FORMS` tells as data which settings, fields and parts each shape permits. The check refuses a different record.
- `containersOf`, `fieldsOf` and `relationsOf` give the records of all shapes in one form. A caller reads a table as each other container.
- A key, an index and a rule can also name a table and its columns.
- A table can have a namespace too, and `move-record` moves it. The names of the tables stay unique in the full catalog, because a query names a table with no namespace.

```ts
const shop: Catalog = {
  ...catalog,
  containers: [
    { id: "ctr-visits0000", shape: "key", name: "visits", title: "Visits", stored: "visits", keyPattern: "^day:", valueType: { type: "number" }, timeLimit: { seconds: 86_400 } },
    { id: "ctr-photos0000", shape: "file", name: "photos", title: "Photos", stored: "photos", types: ["image/*"], maxBytes: 5_000_000 },
  ],
  rules: [{ id: "rul-short00000", container: "tbl-plants0000", name: "short", field: "col-name000000", schema: { type: "string", maxLength: 80 } }],
};
```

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
| S1 | A shape permits each record, each setting and each part of its container. |
| S2 | A live name is in its place one time. |
| S3 | A live stored name is in its place one time. |
| S4 | Each reference names a live record of the correct kind. |
| S5 | A nested field is in a field that can hold it, with no loop. |
| S6 | A key and an index have different fields with a value, and a rule and a pattern are readable. |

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

## The changes

A change is data with a kind in the field `op`. The examples use a `catalog` that follows the rules. `applyChanges` applies a list of changes and gives the new catalog. Each change gives a catalog that follows the rules, or the list changes nothing and each problem has a code.

| Record | Changes |
| --- | --- |
| Table | `add-table`, `rename-table`, `drop-table` |
| View | `add-view`, `set-view`, and the rename and the drop of a table |
| Column | `add-column`, `rename-column`, `set-column`, `move-column`, `drop-column` |
| Link | `add-link`, `add-many-link`, `rename-end`, `set-link`, `drop-link` |
| Container, field, key, index, rule, relation, namespace | `add-record`, `edit-record`, `rename-record`, `move-record`, `drop-record` |
| Each record | `restore`, `set-records` |

- A rename writes one record. It changes no row, no query and no formula, because they hold ids.
- A drop keeps the record and its cells. `restore` gives them back.
- A drop of a record that a view or a formula reads is refused. The problem `HAS_READERS` names each reader.
- A link makes and drops its `ref` columns and its join table.
- The five changes `*-record` are the same for each shape. `SHAPE_FORMS` tells what they permit, so no adapter has a change of its own.
- A drop of a container drops its fields, keys, indexes and rules. One undo gives them all back.
- A change can have a `stamp`: the person and the time that the records keep.
- `set-records` writes whole records. It is for a difference that no other change can say.

```ts
import { applyChanges, undoChanges, type SchemaChange } from "@procedures/datastore/catalog";

const changes: SchemaChange[] = [{ op: "rename-column", column: "col-name000000", name: "species" }];

const after = applyChanges(catalog, changes); // { tag: "ok", value: the new catalog }
const undo = undoChanges(catalog, changes); // { tag: "ok", value: [{ op: "rename-column", column: "col-name000000", name: "name" }] }
```

The undo gives each record back as it was. A record that the list made stays as a dropped record. An undo does not remove a stamp.

## Versions and proposals

`schemaAlgebra` is the change algebra of a catalog for the entry `/versions` of `@mark1russell7/coeval`. That entry has the versions, the replay and the proposals. A proposal has one decision for each change, so a person can keep some changes of an agent and drop the others.

```ts
import { changeWords, decide, firstChanges, replayAt } from "@mark1russell7/coeval/versions";
import { schemaAlgebra } from "@procedures/datastore/catalog";

const algebra = schemaAlgebra("garden");
const first = { version: 1, changes: firstChanges(algebra, catalog) };
const second = { version: 2, changes };

replayAt(algebra, [first, second], 2); // the catalog at version 2
changeWords(algebra, catalog, changes); // ['Rename the column "name" of "plants" to "species"']
decide(algebra, { version: 1, doc: catalog }, { base: 1, changes }, [0]); // the catalog with the kept changes, and the changes of the next version
```

The order of the records in a collection has no meaning, and a replay can give a different order.

## The catalog of the catalog

`CATALOG_OF_CATALOG` describes the ten collections in the form of each other catalog, for example the tables `catalog-tables` and `catalog-containers`. It passes the same checks. `catalogRows` gives the records of a catalog as rows of these tables.

`catalogOfRows` reads the catalog back from the rows of a store. It gives the catalog, or the problems of its records. A store of an older version has fewer of these tables, and `catalogOfRows` accepts its rows.

## Move the schema documents

A schema document is the older form of the schema of a table: one document for each table, with the names as the identity. `catalogOfSchemas` makes a catalog from the documents of one workspace, and `schemasOfCatalog` makes the same documents again.

```ts
import { catalogOfSchemas, schemasOfCatalog } from "@procedures/datastore/move";

const moved = catalogOfSchemas("garden", [
  { kind: "table-schema", table: "plants", title: "Plants", workspace: "garden", fields: [{ name: "label", type: "text" }], by: "ada", at: "2026-01-02T03:04:05Z" },
]);

moved.counts; // { documents: 1, tables: 1, columns: 1, links: 0, refusals: 0 }
if (moved.catalog) schemasOfCatalog(moved.catalog).documents; // The same documents
```

- The functions read and write no store, so a call is a dry run. The counts are in each answer, also when the move stops.
- The stored name of each record is the name in the document. Thus the move changes no row.
- The id of a record comes from a hash of the workspace, the table and the column. A second run gives the same ids.
- A `ref` field becomes a link from one to many. The names in a formula become ids.
- A refusal has a code, a path and a message. Only a move with no refusal gives a catalog.

| Code | The reason |
| --- | --- |
| `UNKNOWN_FIELD` | The document has a field with no place in the catalog. |
| `BAD_FORM` | A field is missing, or its value has a wrong form. |
| `OTHER_WORKSPACE` | The document is of a different workspace. |
| `RESERVED_NAME` | The name of the table starts with `catalog-`. |
| `MISSING_TABLE` | A `ref` field points to a table with no document. |
| `MISSING_COLUMN` | A formula reads a column that its table does not have. |
| `BROKEN_RULE` | The catalog breaks one of its rules, C1 to C9 or S1 to S6. |
| `NO_PLACE` | Only for `schemasOfCatalog`: the documents have no place for a record or a field. |

`schemasOfCatalog` loses no field. `catalogOfSchemas` gives the same records again from its documents, or the answer has one refusal for each record or field that the documents cannot hold:

- a dropped record, a view, and a link that is not from one to many
- a name that is not the stored name
- the fields `by`, `at` and `changed` of a column or a link
- an `id`, an `order` or a name of the left side of a link, when the move gives a different value

Thus a catalog with random ids does not go back to documents. The place of a record in its list is not data, so the move does not keep it.

## The capability list

Each adapter gives a capability list: one line for each of the 81 capabilities. A line has a level, the words of how, and the evidence.

- `store`: the store does the work.
- `core`: the core of this package does the work, on 10,000 rows at most.
- `none`: no program does it. The datastore refuses a call that needs it, with the reason.

| Group | Capabilities |
| --- | --- |
| Read | `filter`, `totals`, `link`, `full-join`, `sets`, `path`, `nested`, `search`, `vector` |
| Write | `commit`, `version`, `values`, `unique`, `keys` |
| Transaction | `one-record`, `one-container`, `snapshot`, `serial` |
| Live | `feed`, `kept` |
| Speed | `index`, `explain` |
| Define | `define-namespace`, `define-container`, `define-field`, `define-type`, `define-rename`, `define-move`, `define-drop`, `define-key`, `define-index`, `define-rule`, `define-link`, `define-relation` |
| Key | `key-value`, `key-scan`, `key-expiry`, `key-swap`, `key-count`, `key-feed` |
| File | `file-value`, `file-range`, `file-list`, `file-versions`, `file-expiry`, `file-swap`, `file-grace`, `file-feed` |
| Document | `document-value`, `document-list`, `document-swap`, `document-key`, `document-guard`, `document-index`, `document-search`, `document-expiry`, `document-size`, `document-time` |
| Nodes and edges | `graph-value`, `graph-ends`, `graph-list`, `graph-swap`, `graph-key`, `graph-index` |
| Shape | `event-rows`, `time-rows`, `type-rows` |
| Feature | `feature-table`, `feature-view`, `feature-kept-view`, `feature-check`, `feature-generated`, `feature-sequence`, `feature-index`, `feature-partial-index`, `feature-partition`, `feature-trigger`, `feature-routine`, `feature-type` |
| Native | `native-read`, `native-write` |

[`CAPABILITIES.md`](https://github.com/mark1russell7/client/blob/main/packages/datastore/CAPABILITIES.md) has the level of each line for each adapter. Its levels come from the results of the contract tests.

- Some lines are built on other lines. For example, `define-key` needs `commit` and `unique`. `builtOn` gives all lines below a line, and a list with a missing one is a bad list.
- A batch needs the smallest level of a transaction that holds it: `one-record`, `one-container` or `commit`.
- A change of the catalog needs `commit` and the definition lines of its records. `changeNeeds` gives them for two catalogs.

The core can do 20 lines: `filter`, `totals`, `link`, `full-join`, `sets`, `nested`, `search`, `vector`, `values`, `unique`, `keys` and nine definition lines. Its checks of a write are correct when one datastore writes to the store. An adapter of a shared store does them in its commit, or its level is `none`.

## Open a store

```ts
import { openDatastore } from "@procedures/datastore/contract";
import { memoryAdapter } from "@procedures/datastore/memory";

const store = openDatastore({ catalog, adapter: memoryAdapter() });

await store.collection("plants").set("p1", { id: "p1", values: { name: "Fern" } });
await store.query({ format: "query/1", from: { table: "plants" }, order: [{ column: "plants.name" }] });
```

- `collection` gives a `CollectionStorage` of `@procedures/collections` for a table. A row has its cells by stored name, so a rename changes no row.
- `write` writes rows of many tables in one commit, and follows the delete rule of each link.
- `query` gives the result of a `query/1` document of `@mark1russell7/coeval`, with the names of a person. The planner splits it between the store and the core. A `ref` column joins the `_id` of its table, or a `ref` column of the same table.
- `explain` gives the plan of a query: the program that does each step. It reads no row.
- `search` gives the best rows of an index, by words or by the nearest vectors.
- `keySpace`, `bucket` and `documents` give the keys, the files and the documents of a container.
- `data` gives one set of operations for a table, and for a container of keys, documents or files. `transact` writes many records as one transaction.
- `change` changes the catalog. The option `changes` gives the language of the changes: `schemaAlgebra` of the entry `./catalog`.
- An optional column and a type that accepts each old cell, for example a date that becomes a text, read no row. Thus they operate on a table of each size.
- A change that makes a rule stricter reads the rows of its table. The core reads 10,000 rows at most, so a larger table gives the code `TOO_MANY_ROWS`. A row that breaks the new rule refuses the change, and the field `rows` names it. The core does this for the rules that it holds.

### Keys and files

A container of each other shape has its data next to the tables, or in a store of its own.

| Adapter | Tables | Keys | Files | Documents | Nodes and edges |
| --- | --- | --- | --- | --- | --- |
| `./memory` | Yes | Yes | Yes | Yes | No |
| `./mongo` | Yes | No | No | Yes | No |
| `./graph` | Yes | No | No | No | Yes |
| `./sqlite` | Yes | Yes | No | No | No |
| `./postgres`, `./mysql`, `./duckdb` | Yes | No | No | No | No |
| `./redis`, `./etcd` | No | Yes | No | No | No |
| `./folder`, `./s3` | No | No | Yes | No | No |

An adapter refuses a change that adds a container of a shape that it does not keep.

```ts
const shopStore = openDatastore({ catalog: shop, adapter: memoryAdapter() });

const visits = shopStore.keySpace("visits");
await visits.add("day:2026-03-01", 1); // 1
await visits.get("day:2026-03-01"); // { value: 1, version: "..." }

const photos = shopStore.bucket("photos");
await photos.put("fern.png", bytes, { type: "image/png" });
await photos.get("fern.png", { range: { start: 0, end: 8 } });
```

- The core checks the pattern of a key, the type of a value, the type and the size of a file, and the time limit. An adapter gets only a good call.
- `set` with an `expectedVersion` refuses a write over a newer value.
- A list gives one page of 1,000 names at most. `after` gives the next page.
- `observe` tells each change of a key or a file to a listener. It needs `key-feed` or `file-feed`.
- `delete` of a file with `graceSeconds` keeps the bytes for that time, and `restore` gives the file back.
- `sweep` removes the bytes of the files whose time ended. A host starts it from time to time.
- The procedures `datastore.key.*` and `datastore.bucket.*` do the same for a caller in a different process.
- `stream` gives a file in chunks of one version. A newer version stops the stream with a `VersionConflictError`.
- A container of the shape `graphql` is a description only. An open datastore has no data for it, and it refuses a change that adds one.

### Rows of the files

Each container of the shape `file` is also a table of a query. A row is one file, and it has no bytes. A store with files needs no code for it.

```ts
await shopStore.query({
  format: "query/1",
  from: { table: "photos" },
  where: { "photos.folder": "2026" },
  order: [{ column: "photos.size", direction: "desc" }],
  limit: 10,
});
```

- The columns are `name`, `folder`, `type`, `size`, `time` and `metadata`. The folder is the part of the name before the last `/`.
- Add a field to the container for a key of the metadata. It becomes a column, and a query can join it to the `_id` of a table.
- A filter on the name or the folder goes to the bucket as a prefix. The core does each other filter.
- A row links to its file when a column of a table has the name of the file. Join that column to `photos._id`.
- A store that keeps files and no tables answers such a query too, for example a folder or a store with the S3 interface. The core does the steps.
- The table is read-only. Write a file through its bucket.
- A metadata text that is not of the type of its column is an empty cell of a query.

### Documents

A container of the shape `document` keeps nested documents. The MongoDB adapter and the memory adapter have it.

```ts
const orders: Catalog = {
  workspace: "shop",
  tables: [],
  columns: [],
  links: [],
  containers: [{ id: "ctr-orders0000", shape: "document", name: "orders", title: "Orders", stored: "orders" }],
  fields: [
    { id: "fld-buyer00000", container: "ctr-orders0000", kind: "field", name: "buyer", stored: "buyer", value: { type: "object" }, required: true, order: 0 },
    { id: "fld-mail000000", container: "ctr-orders0000", kind: "field", name: "mail", stored: "mail", value: { type: "string" }, parent: "fld-buyer00000", order: 0 },
    { id: "fld-note000000", container: "ctr-orders0000", kind: "field", name: "note", stored: "note", value: { type: "string" }, order: 1 },
  ],
  keys: [{ id: "key-mail000000", container: "ctr-orders0000", name: "mail", fields: ["fld-mail000000"] }],
  indexes: [{ id: "idx-note000000", container: "ctr-orders0000", name: "note", fields: ["fld-note000000"], kind: "text" }],
};

const documents = openDatastore({ catalog: orders, adapter: memoryAdapter() }).documents("orders");
await documents.set("o1", { buyer: { mail: "a@example.org" }, note: "Two ferns" });
await documents.search("ferns"); // [{ id: "o1", value: { ... }, version: "..." }]
await documents.set("o2", { buyer: { mail: 5 } }); // The refusal BAD_ROWS
```

- The keys of a value are the stored names of the fields. A level with one field record or more permits no other name. A level with none permits each name.
- The value `null` is an empty value. A field with the flag `required` refuses it, and a key does not hold it.
- The core checks each document before the store gets it. A store with the line `document-guard` also has a validator, so it refuses a bad document of a different program.
- A name of the first level does not start with `_` or `$`. The store has its own fields with such names.
- `expectedVersion` refuses a write over a newer document, and `null` is for no document.

Three settings of a container give its documents an end or an order.

| Setting | What it does |
| --- | --- |
| `timeLimit` | A document goes after a time. The time starts at the write, or at a field with a date. |
| `sizeLimit` | The container keeps its newest documents. The oldest ones go when a new one has no place. |
| `timeField` | The store keeps the documents in the order of this field, and `span` reads a part of the time. |

- A container with a `sizeLimit` or a `timeField` writes a document one time. It has no delete of one document. It gets the setting when it is made.
- A container with a `timeField` has no key and no index of the words.
- A stricter change reads the documents of its container, 10,000 at most. The answer names each document that breaks the new rule.

### Documents over keys

An adapter with keys and no documents can give documents with `keyDocuments` of `./contract`. Each document is the JSON value of a key. It has the version and the time limit of the key.

```ts
import { KEY_DOCUMENT_LINES, keyDocuments } from "@procedures/datastore/contract";

const keys = sqliteAdapter({ catalog, path });
const adapter = { ...keys, capabilities: { ...keys.capabilities, ...KEY_DOCUMENT_LINES }, documents: (container) => keyDocuments(keys.keySpace(container)) };
```

### A query of documents

`Documents.query` gives the rows of a `document-query/1` document. It has the steps of `query/1`, and it adds paths and lists.

```ts
await documents.query({
  format: "document-query/1",
  lists: [{ path: "doc.lines", as: "line" }],
  where: { "doc.buyer.city": "Bern" },
  group: { by: ["line.sku"], totals: [{ as: "pieces", fn: "sum", column: "line.count" }] },
  order: [{ column: "pieces", direction: "desc" }],
  select: [{ column: "line.sku", as: "sku" }, { column: "pieces", as: "pieces" }],
});
```

- `doc` is the short name of the document. A path goes into nested fields by their names, for example `doc.buyer.city`.
- Each step of `lists` gives a row for each item of a list. The kind `left` keeps a document with an empty list.
- `doc._id` is the id of the document, `line._place` is the place of an item, and `line._value` is an item that is one value.
- A value of a different type than its field is an empty cell.
- MongoDB does the query as one pipeline. For the memory adapter, the core reads 10,000 documents at most.
- The filter of the pipeline comes after the steps over the lists. Thus MongoDB reads each document of the container, and no index makes the filter faster.

### Documents in tables

A mapping keeps the documents of a container in the tables of a SQL store. The mapping is data, and a person can change the choice of each field.

```ts
import { documentMapping, mappedDocuments, openDatastore, withMappedTables } from "@procedures/datastore/contract";

const answer = documentMapping(catalog, "ctr-orders0000", { "fld-notes00000": "json" });
if (answer.ok) {
  const tables = withMappedTables(catalog, answer.mapping);
  const store = openDatastore({ catalog: tables, adapter: sqliteAdapter({ file: "orders.db", catalog: tables }) });
  const orders = mappedDocuments(store, answer.mapping);
}
```

| Field | Choices, the default first |
| --- | --- |
| A text, a number or a yes-no value | `column`, `json` |
| An object with fields | `columns`, `json` |
| A list of single values, or of objects with fields | `table`, `json` |
| A field with no type, a list of lists, or an object with free names | `json` |

- A child table has a row for each item, with the place of the item. Thus a list keeps its order.
- `rowsOfDocument` gives the rows of a document, and `documentOfRows` gives the document again.
- A value that no typed cell holds goes to the JSON column `rest` of its row. Thus a field with two types loses no value.
- `notes` names each case that the tables do not hold as a typed cell. `MAPPING_CASES` has the words of each case.
- The order of the names in an object is not kept, and the number `-0` becomes `0`.
- `mappedDocuments` has `get`, `set`, `delete`, `list` and `query`. One commit writes all rows of a document.
- One query runs on the two families: a `document-query/1` becomes one `query/1` over the tables. A query of a field with the choice `json` reads the documents in the core, 10,000 rows at most.
- A container with a `timeLimit`, a `sizeLimit` or a `timeField` has no such store, because a table has no such limit.

A named group of a key pattern is a part of the key. A query reads the keys as a table: `_id` is the key, `value` is its value, and each part is a text column. For example, `^cart:(?<user>[^:]+)$` gives the column `user`. The core does these queries, on 10,000 keys at most.

A client sends a large file with `uploadMedia` of `@procedures/media`, which continues after a cut. Then the host puts it in a bucket with `fileFromMedia` of the entry `./blob`.

### One set of operations for each shape

`data` gives the operations `get`, `list`, `write`, `patch`, `delete`, `writeMany` and `stream` for a container of any shape.

| Shape | The value of a record | The value in a list |
| --- | --- | --- |
| `table` | The cells of the row, by the stored name of each column. | The same. |
| `key` | The value of the key. | The same. |
| `document` | The fields of the document, by their stored names. | The same. |
| `file` | The type and the bytes: `{ type, bytes }`. | The metadata of the file, with no bytes. |

```ts
await store.data("plants").write("p1", { name: "Fern" });
await store.data("plants").patch("p1", { name: "Tree fern" });

await store.transact("commit", [
  { type: "set", container: "plants", id: "p2", value: { name: "Moss" } },
  { type: "delete", container: "plants", id: "p1" },
]);
```

- A `patch` reads a record and writes it with the version of the read. A write between the two steps gives a `VersionConflictError`.
- `writeMany` is not one transaction. A refused record stops it, and the records before that one stay. The option `onWritten` gives their count.
- The levels of `transact` are `one-record`, `one-container`, `commit`, `snapshot` and `serial`. A store that does not have the level refuses the call before the first write, and names the reason.

### Errors

A refusal is a `DatastoreRefusal` with a code, for example `NO_CAPABILITY` or `BAD_ROWS`. A refused call changes nothing. A write over a newer row gives the error `VersionConflictError` of `@procedures/client/query`. A call after `close` gives a `DatastoreClosedError` with the code `DATASTORE_CLOSED`, the closed part and its context.

### Faults of the connection

A connection to a store can stop at each time. Then the call gives a `StoreFault` with a code, a reason for a person and the field `retryable`.

| Code | What occurred |
| --- | --- |
| `STORE_UNREACHABLE` | No connection opens. The driver of MongoDB tries a write again by itself, so for MongoDB the effect of a write is not known. |
| `STORE_CUT` | The connection closed before the answer. |
| `STORE_TIMEOUT` | The store gave no answer before the time limit of its driver. |
| `STORE_BUSY` | A different program holds a lock of the store. |

- A write with a success answer is in the store.
- The field `changed` is `nothing` when the data did not change. It is `unknown` when the store can have the write.
- A read and a change of the catalog can start again. After an `unknown` write of rows, read the rows first.
- A change of the catalog can lose only its answer. Then the datastore reads the records, and gives success when they are there.
- The message has no text of the store, because that text can hold a password. The field `cause` has the first error.
- A procedure that calls the store gives the same error, with its code and `retryable`, to a caller in a different process. `datastore.native.read` and `datastore.native.write` do this too: their answer `STORE_ERROR` is only for a text that the store cannot do.

The core has no time limit of its own. Give a time limit to the driver of the store.

Each kind of store has its own rules:

- **Postgres, MySQL and MariaDB:** the adapter closes a lost connection, and the pool opens a new one for the next call. The store undoes an open transaction, so a batch is there as a whole or not at all.
- **A change of the definitions in an SQL server:** it waits for a lock. When a different program keeps the lock, the call gives `STORE_BUSY`.
- **etcd and S3:** a server or a proxy can give the status 502, 503 or 504. The status 502 gives `STORE_CUT`, and the other two give `STORE_TIMEOUT`. The effect of a write is then not known.
- **Files:** a file in the list always has its bytes. When the record of a write can be in the store, its new bytes stay. `sweep` removes the bytes that no file has after one day.

## Import a store that exists

A reader gets the definitions of a store. `importCatalog` makes catalog records from them, and it changes nothing in the store.

```ts
import { importCatalog } from "@procedures/datastore/import";
import { sqliteReader } from "@procedures/datastore/import/sqlite";

const read = sqliteReader("shop.db");
const { catalog, changes, inferred, notes } = importCatalog(await read(), { workspace: "shop" });
```

- The reader of SQLite gives the declared tables of the file, with their columns, keys, indexes and foreign keys.
- A collection of MongoDB has no schema. `mongoReader` reads 10,000 documents of each collection at most, and infers the fields. `inferred` has the share of the documents that have each field.
- The id of a record comes from its place in the store. Thus a second import gives the same ids.
- `notes` has each part that a catalog cannot hold, for example an index with a filter.

An imported catalog describes the store. Do not give it to `sqliteAdapter` for the same file. The adapter makes its own tables, and it can change a table with the same name. The option `foreign: "refuse"` refuses such a table.

### Drift

`driftOf` compares a catalog with the definitions of its store. Each difference has the value of the catalog and the value of the store.

```ts
import { driftOf } from "@procedures/datastore/import";

driftOf(catalog, await read());
// [{ kind: "different", part: "field", container: "orders", name: "total", property: "type", catalog: "number", store: "TEXT", ... }]
```

- The kinds are `missing`, `extra` and `different`. The parts are `container`, `field`, `key`, `index` and `link`.
- The option `capabilities` gives the list of the store. Then a key or a link that the core holds is not missing in the store.
- MongoDB makes a collection at its first write. Thus a collection that is not there is not a difference.

## Change a live store

`planMigration` makes a plan of typed changes. A plan is JSON, so a person can read it, keep it and run it later. It changes nothing.

```ts
import { planMigration, runMigration } from "@procedures/datastore/migrate";

const answer = await planMigration(store, [{ op: "drop-column", column: "col-plantage00" }]);
if (answer.ok) {
  answer.plan.steps[0]?.loses; // [{ name: "plants", fieldName: "age", values: 128, ... }]
  const run = await runMigration(store, answer.plan, { atStop: "back" });
}
```

| Field of a step | What it has |
| --- | --- |
| `change`, `words` | The typed change, and its words for a person. |
| `needs` | The capabilities of the step, with the program that does the work. |
| `touches` | The containers whose rows the step reads or writes, with the counts. |
| `checked` | `false` when a table has too many rows for the check of the plan. The store then finds a bad row in the step. |
| `loses` | The count of the values that go. `null` tells that no program can count them. |
| `locks` | The locks of the step. `null` tells that `STORE_LOCKS` has no line for the store. |
| `back` | The change that undoes the step. |

- Changes that the store cannot do give their problems with the place of each change, and no plan.
- A run starts only when the store has the definitions of the plan. Else it gives the refusal `OLD_DEFINITIONS`, and no step starts.
- A definition in the store is a part of this check when the adapter has a reader: `withDefinitions(adapter, sqliteReader(path))`.
- Each step is one commit. The `signal` stops the run before the next step.
- A drop keeps the data in the store until a write replaces the row. Thus the way back gives the values again.

After a stop or a failure, the result has the state of each step: `waiting`, `done`, `failed`, `unknown` or `undone`. `rest` has the changes that are left, and `undo` has the changes that go back. The option `atStop: "back"` takes the done steps away.

A step is `unknown` when the store can have it. Make a plan of `rest`: the first step then finds its own records, and goes on.

The count of a loss has these limits:

- A field in the items of a list has a value for each item. A list, an empty text and a zero are one value each.
- The core reads each document, node, edge or file of the container for the count of a field.
- It does not tell the old versions of a file that a smaller `versions` removes. The store removes them at the next write of the file.
- It does not tell the documents that a new `timeLimit` removes. A key and a file keep the end time of their last write.
- A container of the shape `graphql`, `event` or `time` has no count.

`STORE_LOCKS` has the locks of `memory`, `sqlite`, `mongodb`, `postgresql`, `mysql`, `mariadb` and `duckdb`.

## The planner

The planner reads the capability list of the store, and it splits a query. The steps have the order of the evaluator of coeval.

| Step | Capability |
| --- | --- |
| `from` | None. The store reads the rows when it does a later step, or with no other step when it filters. |
| `joins` | `link`, or `full-join` with a join of the kind `right` or `full` |
| `compute` | `filter`. The core computes a column also for a store with no filter. |
| `where` | `filter` |
| `group`, `distinct` | `totals` |
| `sets` | `sets`, and the capability of each step of its queries |
| `order`, `limit` | `filter` |
| `select` | None. The program that does the last step gives the columns. |

- The store does the first steps, while the level of each one is `store`. It gets a `query/1` document with only those steps.
- The core does each later step over the rows of the store, on 10,000 rows at most. More rows stop the query, and `stopped` is `rows`.
- When the core does later steps, the plan has `maxRows`. A store can stop at one row more.
- A step with the level `none` refuses the query before a read. The refusal has the capability and the words of its line.
- The plan reads the document and the queries of its `sets`. It has no step for `with`, `windows`, `unwind` and an inner query, and it does not refuse a step in them. The core does these parts, and the rows are correct.
- No store gets `distinct`, `sets`, a `right` or `full` join, a `median` or a `percentile`. The core does each step of such a query, on 10,000 rows of its tables at most.
- The list of the parts for a store is closed. Thus a part of a newer coeval also goes to the core, and no store leaves it out.
- A `select` has 100 columns at most. When the core reads more columns than that, the core does each step.

```ts
await store.explain({ format: "query/1", from: { table: "plants" }, order: [{ column: "plants.name" }] });
// steps: from and order by the core, with the capability filter for order, then select by the core
```

The planner does not compare the cost of two good plans.

An adapter with the method `select` gets the plain conditions of a query, and it can give fewer rows. The core does the filter again, so a rough answer is permitted. The field `conditions` of a plan names the program that filters with each condition first, with the reason for the core.

### A draft of changes

```ts
import { checkDraft, planMigration } from "@procedures/datastore/migrate";

const draft = checkDraft(catalog, changes, { reach: { reads, defines }, rule });
if (draft.ok) await planMigration(store, draft.changes);
```

`checkDraft` checks the changes of a define form before a plan. It uses the catalog only, so a host does it before it opens the store.

- `refused: "form"` is for a value that is not a change. `refused: "store"` is for a change that needs the right in the full store.
- `refused: "part"` is for a container that the person does not define, or does not read as a whole. The answer does not name it.
- `problems` has the step and the words of the first change that breaks a rule. A `rule` of the host gives a problem too.

## Search

An index of the kind `text` finds rows by words. An index of the kind `vector` finds the nearest vectors, and it has the model of its vectors.

```ts
const searchable: Catalog = {
  ...catalog,
  indexes: [{ id: "idx-words00000", container: "tbl-plants0000", name: "words", fields: ["col-name000000"], kind: "text" }],
};

const garden = openDatastore({ catalog: searchable, adapter: memoryAdapter() });
await garden.search({ table: "plants", index: "words", words: "fern shade", limit: 5 });
// { rows: [{ id, score, values }] }, the best row first
```

- The core ranks the words with BM25, and the vectors with the cosine. It reads 10,000 rows at most.
- A vector is a cell of the type `vector`: a list of numbers. A model outside makes it, because the package calls no model.
- A vector from a different model, or with a different length, gives the refusal `WRONG_MODEL`.
- Equal scores have the order of the ids. Thus each store gives the same result.
- Each adapter that keeps tables has the two lines: memory, SQLite, Postgres, MySQL, MariaDB, MongoDB and the graph. The adapters of others have them too. A store of keys or of files has no rows to search.
- An open store gets a new index through a change of its catalog. The index is a record only, so the change writes no row.
- `CORE_SEARCH` gives the lines to an adapter of a different store whose collections give their rows. `CORE_SETS` gives it the lines `full-join` and `sets`.
- A container of documents has its own index of words, and no index of vectors. A graph has none of the two.

## A SQLite file

```ts
import { openDatastore } from "@procedures/datastore/contract";
import { sqliteAdapter } from "@procedures/datastore/sqlite";

const store = openDatastore({ catalog, adapter: sqliteAdapter({ catalog, path: "garden.db" }) });
```

`sqliteAdapter` opens the file through `openDatabase` of `@mark1russell7/sqlite`, and makes the tables of the catalog.

- Each table and join table is a STRICT table. Its key is `_id`, and each column has its stored name and a type of SQLite.
- A live `ref` column is a foreign key with the delete rule of its link. SQLite checks it at the commit, so a batch can write a row and a link to it in each order.
- A link from one to one and a join table have a unique index. Each live `ref` column has an index.
- The SQL layer writes the SQL text of a query, and SQLite does the query.
- A rename writes only the records of the catalog. The tables have stored names only, so their SQL text does not change.
- A new table or a new column changes the live file with `CREATE TABLE` or `ALTER TABLE ADD COLUMN`. A different foreign key or type copies the table to a new table in one transaction. A row that breaks a new foreign key or a new unique index refuses the change, and the file stays as it was.
- The feed tells each changed row, also the rows that a delete rule changes.
- A typed cell with the value `null` is an empty cell, so a read gives no key for it. A JSON cell keeps `null`.

- The table `_datastore_keys` has the keys of all containers. A write removes the keys whose time ended.
- Two processes can use one file at the same time. A call waits 5 seconds for the lock at most. The option `open` can give a different time.

### A file with other programs

A file can have the tables of a different program. `readSqliteCatalog` reads the catalog that a datastore wrote, and the names of the other tables and views. It writes nothing.

```ts
import { readSqliteCatalog, sqliteAdapter } from "@procedures/datastore/sqlite";

const { catalog, foreign } = await readSqliteCatalog({ path: "garden.db", workspace: "garden" });
const adapter = sqliteAdapter({ catalog: catalog ?? first, path: "garden.db", foreign: "refuse" });
```

- `catalog` is `undefined` when the file has no record of a catalog. Records that break a rule give the refusal `BAD_CATALOG`.
- `foreign: "refuse"` stops an open or a change that needs the name of a table or a view of a different program. The refusal is `FOREIGN_TABLE`, and the file stays as it was.
- The default is `foreign: "use"`: such a table follows the catalog, and a column that the catalog does not have goes.
- With `use`, two names that differ only in the case of their letters are one name, as in SQLite. A table that has rows and no column `_id` gives the refusal `FOREIGN_TABLE`.
- With `open: { readOnly: true }`, the adapter makes no table. A file that does not have the tables of the catalog gives the refusal `OLD_DEFINITIONS`.

### A file of a host

```ts
import { makeSqliteFile, testSqliteFile, withSqliteFile } from "@procedures/datastore/sqlite-file";

makeSqliteFile("garden.db");
const reason = testSqliteFile("garden.db", { write: true });
const rows = await withSqliteFile({ path: "garden.db", catalog }, ({ cut }) => cut(part).collection("plants").getAll());
```

A host with many stores opens a file for one call, and then closes it. `withSqliteFile` does this. `full` knows the full catalog, and `cut` knows only the part that a person reads.

- The file keeps tables, keys, documents and files. A document is the JSON value of a key. The files are in the folder `garden.db.files`, and the first file makes it.
- `testSqliteFile` gives one reason of `@procedures/datastore/faults`, or `ok`. It writes nothing.
- The file can be of a different program, so the entry keeps its journal mode. The default is `foreign: "refuse"`, and `foreignNameIn` gives the taken name before an open.
- A wait for a lock holds the process, so a call waits 100 milliseconds at most. `busyTimeoutMs` gives a different time.
- `revisionOf` gives the version of a row as a number, for a form that has a number.
- `entryEnds` gives the end times of keys, documents and files.

`SQLITE_CAPABILITIES` gives its list. The core checks the values. The store does the reads, the commit, the versions, the unique values, the links and the feed.

## Postgres, MySQL and MariaDB

```ts
import pg from "pg";
import { openDatastore } from "@procedures/datastore/contract";
import { postgresAdapter } from "@procedures/datastore/postgres";

const pool = new pg.Pool({ connectionString });
const adapter = await postgresAdapter({ catalog, pool, schema: "garden" });
const store = openDatastore({ catalog, adapter });
```

```ts
import mysql from "mysql2/promise";
import { mysqlAdapter } from "@procedures/datastore/mysql";

const pool = mysql.createPool({ uri });
const adapter = await mysqlAdapter({ catalog, pool });
```

The caller makes the pool, and closes it after the adapter. The package does not import `pg` or `mysql2`. `mysqlAdapter` finds MySQL or MariaDB from the version of the server.

Each adapter is a dialect record and a driver on the SQL layer of `@procedures/datastore/sql`. The differences are data:

| Difference | SQLite | Postgres | MySQL and MariaDB |
| --- | --- | --- | --- |
| Column types | `TEXT`, `REAL`, `INTEGER` | `text`, `double precision`, `boolean`, `jsonb` | `LONGTEXT`, `DOUBLE`, `TINYINT`, `JSON`, and `VARCHAR(255)` for an id |
| A change of the definitions | One transaction | One transaction behind a lock | Each statement commits at once, behind a lock. There is no rollback. |
| The check of a link | At the commit | At the commit | At each write |
| A namespace | None | A schema of its own, with the name `<schema>:<stored name>` | None |
| The feed | The writes of the adapter | The writes of all programs, through a trigger and `NOTIFY` | None |

A move of a table to a different namespace is one `ALTER TABLE … SET SCHEMA` in Postgres. The rows, the indexes, the keys and the trigger go with the table. A link can go from one schema to a different one. The texts of a person find the tables of each namespace with no schema.

These limits are in the products:

- **A failed change on MySQL.** The adapter puts the old definitions back as far as the store lets it. The next open continues a change that stopped in the middle.
- **A batch on MySQL.** The adapter makes the rows of a batch first, and tries a delete that a link stops again at the end. Two kinds of batches stay refused. In the first, a row links to a missing row that a later write deletes. In the second, a batch deletes a row with a link to it and makes the row again.
- **An id on MySQL.** An id has at most 255 characters. The session must have a strict `sql_mode`.
- **The feed of Postgres.** It holds one connection of the pool, and it needs a connection to the server, not to a pooler of transactions. The changes during a lost connection have no message, and a log record tells the new start.
- **A number out of range.** An arithmetic of a query that leaves the range of a double is a refusal. The reference evaluator gives no value there.

The contract tests pass on Postgres 14 and 18, MySQL 8.0 and 8.4, and MariaDB 10.5 and 11.4 in CI. `POSTGRES_CAPABILITIES`, `MYSQL_CAPABILITIES` and `MARIADB_CAPABILITIES` give the lists.

### An adapter of a different SQL store

`@procedures/datastore/sql` has the parts:

- `SqlDialect` is the record of a store. It has the types, the quotes, the marks and the limits. It also has the form of an upsert, the time of a link check, and the statements around a change.
- `serverDriver` makes the driver of a store with a server from a function that takes a connection. It starts a transaction again after a conflict.
- `openSqlAdapter` makes the adapter from the dialect, the driver, the catalog and the capability list.

A test of the package has a second dialect with different quotes, marks, types and link checks. It passes the contract tests with no change of the layer.

## A DuckDB database

DuckDB is a store for large totals. Install `@duckdb/node-api` next to this package: the adapter does not import it.

```ts
import { DuckDBInstance } from "@duckdb/node-api";
import { duckdbAdapter } from "@procedures/datastore/duckdb";

const instance = await DuckDBInstance.create("sales.duckdb");
const adapter = await duckdbAdapter({
  catalog,
  instance,
  files: { visits: { format: "parquet", paths: ["visits/*.parquet"], id: "visit" } },
});
```

- The option `files` has the files of a table, by the stored name of the table. The format is `parquet`, `csv` or `json`.
- A file table is a view on its files, so a query reads the files with no import. A write to it gives the code `READ_ONLY`.
- Each column of the catalog has its stored name in the files. Without `id`, the id of a row is its number.
- DuckDB reads paths, and a file store keeps a file in chunks. `localFiles(bucket, { names, folder })` of the entry `/folder` copies the files of a bucket to a folder, and gives the paths. It copies each version one time.
- The core holds the links and the unique values. Thus a table with a key and more than 10,000 rows takes no write.
- The core reads the rows after a batch, so it does not see the order of the writes. Thus three kinds of batches have a different answer than in SQLite and Postgres:
  - A batch removes a row and makes it again. The rows with a link to it stay as they are. In SQLite, the delete rule of the link applies to them.
  - A batch removes a row, and then writes a row with a link to it. The delete rule applies to the new row. SQLite refuses the batch.
  - A batch gives a unique value to a row, and a later write takes the value from a different row. DuckDB takes the batch, and SQLite refuses it.
- The adapters of one instance write one after the other. One process at a time can open a database file for writes.
- The adapter has no feed and no features. `DUCKDB_CAPABILITIES` gives the reason of each line.

The contract tests on DuckDB start when `DUCKDB_TEST_FOLDER` is a folder with the package `@duckdb/node-api`.

## The features of an SQL store

An SQL store has more than tables. The collection `features` of a catalog has one record for each such definition.

| Kind | SQLite | Postgres | MySQL | MariaDB |
| --- | --- | --- | --- | --- |
| `view`, `check`, `generated`, `index`, `trigger`, `table` | Yes | Yes | Yes | Yes |
| `kept-view` | No | Yes | No | No |
| `sequence` | No | Yes | No | Yes |
| `partition` | No | Yes | Yes | Yes |
| `routine` | No | Yes | Yes | Yes |
| `type` | No | Yes | No | No |

A partial index is an `index` with a condition in `where`. MySQL and MariaDB have none.

```ts
const store = openDatastore({ catalog, adapter, changes: schemaAlgebra("shop"), features: true });

const features = await store.features();
await store.change([{ op: "set-records", features }]);
```

- `store.features()` reads the definitions of the store. A definition that the catalog has keeps its id and its name.
- The core reads the kind, the table, the names, the event, the condition and the numbers of a sequence. The other words stay in `text`, and `dialect` names the store that reads them.
- An export is a change that adds the records to a different store. The adapter makes each feature after the features that it uses.
- The list has an index of one partition of Postgres. An index that the server made for an index of the table is a part of that index, so it is not in the list. The adapter makes the index of a table before the indexes of its partitions.
- A store that cannot have a kind refuses the change with the code `NO_CAPABILITY` and the reason of its line `feature-*`.
- A text with the dialect of a different store is a refusal. No program translates it.
- A feature is a program in the store, so the host gives the right with `features: true`. Without it, the code is `NO_RIGHT`.
- A change of a view drops the view and its users, and makes them again. A table, a partition or a sequence with rows stays.
- A type of Postgres is a list of values (`AS ENUM ('calm', 'sad')`) or a list of parts. A table with its own text can have a column of it, and a column with an array.
- A type gets new values in place. A change that takes a value away is a refusal, because a row can have it.

The features do not have the owners, the rights, the comments, the domains and the events of a store. They do not have the state of a stopped trigger or the `sql_mode` of a routine.

## A text in the language of the store

```ts
const store = openDatastore({ catalog, adapter, native: { record: (run) => runs.push(run), writes: true } });

await store.native.read("SELECT kind, count(*) AS n FROM plants WHERE height > ? GROUP BY kind", { values: [10], by: "ada" });

const first = await store.native.write("DELETE FROM drafts"); // { done: false, confirm: "..." }
await store.native.write("DELETE FROM drafts", { confirm: first.confirm }); // { done: true, changes: 3, ... }
```

- A text needs the option `native` of the host. Without it, the code is `NO_RIGHT`.
- A read has a session that reads only, and the store itself refuses a write in it. The code is `READ_ONLY`. For some writes, the error of the store comes as it is.
- MySQL and MariaDB get only a text that starts with a known word. A procedure or a block can stop a read-only transaction, so the adapter does not send one to a session that reads.
- A write needs `writes: true` and a second call with the confirm text. A different text or value needs a new confirm text.
- `record` gets each run: the time, the caller, the text, the values, the outcome, the count of the rows and the duration. A write also has a record before it starts. When `record` fails, the run fails.
- An answer has 1,000 rows by default, and 10,000 at most. `more` tells that the text has more rows.
- The store holds its own rules for a write. The rules of the core do not check it.
- A read can use each table and each function that the user of the database can use. Give the pool a user with few rights.

`native-read` and `native-write` are lines of the capability list. A store without them gives the code `NO_CAPABILITY`.

| Store | A text | The session that reads |
| --- | --- | --- |
| The SQL adapters | One statement. The marks of the values are the marks of the store. | A read-only transaction or connection. SQLite needs Node.js 24.10 or later. |
| MongoDB, replica set | One command as Extended JSON. The values are `$$v1`, `$$v2` and so on. | A transaction with no commit. MongoDB refuses `$out` and `$merge` in it. |
| Redis 7 or later, Valkey | One script in Lua. The values are `ARGV[1]`, `ARGV[2]` and so on. | `EVAL_RO`. The server refuses each command that writes. |
| etcd | One request of its JSON gateway. The text `"$1"` in it is the first value as base64. | The path of a range. It has no write, and the server refuses the fields of a write. |
| The graph store on SQLite | One statement of SQL on the tables `graph_nodes` and `graph_edges`. | A connection that permits only the reads. It needs Node.js 24.10 or later. |
| The folder | One statement of SQL on the index `_datastore_keys`. A text that writes is not there. | The same as for the graph store on SQLite. |

```ts
await mongo.native.read('{"aggregate": "plants", "pipeline": [{"$match": {"$expr": {"$gt": ["$values.height", "$$v1"]}}}]}', { values: [10] });
await redis.native.read("return redis.call('HGETALL', ARGV[1])", { values: ["plants:1"] });
await etcd.native.read('{"key": "$1", "range_end": "$2"}', { values: ["plants/", "plants0"] });
```

- A read of MongoDB takes only the command `aggregate` with `pipeline` and `let`. A different text has the code `BAD_TEXT`.
- A write of MongoDB is each command that a transaction takes. Not each command takes values: `insert` has no variables.
- The rows of MongoDB are Extended JSON, so a date is `{ "$date": "…" }`.
- A script of Redis that fails keeps the writes before the error.
- The feed tells a write of a text as a write of a different program.
- A write of etcd is one request of `/v3/kv/txn`. Its changes are the keys that it put and deleted.
- A different graph store has the field `native` of `GraphStore`. The Neo4j store of the tests holds Cypher with the header `access-mode`.
- The folder takes no text that writes, because a write to the index can lose the bytes of a file.
- The S3 interface has no language for a query, so a bucket has no such session. The single server of MongoDB and the systems of others have none too.

## A MongoDB database

```ts
import { openDatastore } from "@procedures/datastore/contract";
import { mongoAdapter } from "@procedures/datastore/mongo";

const adapter = await mongoAdapter({ client, database: "garden", catalog });
const store = openDatastore({ catalog, adapter });
```

`mongoAdapter` keeps each table in one collection through `MongoDocumentStorage` of `@procedures/mongo`. The adapter does not close the client.

- A row is one flat document with the fields `id` and `values`. The documents have the change log and the versions of the storage.
- A join table holds a link from many to many. Its pair of `ref` columns has a unique index. The `ref` column of a link from one to one has a unique index too.
- A partial filter keeps the tombstones and the empty cells out of each unique index.
- At its start, the adapter sends `hello` to the server. The answer selects one of two capability lists.
- The core does each step of a query. A step in the database waits for a compiler of the pipeline form.

The adapter keeps each container of documents in one collection. The definitions of the collection come from the catalog, at the start and at each change.

| Record of the catalog | Definition in MongoDB |
| --- | --- |
| The fields and the rules | A validator with `$jsonSchema`. A rule that MongoDB reads in a different way stays with the core. |
| A key | A unique index with a partial filter for the empty values. |
| An index | An index on the nested paths, or a text index with no language. |
| `timeLimit` | An index with an end time of zero seconds on the field `_ends`. A read hides a document whose time ended. |
| `sizeLimit` | A capped collection. |
| `timeField` | A time series collection on the field `_at`. It has no validator, so the core alone checks its documents. |

- A change makes only the definitions that are different. It starts again after a failure, and a second start has no step.
- MongoDB splits a text into words in its own way. For example, it reads `a_b` as one word, and the memory adapter reads two.
- A time series collection has no unique ids. Two programs that write one id at the same moment can write two documents.

The two lists are different in these lines. Each of them needs a replica set.

| Line | Replica set | Single server |
| --- | --- | --- |
| `commit`, `one-container` | `store`: one transaction writes the batch over many collections. | `none`: a batch has one write. |
| The group Define | `store` or `core`: one transaction writes the records of the change. | `none`: a change writes many records. |
| `keys` | `core`: the core checks a link, and one transaction does the writes of the delete rules. | `none`: a delete rule writes many rows. |
| `feed` | `store`: the adapter tells its own commits, and a change stream of each table tells the writes of other programs. | `none`: a single server has no change stream. |
| `native-read`, `native-write` | `store`: a transaction holds a text to reads, and one transaction does a write. | `none`: a single server has no transaction. |

`MONGO_REPLICA_CAPABILITIES` and `MONGO_SINGLE_CAPABILITIES` give the two lists. The option `topology: "single-server"` selects the list of a single server on each server.

The core checks a link before the transaction. Thus a write of a different program between the check and the commit can break a link.

## A graph

```ts
import { openDatastore } from "@procedures/datastore/contract";
import { graphAdapter, sqliteGraph } from "@procedures/datastore/graph";

const adapter = await graphAdapter({ catalog, store: sqliteGraph({ path: "garden-graph.db" }) });
const store = openDatastore({ catalog, adapter });

// The teams of each person, and then the other people of these teams.
const paths = await adapter.path({
  from: ["ada"],
  steps: [
    { link: "lnk-teams00000", toward: "right" },
    { link: "lnk-teams00000", toward: "left" },
  ],
});
```

`graphAdapter` keeps each row in a graph.

| In the catalog | In the graph |
| --- | --- |
| A table | A label. |
| A row | A node. Its cells are the properties. |
| A cell of a `ref` column | An edge from the row to the row that the cell names. |
| A row of a join table | An edge from the left row to the right row. The other cells are its properties, so the edge has the data of the link. |

- `path` follows links from row to row, 64 steps at most. A step names a link by its id, and the side that it goes to.
- The options `min` and `max` of a step repeat a link of a table to itself. Thus one question finds each level of a tree.
- A path can use a row or an edge more than one time, as the joins of a query can.
- A question with more than `maxPaths` paths gives the refusal `TOO_MANY_ROWS`.
- The store refuses a commit that leaves an edge with no node at an end.
- A drop of a link changes its edges to properties, and an undo changes them back. A rename writes no row.

`GRAPH_CAPABILITIES` gives its list. The core does the steps of a query, and the store does the commit, the versions and the feed. The line `path` has the level `none`, because a `query/1` document has no step for a path. The method `path` is on the adapter.

### The kinds of nodes and edges

A container of the shape `graph` has kinds of nodes and kinds of edges. The graph adapter keeps it next to the tables.

```ts
const people: Catalog = {
  workspace: "garden",
  tables: [],
  columns: [],
  links: [],
  containers: [{ id: "ctr-people0000", shape: "graph", name: "people", title: "People", stored: "people" }],
  fields: [
    { id: "fld-person0000", container: "ctr-people0000", kind: "node", name: "person", stored: "person", order: 0 },
    { id: "fld-knows00000", container: "ctr-people0000", kind: "edge", name: "knows", stored: "knows", order: 1 },
    { id: "fld-name000000", container: "ctr-people0000", parent: "fld-person0000", kind: "field", name: "name", stored: "name", value: { type: "string" }, required: true, order: 0 },
  ],
  relations: [
    { id: "rel-knows00000", name: "knows", left: { container: "ctr-people0000", part: "fld-person0000" }, right: { container: "ctr-people0000", part: "fld-person0000" }, via: "fld-knows00000", cardinality: "many-to-many" },
  ],
};
const graph = openDatastore({ catalog: people, adapter: await graphAdapter({ catalog: people, store: sqliteGraph() }) }).graph("people");

await graph.nodes("person").set("ada", { name: "Ada" });
await graph.nodes("person").set("bob", { name: "Bob" });
await graph.edges("knows").set("1", { from: { kind: "person", id: "ada" }, to: { kind: "person", id: "bob" } });
```

| Record of the catalog | In the container |
| --- | --- |
| A field of the kind `node` or `edge` | A kind of nodes or edges. An id is in its kind one time. |
| A field in a kind | A property of each node or edge of the kind. A field can hold other fields. |
| A relation | Two kinds of nodes that a kind of edges joins, from its left side to its right side. |
| A key | Values that one node or one edge of the kind can have. |
| An index of the kind `value` | The method `find` gives the nodes or the edges with its values. |
| A rule | A JSON Schema for one field, or for all fields of a kind when it names the kind. |

- The core checks each node and each edge before the store gets it. An edge between two kinds with no relation gives `BAD_ROWS`.
- A kind of edges with no relation permits no edge.
- With the cardinality `one-to-many`, a node of the right side has one edge of the relation. With `one-to-one`, a node of each side has one.
- The store refuses an edge with no node at an end, and a delete of a node with an edge.
- `set` with an `expectedVersion` refuses a write over a newer node or edge. `null` is for a new one.
- `list` and `find` give pages in the order of the ids.
- A key and an index name fields of one kind. A field of a key holds one text, one number or one yes-no value.
- The adapter writes an entry node for each key, each index and each side with one edge. One commit writes the entries and their node or edge.
- `Datastore.change` makes, changes and drops these definitions. A stricter change reads the nodes and the edges, and counts the ones that break it.
- A relation keeps its two sides and its kind of edges. For different sides, make a new relation.
- A drop of a kind keeps its data. A restore gives the data back when the node at each end is still there.
- The method `path` follows the links of the tables. It does not go over a graph container.

### The store of the graph

A `GraphStore` has the nodes and the edges. `sqliteGraph` keeps them in two tables of a SQLite file, and a recursive `WITH` follows a path. No server is necessary. The method `page` of a store gives the rows of a table in the order of their ids. Each read of a store gives the data between two commits. It does not give a part of a commit.

A graph server is only a check of the interface. The contract tests have a store for Neo4j Community Edition 5.26, through its HTTP API. The package does not ship this store.

| Server | License | Decision |
| --- | --- | --- |
| Neo4j Community Edition | GPL 3.0 | It is the server of the tests. The tests start it as a separate program, and the package has no part of it. |
| Memgraph | Business Source License 1.1 | It is not an open-source license. |
| FalkorDB | Server Side Public License 1.0 | It is not an open-source license. |
| Kuzu | MIT | Its repository is an archive, so it gets no corrections. |

Set `GRAPH_TEST_URL` to the address of a server to start these tests, for example `http://localhost:7474`. The server must permit a call with no password.

## Redis and Valkey

```ts
import { redisAdapter } from "@procedures/datastore/redis";

const adapter = redisAdapter({ send: (words) => client.sendCommand([...words]) });
```

`redisAdapter` keeps the containers of the shape `key`. It imports no client: the caller gives a function that sends one command.

- The option `kinds` gives a container a kind of values: `string`, `hash`, `list`, `set`, `zset` or `stream`. `REDIS_KINDS` has the value type of each kind.
- A script tests the version of a value and writes in one step.
- A list of keys uses `SCAN` with small steps, so the server answers other clients during a list.
- The option `subscribe` turns on the feed. The server needs the setting `notify-keyspace-events`, for example `KEA`.
- The option `readOnly` gives the reason why the store is open for reads only. The core refuses each write before a call to the server.

## etcd

```ts
import { etcdAdapter } from "@procedures/datastore/etcd";

const adapter = etcdAdapter({
  url: "http://localhost:2379",
  fetch: (url, request) => fetch(url, request as RequestInit),
  writes: true,
});
```

`etcdAdapter` keeps the containers of the shape `key` through the JSON gateway of etcd 3.4 or later.

- The adapter reads only, until `writes` is `true`. An etcd cluster frequently holds the state of a different system.
- The version of a value is the revision of its last change. One transaction tests it and writes.
- A time limit is a lease in full seconds. The server removes the key a short time after its end.
- The feed is a watch. After a cut, it continues at the next revision.

The contract tests on a real etcd start when `ETCD_TEST_URL` is the address of the server. The contract tests on Redis and Valkey start with `REDIS_TEST_URL`.

## Files in a folder

```ts
import { folderAdapter } from "@procedures/datastore/folder";

const adapter = folderAdapter({ root: "/srv/photos" });
```

`folderAdapter` keeps the containers of the shape `file` in a folder that exists.

- The file `index.db` has the names and the versions. The folder `files` has the bytes, as blobs of `@mark1russell7/backup`.
- The name of a file is not a path on the host. A file that a different program puts in the folder is not in a bucket.
- The adapter checks the real path before each use. It refuses a link or two dots that lead out of the folder.
- The check and the use are two steps. Thus keep the folder where no other user can make a link in it.

## Files in a bucket with the S3 interface

```ts
import { s3Adapter } from "@procedures/datastore/s3";

const adapter = s3Adapter({ endpoint: "https://s3.eu-central-1.amazonaws.com", bucket: "photos", region: "eu-central-1", credentials, provider: "aws" });
```

`s3Adapter` keeps the containers of the shape `file` in a bucket that exists. `polite-crawler` signs each request.

- `S3_PROVIDERS` has the differences of the providers as data, with the source of each fact: `aws`, `b2`, `minio`, `r2` and `versitygw`. A different provider gets its own record.
- The capability `file-swap` needs a provider with preconditions. With no preconditions, only one process can write to a bucket.
- With no precondition for a delete, a deleted file leaves a mark of one byte in the index.
- The S3 interface has no feed, so `file-feed` has the level `none`.
- No request, record or error has the secret of the account.

## The systems of others

An event log, a store of series and a GraphQL service have their own definitions. An import reads them into the catalog, and an adapter gives their records as rows. A query then operates on them as on each other table.

| Shape | One table | One row | Writes |
| --- | --- | --- | --- |
| `event` | The full log, one type of the events, or the readers of the log. | An event, or the position of a reader. | None. The producer appends a new event. |
| `time` | One series. | A value with its time, hour, day and labels. | None. |
| `graphql` | One object type with an `id`. | An object of the service. | The mutations of the service. |

- Each write that the system does not take gives a refusal with the reason. An event does not change.
- `importChanges` compares a draft with the catalog, and gives the typed changes. An equal system gives no change.
- An import keeps the names that a person gave. A definition that the system drops becomes a dropped record.
- The definitions belong to the system. The adapter refuses a different change of them, because it has no commit.
- A name that a query does not permit gets a permitted form. For example, the type `OrderLine` is the table `order-line`.

### A GraphQL service

```ts
import { applyChanges } from "@procedures/datastore/catalog";
import { openDatastore } from "@procedures/datastore/contract";
import { graphqlAdapter, graphqlAnswer, graphqlDraft, graphqlPost, readGraphqlSchema, type GraphqlCall } from "@procedures/datastore/graphql";
import { importChanges } from "@procedures/datastore/source";

const call: GraphqlCall = async (request) => {
  const { url, ...init } = graphqlPost("https://api.example.com/graphql", request, headers);
  const answer = await fetch(url, init);
  return graphqlAnswer(answer.status, await answer.text());
};

const schema = await readGraphqlSchema(call);
const imported = applyChanges(catalog, importChanges(catalog, graphqlDraft({ name: "library", title: "The library", schema })));
if (imported.tag === "err") throw new Error("The catalog does not take the service");

const library = openDatastore({ catalog: imported.value, adapter: graphqlAdapter({ schema, call }) });
await library.query({ format: "query/1", from: { table: "book" }, where: { "book.genre": "NOVEL" } });
```

- The adapter finds the operations of a type by their names and their forms, for example `books`, `book`, `createBook` and `deleteBook`. The option `operations` names each different one.
- It reads a list in pages: a connection with a cursor, a limit with an offset, or one list.
- A filter that the service has goes to the service. The core does each other filter, and the plan has the reason.
- A field with an object of a different table is a link. A field that needs an argument has no column.
- A write is one mutation. A service has no commit of many mutations, so a batch with two writes is refused.
- The subscriptions give the feed, with the options `subscribe` and `container`. The feed needs the new, the changed and the deleted objects of each type.
- The host gives the transport, with its access, its retries and its reconnects. After an error of the feed, read the rows again.

### An event log

```ts
import { eventAdapter, eventLogDraft } from "@procedures/datastore/events";

const draft = eventLogDraft({ name: "log", title: "The log", types: eventTypes });
const log = openDatastore({ catalog: catalogOfLog, adapter: eventAdapter({ log: source, readable: ["garden"] }) });
await log.query({ format: "query/1", from: { table: "log" }, where: { "log.type": "plant.moved" } });
```

- `readable` is the access rule of the caller: a list of workspaces, or `all`. An event of a different workspace is not a row.
- The log filters by the type, the workspace and the start of the subject. The core does each other filter.
- The table `log-readers` has the position and the lag of each reader. Only a caller with `all` gets it.

### Values over time

```ts
import { seriesAdapter, seriesDraft, seriesOfPoints, sinkSeries } from "@procedures/datastore/series";

const adapter = seriesAdapter({ source: sinkSeries((input) => call("sink.points", input)) });
const draft = seriesDraft({ name: "metrics", title: "Metrics", keptSeconds: 604_800, summarySteps: [{ seconds: 3600 }], series: seriesOfPoints(points) });

// The mean of each hour
const hours = {
  format: "query/1",
  from: { table: "cpu" },
  group: { by: ["cpu.hour"], totals: [{ as: "mean", fn: "mean", column: "cpu.value" }] },
  order: [{ column: "cpu.hour" }],
};
```

- A filter on the time or the day goes to the source as a time range.
- The setting `timeLimit` of the container shows the time that the source keeps a value.
- The setting `summarySteps` shows the summaries that the source keeps, from the shortest step to the longest.

## A live query

A live query keeps the rows of a query current for a reader. The messages have the format `live-query/1`, and each transport sends the same messages.

| Message | What it tells the reader |
| --- | --- |
| `snapshot` | Each row of the query at a position. |
| `changes` | The rows that came in or changed, and the ids that left, after `from` up to `position`. |
| `caught-up` | The session sent each change up to its position. |
| `beat` | The session is alive. It has the position of the last change that the session sent. |
| `reset` | The reader drops its rows. A snapshot follows. |

A position is the number of a change of the store. The version of a row is the position of the change that wrote it. The reader applies each message with `applyLiveMessage`:

- A row or an out applies only when its version is larger than the known version of its id. So a message that comes two times, or in a new order, changes nothing.
- A snapshot replaces each row at or before its position, and keeps each later row.
- The position goes forward only when a message starts at or before it. A gap thus stays visible, and the next session starts before it.

A host gives a source and a path. `liveQueryProcedures` makes two procedures:

- `<path>.watch` is a stream of messages, with a beat when no change comes.
- `<path>.read` gives the messages after a position in one answer. With `waitMs`, the read waits for a change.

```ts
import { createRegistry } from "@procedures/client";
import { liveQueryProcedures, memoryLiveSource } from "@procedures/datastore/contract";

const source = memoryLiveSource({ admits: (values) => values.status === "open" });
const registry = createRegistry();
for (const procedure of liveQueryProcedures({ path: ["asks", "live"], sourceOf: () => source })) registry.register(procedure);
source.write({ type: "set", id: "a1", values: { status: "open" } });
```

`memoryLiveSource` starts again at the position 0 after a restart, so a reader then needs a snapshot. A host that keeps its changes in the log of `@procedures/eventlog` uses `eventLogLiveSource` of the entry `./eventlog`. The position is then the position of the log, and a reader that comes back gets only the changes after it:

```ts
import { eventLogLiveSource } from "@procedures/datastore/eventlog";

const sourceOf = (context) =>
  eventLogLiveSource({ log, doorbell, table: "asks", readable: workspacesOf(context), rows: () => openAsks(context), row: (id) => openAsk(context, id) });
```

- The host writes the row, and then appends the event `db.document.changed`. The event holds no value. The source reads the current row from the host.
- A position before a prune gives a reset, and so does a position of another log. A snapshot names its log, and the reader gives the name back with its position.
- `readable`, `rows` and `row` hold the access rule of one reader. Make one source for each reader.

One setting can pick the backend of the log. `eventBackendLiveSource` takes the log of `openEventBackend`: memory, a SQLite file, NATS, Redis or Kafka. A new address moves the live query, and the code stays the same:

```ts
import { openEventBackend } from "@procedures/eventlog/brokers";
import { eventBackendLiveSource } from "@procedures/datastore/eventlog";

const { log, doorbell } = await openEventBackend({ address: process.env.EVENTS_ADDRESS, catalog, now: Date.now });
const sourceOf = (context) =>
  eventBackendLiveSource({ log, doorbell, table: "asks", readable: workspacesOf(context), rows: () => openAsks(context), row: (id) => openAsk(context, id) });
```

- The new log has a new id. Each reader thus gets a reset and a snapshot one time, and then only the changes.
- When the broker does not answer, the session ends with an error. The reader opens a new session from its position.

A store with no log of its changes uses `readLiveSource`. The host reads the whole query again after a sign of a change, and the source finds the difference:

```ts
import { readLiveSource } from "@procedures/datastore/contract";

const source = readLiveSource({ log: startId });
const refresh = () => source.take(openAsks());
```

- A read with no difference sends nothing. One read after a gap in the signs gives each change of the gap.
- The positions start again with the host, so give a new `log` at each start.

A reader uses one of five strategies. The three stream strategies differ only in the transport of the client.

| Strategy | The function | The procedure |
| --- | --- | --- |
| `websocket`, `http-stream`, `local` | `streamStrategy(client, path, name)` | `<path>.watch` |
| `long-poll` | `longPollStrategy(client, path, waitMs)` | `<path>.read` with `waitMs` |
| `poll` | `pollStrategy(client, path, everyMs)` | `<path>.read` |

```ts
import { readLiveQuery, streamStrategy } from "@procedures/datastore/contract";

const reader = readLiveQuery(streamStrategy(client, ["asks", "live"], "websocket"), { onChange: render });
await reader.ready;
reader.close();
```

A network or a proxy can refuse a WebSocket, or hold the lines of an HTTP stream. `fallbackStrategy` tries strategies in their order and keeps the first one that gives a message.

```ts
import { fallbackStrategy, pollStrategy, readLiveQuery, streamStrategy } from "@procedures/datastore/contract";

const path = ["asks", "live"];
const strategy = fallbackStrategy([streamStrategy(wsClient, path, "websocket"), streamStrategy(httpClient, path, "http-stream"), pollStrategy(httpClient, path)]);
const reader = readLiveQuery(strategy, { onChange: render });
```

- A strategy that throws, ends or gives no message in `firstMs` (5 seconds) gives its place to the next one. The position stays.
- The first strategy gets its turn again `againMs` (5 minutes) after the last change of the strategy.
- Make one fallback strategy for each reader. Its `name` is the transport of the last session.

A page with its own transport uses the entry `./live`. It has the apply rule only and it imports no package:

```ts
import { applyLiveMessage, emptyLiveState, liveRows, liveSince } from "@procedures/datastore/live";

const state = emptyLiveState();
const onMessage = (message) => {
  const { changed, behind } = applyLiveMessage(state, message);
  if (changed) render(liveRows(state));
  if (behind) openAgain(liveSince(state));
};
```

The reader of `readLiveQuery` opens a new session from its position at these events:

- an error, or the end of a stream
- a time with no message (`idleMs`)
- a gap that a `caught-up` or a `beat` shows

### A copy that stays

`liveQueryRemote` gives a live query as the remote and the feed of a `HybridStorage` of `@procedures/store`. The storage keeps the rows and the position in the browser. So a page opens offline with its last rows. Back online, the server sends only the changes after the position.

```ts
import { liveQueryRemote, streamStrategy } from "@procedures/datastore/contract";
import { HybridStorage, IndexedDbStorage, IndexedDbSyncStateStore } from "@procedures/store/browser";

const remote = liveQueryRemote(streamStrategy(client, ["asks", "live"], "websocket"));
const asks = new HybridStorage(remote, {
  mode: "read-only",
  syncOnInit: false,
  feed: remote,
  local: new IndexedDbStorage("asks-rows"),
  syncState: new IndexedDbSyncStateStore("asks-position"),
});
render(await asks.getAll());
asks.observe(async () => render(await asks.getAll()));
```

- `syncOnInit: false` makes the first read wait for no server. The feed starts the first session.
- Give each query, and each person, its own names of databases. The copy holds the rows that the person has the rights to read.
- An item of the copy is a row: `{ id, version, values }`. Do not give `versionOf`: a server that lost its changes can use a version again.
- A session that fails starts again after `retryMs`. Each later failure doubles the wait, up to `maxRetryMs`.
- The server answers with each row when it does not keep the changes after the position. Then the rows that are gone leave the copy.
- Read with `getAll`, `find` or `query`. A `get` of an id that is not in the copy reads a snapshot from the server.

The telemetry:

- A stream session is a span `datastore.live.session`. Each message with rows is a child span `datastore.live.send`. A read is a span with the name of its procedure.
- Each message is a point of `procedures.datastore.live.messages`, with its kind and its side.
- A saved copy counts the starts of its sessions in `procedures.datastore.live.openings`: `changes`, or `snapshot` for a copy that read each row again.
- A reader counts the rows that it did not apply in `procedures.datastore.live.stale`. Each new session is a point of `procedures.datastore.live.reopens` and a log record with the reason.
- Each strategy of a fallback with no message is a point of `procedures.datastore.live.fallbacks` and a log record. They name the strategy, the next one and the class of the error.
- No signal holds the id or a value of a row.

### The delay and the cost

The workflow `live-query-delay.yml` measures the delay from a write to the last of 100 open queries that shows it, for each strategy.

- **The gate:** at 1.2 changes a second (100,000 a day), the p99 of the delay is 1 s or less. The poll case reads each 500 ms.
- **The laws:** `@mark1russell7/capacity` holds the delay and the CPU time over the changes a second. It holds the CPU time and the memory over the open queries. Each law has an interval at each rung that it measures.
- **The rungs:** the changes go from 10,000 to 100,000,000 a day, with 100 open queries. The laws over the open queries use 1,000,000 changes a day.
- **A rung that does not run:** a computer can be too slow for 10,000,000 or 100,000,000 changes a day. The run then records the reason in `rungs-not-run.json`, and the laws end at the last rung that runs.

A `pollStrategy` with its default wait of 2 s shows a write up to 2 s late. Give it a shorter wait when the page needs one second.

The runs are in CI only. To try one case, start this command in `packages/datastore`, after a build:

```bash
node --expose-gc --import tsx bench/live-arm.ts --case websocket-1000000-100
```

### The speed of a store

The workflow `schema-change-speed.yml` measures `write`, `query` and `collection` on the memory adapter and on the SQLite adapter.

- **The growth:** for 10 times more rows, a query and a read of a collection take less than 20 times longer. A write of a batch takes less than 3 times longer.
- **The budget:** at 10,000 rows, the median time of a call is 200 ms or less. This count is the most that the core reads.
- **The laws:** `@mark1russell7/capacity` holds the CPU time and the memory of one call over the rows and over the size of a batch. It also holds the CPU time and the wait over the calls at the same time.
## GraphQL for each store

Each open store can answer GraphQL. The schema comes from the catalog, and no person writes it. A list of a request is a `query/1` document, so GraphQL and SQL have one planner.

```ts
const module = createDatastoreModule({
  graphqlOf: ({ store, use }, context) => {
    const open = mayUse(context, store, use) ? stores.get(store) : undefined;
    return open && { ...open, catalog: open.catalog, may: (use, table, column) => permits(context, use, table, column) };
  },
});
```

```graphql
{
  plants(where: { name: { gte: "F" } }, order: [{ column: name }], limit: 10) {
    _id
    name
    parent { name }
    cuttings { name }
  }
}
```

| Part of the catalog | Part of the schema |
| --- | --- |
| A table | A type, and a field of `Query` with `where`, `order` and `limit`. |
| The id of a row | The field `_id`. |
| A `ref` column | A field with the row that it points to. |
| The other side of a link | A list of rows, or one row for a link from one to one. |
| A table that the caller can write | The fields `<table>_add`, `<table>_change` and `<table>_delete` of `Mutation`. |
| A collection of documents that the host permits | A type with nested types, and a field of `Query` with `where`, `order` and `limit`. |

- `may` decides about each table and each column. A part that the caller cannot read is not in the schema, an answer, a filter or an error text.
- The rights on rows are a part of the store that the host gives. The delete rules of the links also apply to tables that the caller cannot write.
- `GRAPHQL_LIMITS` has the limits of a request: 8 fields inside each other, 500 fields, 5000 rows and 5000 tokens. The host can give other limits.
- A request above a limit is refused with a code, for example `TOO_DEEP` or `TOO_MANY_ROWS`. No list is cut in silence.
- One read gets the rows of a list for all the parents. A `limit` in a list applies after this read, so the read has all the rows of the parents.
- Each field of a mutation is atomic alone. A failed field does not undo the field before it.
- A column of JSON, of files or with a formula is not in the schema, because `query/1` does not read it.
- A character that GraphQL does not permit in a name is `_`.

The entry `./graphql-face` has the same functions with no procedure: `graphqlSchemaText` and `runGraphql`.

### Collections in a request

A host gives the collections of documents with a rule of its own. Without the part `collections`, the schema has the tables only.

```ts
const store = { ...open, catalog: open.catalog, may, collections: { documents: open.documents, may: (container, field) => permitsDocument(context, container, field) } };
```

```graphql
{
  orders(where: { buyer_city: { eq: "Bern" } }, limit: 10) {
    _id
    buyer { city }
    lines { sku count }
  }
}
```

- The documents are one `document-query/1`. Each list in them is one more query for 256 documents at most.
- A filter and an order read the single values of the document. A nested value has a name with `_`, for example `buyer_city`.
- A nested field needs the right on each field that holds it.
- A list that is not there is `[]`, and an object that is not there has empty fields.
- Each item of a list counts as a row for the limits of the request.
- A request changes no document.
- A field that `document-query/1` does not read is not in the schema. Two fields with one path are not in it either.
- A collection with a field of the name `_id` is not in the schema, because this name is the id of the document.

## Definitions as a text

A person can change the definitions of a store as a text. The text is in the GraphQL schema language, in SQL or in JSON Schema. The same change in each language gives the same typed changes, with the same ids.

```graphql
type plants {
  name: String
  parent: plants @link(back: "cuttings", onDelete: clear)
}
```

```sql
CREATE TABLE plants (
  name text,
  parent text CONSTRAINT cuttings REFERENCES plants ON DELETE SET NULL
);
```

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$defs": {
    "plants": {
      "type": "object",
      "properties": {
        "name": { "type": "string" },
        "parent": { "$ref": "#/$defs/plants", "x-link": { "back": "cuttings", "onDelete": "clear" } }
      }
    }
  }
}
```

```ts
import { planOfText, textOfCatalog } from "@procedures/datastore/definition-text";

const { text, kept } = textOfCatalog("graphql", store.catalog);
const plan = planOfText("graphql", edited, store.catalog);
if (plan.ok) show(plan.words);
else for (const { line, column, problem } of plan.problems) mark(line, column, problem);
```

A plan changes nothing. It has the typed changes, their words, their undo and the new catalog. Give the changes to `datastore.store.change` after a person reads the words.

- A text in GraphQL or JSON Schema has all the tables. A table or a column that is not in the text is a drop.
- A text in SQL has only statements of changes: `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE` and `COMMENT ON TABLE`.
- A new name is a new column, until the text gives the old name. Use `@was(name: "…")` in GraphQL, `"x-was"` in JSON Schema and `RENAME` in SQL.
- `kept` names the parts that a text does not show: views, formulas, links from many to many and containers of other shapes. A plan keeps them.
- A link to a different table is a drop and a new column. The cells do not move.
- Two tables or two columns cannot exchange their names in one plan. The plan gives the reason.
- SQL has no statement for the order of the columns.
- A text has at most 100000 characters, and a plan has at most 2000 changes.

## A page over a store

The entries of this part are for a page that shows a store, and for the host of that page. They have plain functions with no `node:` import, no schema and no adapter. A test holds the packages and the size of each entry.

### The definitions

```ts
import { namedDocument, readablePart, storedDocument } from "@procedures/datastore/define";

const part = readablePart(catalog, (container, field) => canRead(container, field));
const names = { catalog, part, container: customers.id };
const shown = namedDocument(names, stored);
const saved = storedDocument(names, edited, stored);
```

- `readablePart` gives the live records that the test accepts. No record of the part names a hidden record. For example, a view, a formula, a key or a relation that reads a hidden field is not in the part.
- The part of a correct catalog is a correct catalog.
- `namedDocument` gives a stored document with the names of today. A dropped field and a hidden field are not in it. A value with no field keeps its stored name, and only a reader of each field of its level sees it.
- `storedDocument` gives the stored names again. Each value of the current document that the reader does not see stays. A name with no field is a problem, with its path.
- `problemText` gives the problems of a store in the names of today. It does not name a hidden field.
- `readChanges` reads the changes of a define form, and removes the stamp of the caller. `changedRecords` gives the records that a change made or changed.
- `plainContainers` gives each container that is not a table in the form of a table, for example for a list of rights.

The procedures `datastore.catalog.part`, `datastore.document.toNames` and `datastore.document.toStored` do the same for a caller with no import.

### The access rules of a store

A rule gives rights to holders on the store, on a container or on a field. The rights are `read`, `write`, `define` and `connect`, and each right includes `read`. A holder is a word of the host, for example the name of a role.

```ts
import { draftReachOf, keyedRules, reachInCatalog, readsOfReach, readStoreRules, ruleContainers, storeReach } from "@procedures/datastore/access";

// A save: the person writes names, and the host keeps ids.
const made = keyedRules(ruleContainers(catalog), [{ container: "people", field: "salary", access: [{ who: "person:ada", rights: ["read"] }] }]);

// A read: the host gives the holders of the person and the most rights.
const reach = storeReach(readStoreRules(kept), { holders: ["member", "person:eva"], most: ["read", "write"] });
reachInCatalog(catalog, reach).can("read", people.id, salary.id); // false
const part = readablePart(catalog, readsOfReach(reach));
const draft = checkDraft(catalog, changes, { reach: draftReachOf(reach) });
```

- A part with a rule takes only its rule. A part with no rule takes the rule of its parent. With no rule at all, the rights of the host decide.
- A rule narrows, and it does not widen. A right in a field also needs the same right in its container.
- The right `connect` is for a full store. A direct connection does not see the rules of a part. So a person has the right only when no such rule takes a right of the store from the person.
- An owner has each right. Rules with a problem are `broken`, and they close the store to each other person.
- `storeReach` reads the rules only. `reachInCatalog` also closes a formula, a link or a view that reads a hidden field. Use it before you give a value to a person. `readablePart` removes the same parts.
- The host keeps the ids, so a rename opens nothing. `namedRules` gives the names of today, and `gone` marks a rule of a dropped part. `keyedRules` keeps the ids of such a rule.
- `keyedRules` gives each problem with its place, for example `rules/0/access/1/who`. A name that two parts have is a problem.

These functions open no store, and they do not know who the person is. The host decides that, and it lets only an owner save the rules. The procedures `datastore.access.check`, `datastore.access.name` and `datastore.access.reach` do the same for a caller with no import.

### The plan of a query in words

```ts
import { planText } from "@procedures/datastore/query-text";

const { lines, read, whole } = planText(query, plan.steps, capabilities, { rowsOf });
```

- Each line has its words, the program that does it, and how. The reason comes from the capability list of the store.
- `read` is the count of the rows that the query reads. The plan has it only when the caller gives each count.
- `whole` names each table that the query reads with no filter and no link. A page can mark such a query.
- The procedure `datastore.explain` has `lines` and `whole` in its answer.

### The frames of an answer

```ts
import { cappedQuery, cutPage, writeEach, writtenText } from "@procedures/datastore/frames";

const page = cutPage(await documents.list({ limit: 51, after }), 50, ({ id }) => id);
const answer = await cappedQuery((asked) => store.query(asked), query, 1000);
const written = await writeEach(entries, ({ id, value }) => documents.set(id, value));
if (written.stopped) show(writtenText(written, `the document "${written.stopped.entry.id}"`));
```

- `cutPage` cuts one page, and `next` tells that there is more. The read has one more item than the page.
- `cappedQuery` refuses the result of a query with no limit when it has too many rows. Thus a cut result does not look like a full one.
- `writeEach` writes entries one after the other. A failure gives the count of the entries that the store has, and `writtenText` tells it in words.
- `entryFault` and `fileBytes` examine an entry and the base64 text of a file before the first write. `changedFields` gives the fields that a save changes.
- `failureCode` gives the code of a failure for telemetry. It gives no text of a person.
- `typeTables` gives the tables that a query reads from the containers. The procedure `datastore.catalog.tables` does the same.

### The tables and the capabilities of a store

```ts
import { capabilityRows, linesWithout, readOnlyList } from "@procedures/datastore/contract";
import { describedTables } from "@procedures/datastore/define";

const tables = describedTables(part);
const rows = capabilityRows(readOnlyList(store.capabilities, "This page only reads."), { shapes: ["table", "key"], without: ["native"] });
```

- `describedTables` gives each live table with its columns, their types and the table of each link.
- `storedFields` gives the stored names of the first level of each container. For an event log, they are the types of its events.
- `capabilityRows` gives the lines of the shapes of a store, with the group and the title of each line.
- `linesWithout` gives the level `none` to each line of a group, for a host that has no call for it. `readOnlyList` does it for each line that writes.

### The entries of a container

```ts
import { deleteEntries, saveEntries } from "@procedures/datastore/entries";

const work = { store, catalog, part, container, canWrite: (field) => canWrite(field), reasonOf };
const ids = await saveEntries(work, [{ id: "ada", version, value: { Name: "Ada" } }]);
await deleteEntries(work, [{ id: "ben", version }]);
```

- An entry is a document, a key or a file. `entrySource` gives the reads and the writes of a container in one form for the three shapes.
- Each entry has its check before the first write: its id, its version, its value and the right to write each changed field.
- `EntryRefusal` has the code `CONFLICT`, `NO_RIGHT` or `BAD_ENTRY`, and words for a person. The words do not name a field that the person does not see.
- A store has no transaction over documents, keys or files. A stop in the middle keeps the entries before it, and the words tell their count.
- A change of the time limit of an entry needs the same right as a delete, because a time limit can end the full entry.
- A save of a file keeps its metadata. With no `type`, it also keeps its type.
- With no `value` and with `seconds`, a save changes only the time limit. With `ends`, a save of a document keeps an end of its own.

The procedures `datastore.entries.save` and `datastore.entries.delete` do the same for a caller in a different process. The host gives the work of each caller:

```ts
const module = createDatastoreModule({
  entriesOf: async ({ store, container, use, ids }, context) => workOf(store, container, use, ids, context),
});
```

- `entriesOf` gives the store, the container and the rights of the caller. It gives `undefined` for a caller with no right, and the answer is `NOT_FOUND`.
- `ids` are the ids of the call. A host with a SQLite file reads the end times of these entries for `ends`.
- A refusal is the answer `{ ok: false, code, message, field }` with the words of the `EntryRefusal`. A fault of the store is an error.

### A store that does not answer

```ts
import { storeReasonOf, StoreUnavailable } from "@procedures/datastore/faults";

try {
  await keys.set("a", 1, {});
} catch (error) {
  throw new StoreUnavailable(storeReasonOf(error, sqliteFault(error)?.kind), "nothing", { cause: error });
}
```

- A reason is one word of `STORE_REASONS`, for example `busy`, `full` or `no-answer`. The words of a reason have no path, no secret and no text of an error.
- `storeFaultText` tells the cause, the effect of the call and the next step. The effect is `read`, `nothing`, `unknown`, or the words of a call that stopped in the middle.
- An error is retryable only when nothing changed and the fault goes away by itself. A client can then do the call again.
- The procedure `datastore.fault.list` gives each reason with its words.

### Entries with a time

```ts
import { cutEventLog, keptFor, newestEvents, pointsPage, seriesInWindow } from "@procedures/datastore/time";

const page = await pointsPage(sinkPoints, { series: "http.server.duration", limit: 50, after });
const source = cutEventLog(log, { types, sees: (event) => canRead(event), mostPages: 100 });
const shapes = keptFor<WindowSeries>(60_000);
const { series, isWhole } = await shapes.read(() => seriesInWindow({ names, points }, { since: Date.now() - DAY }));
```

- `pointsPage` gives the points of a series in pages, also when more than one point has the same time. An id that the store no longer has gives the reason `gone`.
- `newestEvents` gives the newest events of a log in pages.
- `cutEventLog` gives a log with only the events that a reader sees. It reads on when a page has hidden events, so a query does not end too early. It refuses the positions of the readers, because they tell the count of the hidden events.
- `seriesInWindow` gives the series with a value in a window, for `seriesDraft`. When `isWhole` is false, the window can have more series. `keptFor` keeps an answer for a short time, and it does not keep a failed read.
- `eventTypeOf` reads an entry of a catalog of event types for `eventLogDraft`. `secondsLeft` gives the time limit of a write that keeps the end of a record.

## A column of files

A column of the type `file` holds files in its cells. The value of a cell is a list of 1 to 100 names of media documents of `@procedures/media`. A cell with no file is `null`. The datastore refuses each other value with `BAD_ROWS`.

A host gives two things: the row of a cell for a caller, and the store of the media documents. The rights of a file are the rights of its row.

```ts
import { createRegistry } from "@procedures/client";
import { createDatastoreModule } from "@procedures/datastore";
import { createMediaModule } from "@procedures/media";

const registry = createRegistry(
  createMediaModule({ store: media }),
  createDatastoreModule({
    files: {
      media,
      // `undefined` for a row that the caller cannot read
      rowOf: async ({ table, row }, context) => {
        const found = (await canRead(context, table, row)) ? await store.collection(table).get(row) : undefined;
        return found && { catalog: store.catalog, row: found };
      },
    },
  }),
);
```

An editor uses the entry `./file-cell`. It has no element of a page, so each kit can use it.

```ts
import { readCellFile, uploadCellFiles, viewOfType, withCellFiles } from "@procedures/datastore/file-cell";

const cell = { store: "garden", table: "tbl-plants0000", row: "p1", column: "col-photos0000" };
const names = await uploadCellFiles(call, { cell, files: [...event.dataTransfer.files] });
await saveCell(cell, withCellFiles(value, names)); // the row write of the host

const { type, bytes } = await readCellFile(call, cell, names[0]);
const { picture, openAs } = viewOfType(type);
const url = URL.createObjectURL(new Blob([bytes], { type: openAs }));
```

- The address of a cell has only ids. A rename of a table or a column changes no file.
- The cell names the document, and the document names its cell. The read checks the two names. Thus the name of a document in a different cell gives no bytes.
- A copy of a cell to a different row does not copy its files. The field `missing` of the list names them.
- A refused read has one code, `NOT_FOUND`, for each reason. A caller does not learn that a row or a file is there.
- `viewOfType` gives `application/octet-stream` for a type that can hold a program, for example HTML or SVG. Use its `openAs`, because a `Blob` has the origin of the page.
- The removal of a name from a cell keeps the media document in its store.
- The media store keeps equal files one time, by their SHA-256. A person with the SHA-256 of a stored file can put a document with it, and the store sends no bytes. The list gives no SHA-256, so do not show one.

## Test an adapter

```ts
import { describe, it } from "vitest";
import { describeAdapterContract } from "@procedures/datastore/testing";

describeAdapterContract("my store", { create: (catalog) => myAdapter(catalog) }, { describe, it });
```

The suite has one case for each line of the list, one for a change of the catalog, and the cases of a collection. No case names a product. A line with the level `store` or `core` must do its work. A line with the level `none` must give a refusal. A false line fails the case of its line.

The datastore has no call yet for nine capabilities, for example `path` and `index`. Their level must be `none`.

- The option `table` has the text of a table and the name of a column. The last case compares the levels that the other cases showed with that column.
- The option `pass` moves the clock of an adapter. Without it, the cases of a time limit wait.
- `capabilityTable` and `readCapabilityTable` write and read the table.

### The same rows from each store

`runDifferential` makes definitions, documents and queries from a seed. Each store does the queries, and the evaluator of the core is the judge.

```ts
import { documentContender, runDifferential, tableContender } from "@procedures/datastore/testing";

const { findings } = await runDifferential([tableContender("SQLite", (catalog) => sqliteAdapter({ catalog }))], { seeds: [1, 2, 3] });
```

- A store with documents does the query itself. A store with tables gets the tables of a random mapping.
- A finding has its seed, so the same case can run again.
- `DIFFERENCES` has the known differences of the products: the order of some texts, and the rounding of a sum. A line of a capability list names them in `differs`.
- `shownDifferences` shows them with one small case each. A store must show the differences that its list names, and no other one.
- In CI, the test runs on real servers of MongoDB, Postgres, MySQL and MariaDB. On one computer, it runs on SQLite, in memory and on a false MongoDB.

### The size of an adapter

An adapter has only the differences of its store. The common part of each group is a family: keys, files, documents, graphs, the systems of others, and the SQL products. The test `src/adapter-size.test.ts` names the files of each family, and it prints one row for each adapter. It fails for an adapter that is larger than its budget, and for one that repeats code of its family.

### The extra time of a call

The scripts `bench/driver-run.ts` and `bench/driver-gate.ts` compare a read, a write and a page of a list with the driver of the store. They measure SQLite and MongoDB. The limit is the extra time of one call. `bench/driver-cases.ts` has the limits.

Each run also has an arm with a planted delay. A gate that does not see the delay gives no pass. The flag `--plant` of `bench/driver-run.ts` puts the delay in the datastore, and the gate must fail.

## The procedures

| Procedure | Input | What it does |
| --- | --- | --- |
| `datastore.catalog.check` | `{ catalog }` | It gives `{ ok, problems }`. Each problem has its rule, its record, its path and a message. |
| `datastore.catalog.change` | `{ catalog, changes }` | It gives `{ ok, catalog, words, undo }`, or `{ ok, problems }`. It stores nothing: the caller keeps the catalog. |
| `datastore.catalog.needs` | `{ store, changes }` or `{ catalog, changes }` | It gives `{ ok, needs, noData }`: each capability that the changes need. With `store`, each one has its line in the list of the store. |
| `datastore.store.change` | `{ store, changes }` | It changes the definitions of an open store, and gives `{ ok, catalog, records }`. It is destructive. |
| `datastore.document.search` | `{ store, container, text, limit }` | It gives `{ ok, documents }`: the documents with one of the words of a text. |
| `datastore.document.span` | `{ store, container, from, to, limit }` | It gives `{ ok, documents }`: the documents of a part of the time. |
| `datastore.document.indexes` | `{ store, container }` | It gives `{ ok, indexes }`: the keys and the indexes that the store holds. |
| `datastore.document.query` | `{ store, container, query }` | It gives `{ ok, columns, rows }` for a `document-query/1` document, or the code `PROBLEMS` with each problem and its JSON Pointer. |
| `datastore.document.map` | `{ catalog, container, choices, documents }` | It gives `{ ok, mapping, records, cases, documents }`: the mapping to tables, and the rows of each document. It is pure. |
| `datastore.document.unmap` | `{ catalog, container, choices, documents }` | It gives `{ ok, documents }`: the documents of their rows. It is the inverse of `datastore.document.map`. |
| `datastore.graph.get` | `{ store, container, part, kind, id }` | It gives `{ ok, entry }`: a node or an edge, or `null`. `part` is `node` or `edge`. |
| `datastore.graph.list` | `{ store, container, part, kind, prefix, after, limit }` | It gives `{ ok, entries }`: a page of one kind. |
| `datastore.graph.find` | `{ store, container, part, kind, index, values, after, limit }` | It gives `{ ok, entries }`: a page with the values of an index. |
| `datastore.graph.indexes` | `{ store, container }` | It gives `{ ok, indexes }`: the keys and the indexes that the store holds. |
| `datastore.graph.set` | `{ store, container, part, kind, id, value, from, to, expectedVersion }` | It writes a node or an edge. An edge has `from` and `to`. |
| `datastore.graph.delete` | `{ store, container, part, kind, id }` | It gives `{ ok, changed }`. `changed` is `false` when no node or edge had the id. |
| `datastore.key.scan` | `{ store, container, prefix, after, limit }` | It gives `{ ok, entries }`: a page of keys, each with its value, its version and the parts of its name. |
| `datastore.key.set` | `{ store, container, key, value, seconds, expectedVersion }` | It writes a key. `seconds` is its time limit. |
| `datastore.key.add` | `{ store, container, key, by, seconds }` | It adds to a number, and gives `{ ok, sum }`. Two calls at one time lose no count. |
| `datastore.bucket.read` | `{ store, container, name, version, offset, length }` | It gives `{ ok, file }`: the data of a file and at most 4 MiB of its bytes, or `null`. |
| `datastore.bucket.put` | `{ store, container, name, type, metadata, base64, seconds, expectedVersion }`, or `upload` for `base64` | It writes a file, and gives `{ ok, info }`. `upload` is the SHA-256 of a complete upload. |
| `datastore.bucket.versions` | `{ store, container, name }` | It gives `{ ok, versions }`: the versions that the store keeps, the newest one first. |
| `datastore.bucket.delete` | `{ store, container, name, graceSeconds, expectedVersion }` | It gives `{ ok, changed }`. The bytes stay for `graceSeconds`. |
| `datastore.bucket.restore` | `{ store, container, name }` | It gives `{ ok, changed }`: a file in its grace time comes back. |
| `datastore.bucket.sweep` | `{ store, container }` | It gives `{ ok, count }`: the count of the files whose bytes it removed. |
| `datastore.entries.save` | `{ store, container, entries }`, each entry with `id`, `version`, `value`, `data`, `type`, `size`, `seconds` | It saves documents, keys or files after a check of each one, and gives `{ ok, ids }`. |
| `datastore.entries.delete` | `{ store, container, entries }`, each entry with `id` and `version` | It deletes documents, keys or files after a check of each one, and gives `{ ok, count }`. |
| `datastore.catalog.fromRows` | `{ workspace, rows }` | It gives `{ ok, catalog }` from the rows of the tables of a catalog, or `{ ok, problems }`. It reads no store. |
| `datastore.catalog.fromSchemas` | `{ workspace, documents }` | It gives `{ ok, counts, refusals, catalog }`. It writes nothing, so a call is a dry run of the move. |
| `datastore.catalog.toSchemas` | `{ catalog }` | It gives `{ ok, counts, refusals, documents }`. |
| `datastore.catalog.fromGraphql` | `{ catalog, name, introspection }` | It gives `{ ok, changes, counts }`: the typed changes that put the schema of a GraphQL service into the catalog. The caller asks the service, and it applies the changes. |
| `datastore.catalog.fromText` | `{ language, text, catalog }` | It gives `{ ok, changes, words, undo, needs, catalog }`: the plan of a text. A wrong text gives `{ ok, problems }`, with a line and a column. |
| `datastore.catalog.toText` | `{ language, catalog }` | It gives `{ ok, text, kept }`: the catalog as a text. |
| `datastore.catalog.part` | `{ catalog, hidden }` | It gives `{ ok, catalog }`: the part of a catalog with no hidden container or field, or `{ ok, problems }`. |
| `datastore.catalog.tables` | `{ catalog, hidden }` | It gives `{ ok, tables }`: the tables that a query reads from the containers of the other shapes, or `{ ok, problems }`. |
| `datastore.access.check` | `{ catalog, rules, holders }` | It gives `{ ok, rules }`: the access rules with the ids of their parts, or `{ ok, problems }`, each with a path. |
| `datastore.access.name` | `{ catalog, rules }` | It gives `{ ok, rules }`: the access rules with the names of today. |
| `datastore.access.reach` | `{ catalog, rules, person }` | It gives `{ ok, bound, rights, containers, hidden }`: the rights of one person in each part, and the ids that the person does not see. It opens no store. |
| `datastore.fault.list` | `{ effect }` | It gives `{ reasons }`: each reason for which a store does not answer, its words, and if the same call can be done again. |
| `datastore.document.toNames` | `{ catalog, hidden, container, document }` | It gives `{ ok, document }`: a stored document with the names of today. |
| `datastore.document.toStored` | `{ catalog, hidden, container, document, current }` | It gives `{ ok, document }`: the document with its stored names. A name with no field gives `{ ok, problems }`, with a path. |
| `datastore.capabilities` | `{ store }` | It gives `{ ok, system, capabilities }` for a store of the host. The host decides which stores a caller can see. A different id gives the code `NOT_FOUND`. |
| `datastore.data.get` | `{ store, container, id }` | It gives `{ ok, record }`. An answer with no `record` tells that the id is not there. |
| `datastore.data.list` | `{ store, container, prefix, after, limit }` | It gives `{ ok, records }`: a page in the order of the ids. |
| `datastore.data.stream` | `{ store, container, prefix, after, limit }` | It is a stream. Each item is `{ ok, records }`: one page of `limit` records at most. A refusal is the last item. |
| `datastore.data.write` | `{ store, container, id, value, expectedVersion }` | It writes one record, and gives `{ ok, changed }`. |
| `datastore.data.writeMany` | `{ store, container, records }` | It writes 10,000 records at most, and gives `{ ok, count }`. It is not one transaction: after a refusal, `count` records stay. |
| `datastore.data.patch` | `{ store, container, id, fields }` | It changes some fields, and gives `{ ok, record }` with the new record. |
| `datastore.data.delete` | `{ store, container, id, expectedVersion }` | It removes one record, and gives `{ ok, changed }`. |
| `datastore.data.transact` | `{ store, level, writes }` | It does all writes or none, and gives `{ ok, changed }` with one answer for each write. |
| `datastore.explain` | `{ store, query }` | It gives `{ ok, system, columns, steps, conditions, lines, whole }`: the plan of a query, also in words. A step that no program does gives the code `NO_CAPABILITY`, the capability and the reason. |
| `datastore.file.list` | `{ store, table, row, column }` | It gives `{ ok, files, missing }`: the name, the type, the size and the state of each file of a cell. |
| `datastore.file.read` | `{ store, table, row, column, document, offset, length }` | It gives `{ ok, type, size, offset, base64 }`: at most 4 MiB of a file of a cell. |
| `datastore.feature.list` | `{ store }` | It gives `{ ok, features }`: the features of an SQL store as records. |
| `datastore.native.read` | `{ store, text, values, limit }` | It gives `{ ok, rows, more }` for a text in the language of the store. A write in it is a refusal. |
| `datastore.native.write` | `{ store, text, values, limit, confirm }` | Without `confirm`, it changes nothing and gives the confirm text. With it, it gives `{ ok, done, rows, more, changes }`. |
| `datastore.migration.plan` | `{ store, changes }` | It gives `{ ok, plan }` or `{ ok, problems }`. It changes nothing. |
| `datastore.migration.run` | `{ store, plan, atStop }` | It gives `{ ok, run }`: the state of the store after the run. A plan of old definitions gives the code `OLD_DEFINITIONS`. |
| `datastore.query.bind` | `{ store, query }` or `{ catalog, query }` | It gives `{ ok, query }`: the stored form of a `query/1` document, with ids in the place of names. |
| `datastore.query.name` | `{ store, query }` or `{ catalog, query }` | It gives `{ ok, query }`: a stored query with the current names of the catalog. |
| `datastore.query.expand` | `{ store, query }` or `{ catalog, query }` | It gives `{ ok, query }`: the query with plain joins in the place of each step along a link. |
| `datastore.graphql.schema` | `{ store }` | It gives `{ ok, schema }`: the GraphQL schema for the caller. |
| `datastore.graphql.query` | `{ store, query, variables, operationName }` | It gives `{ data, errors }`: the answer of a GraphQL query. |
| `datastore.graphql.mutate` | `{ store, query, variables, operationName }` | It gives `{ data, errors }`: the answer of a GraphQL mutation. |
| `datastore.store.drift` | `{ store }` | It gives `{ ok, system, drift }`: each difference between the catalog and the store. |
| `datastore.store.import` | `{ store }` | It gives `{ ok, system, changes, inferred, notes }`. `changes` adds the containers of the store to its catalog. |
| `datastore.search` | `{ store, table, index, words, limit }` or `{ store, table, index, vector, limit }` | It gives `{ ok, system, rows }`: the best rows of an index. A refusal has its code and the reason. |

A broken rule is an answer, not an error. A record of a wrong form is an input error.

The result of `datastore.search` has the cells of rows. Thus the host gives a search with its own function `searchOf`, only to a caller that can read each row of the store. Without it, each search gives `NOT_FOUND`.

### The data of a host

The procedures `datastore.data.*` open no container by default. The option `dataOf` gives an open store for a store, a container and an access, `read` or `write`.

```ts
createDatastoreModule({ dataOf: ({ store, container, access }, context) => (permits(context, container, access) ? stores.get(store) : undefined) });
```

- `undefined` gives the code `NOT_FOUND`, also for a container that the caller has no right to see.
- `datastore.data.transact` asks for each container before the first write. `datastore.data.stream` asks before each page.
- A file has the value `{ type, base64 }`. A file of more than 4 MiB gives the code `TOO_LARGE`.
- An old version gives the code `VERSION_CONFLICT`, and a refusal of the datastore gives its own code.

### Change an open store

```ts
const module = createDatastoreModule({
  openStoreOf: ({ store, use }, context) => (mayUse(context, store, use) ? stores.get(store) : undefined),
});
```

- The option `openStoreOf` gives an open store for a caller and a use. The use `define` is a change of the definitions, and the uses `read` and `write` name the container.
- The uses `features`, `native-read` and `native-write` are for the full store. The option `callerOf` gives the caller for the record of a run.
- Without the option, `datastore.store.change`, `datastore.document.*`, `datastore.graph.*`, `datastore.key.*`, `datastore.bucket.*`, `datastore.feature.*` and `datastore.native.*` open no store. The two pure procedures of the mapping need none. `storeOf` alone gives no caller a write.
- A refused change gives `{ ok: false, code }`. The code `PROBLEMS` has the problems in words, and the first 100 rows or documents with a problem.

### A large file

A file of more than 4 MiB comes through the uploads of `@procedures/media`. An upload continues after a cut. Then `datastore.bucket.put` puts its bytes into the bucket.

```ts
const module = createDatastoreModule({
  openStoreOf,
  uploadsOf: ({ store, container, id }, context) => (ownsUpload(context, id) ? media : undefined),
});
```

- The option `uploadsOf` gives the media store for one upload and one caller. The hash of a file is not a right: give only an upload of the caller.
- Without the option, or with no such upload, the answer has the code `NOT_FOUND`. An upload that is not complete has the code `NOT_COMPLETE`.
- `datastore.bucket.read` gives a large file in parts. Start again with the `version` of the first part, so each part is of the same version.

### The owner of a store

The procedures `datastore.store.*` and `datastore.migration.*` show or change the definitions of the full store. The host gives them a store through the option `ownerOf`, and only for a caller who can change its definitions. Without `ownerOf`, they give the code `NOT_FOUND`. A refusal and a fault of the connection are answers with `code`, `message` and `retryable`.

### Saved queries

A saved query with names breaks after a rename. Thus a store keeps the stored form of a query, for example in a view.

- The three procedures `datastore.query.*` use the functions `bindQuery`, `nameQuery` and `expandQuery` of `@mark1russell7/coeval/query`.
- With `store`, a procedure reads the current catalog of a store of the host. With `catalog`, it reads no store.
- A bad query gives `{ ok: false, problems }`. Each problem has the JSON Pointer of its part in the query.
- A store that the host does not give gives the code `NOT_FOUND`.
- The check C9 and `readersOf` read the ids of a stored query. A contract test keeps the two forms the same.

## Telemetry

Each call of a procedure has a span with the name of the procedure, in the scope `@procedures/datastore`. The histogram `procedures.datastore.duration` holds the duration of each call. Its count gives the rate, and its points with `error.type` give the errors. A failure also emits one log record in the trace.

Each operation of an open datastore has a span too, for example `datastore.write`. The spans of its calls to the store are inside it.

The span of a query and of a plan has the steps of the store and of the core, in `procedures.datastore.plan.store` and `procedures.datastore.plan.core`.

The name of a span of a call to the store is the operation and the id of the table, for example `getAll tbl-plants0000`. Its attributes are `db.system.name`, `db.operation.name` and `procedures.datastore.table`. A call for more than one table has only the operation in its name. The span does not set `db.collection.name`, because the stored name of a table is the first name that a person gave.

| Metric | What it holds |
| --- | --- |
| `procedures.datastore.operation.duration` | The duration of each `write`, `query`, `search`, `explain`, `change`, `check`, `definitions`, `features`, `open`, `stored-catalog`, `native-read`, `native-write`, `save-entries`, `delete-entries` and `path`. A `check` is a change with `dryRun`. |
| `db.client.operation.duration` | The duration of each call to the store. |
| `procedures.datastore.core.rows` | The count of the rows that the core reads for its work. |

The span of a search has the count of the rows, or the code of the refusal. No signal has the words or the vector.

An error of the feed of a service gives one log record with the class of the error, because no caller waits for it.

The operation `datastore.open` is the open of a file by `withSqliteFile`. No signal has the path of the file.

The span of `datastore.stored-catalog` has the count of the tables of the catalog. The span of `datastore.catalog.fromRows` has the counts of its tables, columns and links, or the codes of the problems.

The span of a move has the counts of its documents, tables, columns, links and refusals, and the codes of the refusals.

The span of `datastore.store.change` has the count of the written records of the catalog, or the count of the problems. The spans of `datastore.document.*` have the count of the documents, the rows or the indexes. The spans of the mapping have the count of the documents, the tables or the problems. The spans of `datastore.graph.*` have the count of the nodes or edges. The spans of `datastore.key.*` have the count of the keys. The spans of `datastore.bucket.*` have the count of the files, and a read or a put has also the count of the bytes.

The spans of `datastore.feature.list` and `datastore.native.*` have the count of the features or the rows. The text and its values are only in the record of the host.

The span of `datastore.file.list` has the count of the files, and the span of `datastore.file.read` has the count of the bytes.

The span of `datastore.data.*` has the count of the records that it gives or changes, or the code of the refusal.

The span of `datastore.graphql.*` has the kind of the operation and its depth. It also has the count of the rows that it read, and the codes of its errors.

The span of `datastore.catalog.fromText` has the language of the text. It also has the count and the kinds of the changes, or the count of the problems.

The span of `datastore.catalog.part` has the count of the containers of the part. The spans of `datastore.access.check`, `datastore.access.name` and `datastore.access.reach` have the count of the problems, and the last one has the count of the containers. The span of `datastore.fault.list` has the outcome. The span of `datastore.catalog.tables` has the outcome and the count of the problems. The spans of `datastore.document.toNames` and `datastore.document.toStored` have the count of the problems.

The span of `datastore.store.drift` has the count of the differences. The span of `datastore.migration.run` has the outcome of the run, the count of its steps and the codes of its failures.

The span of `datastore.query.*` has the count of the problems of the query. The span of coeval is inside it.

A refusal gives a log record of the severity WARN, and a change of the catalog gives one of the severity INFO.

The attribute `procedures.datastore.outcome` is `ok`, `problems`, `refused` or `error`. The span also has the count of the problems and the rules that the catalog breaks. The span of a change has the count and the kinds of the changes, and the codes of the problems. No span, point or log record holds a name that a person gave, the id of a row or a value of a row.
