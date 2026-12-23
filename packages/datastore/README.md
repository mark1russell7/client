# @procedures/datastore

[![npm](https://img.shields.io/npm/v/@procedures/datastore?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/datastore)

A datastore as data: its catalog, and the contract of a store. The catalog tells which tables, columns and links a store has. The contract tells what a store can do, and one set of tests proves it for each store.

| Entry | What it has |
| --- | --- |
| `./catalog` | The records of a catalog, the checks of its rules, and its typed changes with undo. |
| `./contract` | The capability list, the interface of an adapter, `openDatastore`, and the live queries: their format, their apply rule and their transports. |
| `./events` | An adapter that gives an event log as tables. It reads the log of `@procedures/eventlog`, or an other log with the same form. |
| `./file-cell` | The client part of a file column: the upload after a drop, the read of a file, and the safe types of a view. It operates in a browser. |
| `./graph` | An adapter that keeps the tables of a catalog as a graph, and follows links many steps. Its store on SQLite operates in Node.js, and it needs `@mark1russell7/sqlite`. |
| `./graphql` | An adapter that gives a GraphQL service as tables, and the import of its schema. |
| `./memory` | An adapter that keeps its rows in memory. |
| `./mongo` | An adapter that keeps the tables of a catalog in one MongoDB database. It operates in Node.js, and it needs `@procedures/mongo` and `mongodb`. |
| `./move` | The move from schema documents to a catalog, and back. |
| `./series` | An adapter that gives values over time as tables, for example the metrics of `@procedures/sink`. |
| `./source` | The common part of the adapters of others: the import of their definitions, and the reads in pages. |
| `./sqlite` | An adapter that keeps the tables of a catalog in one SQLite file. It operates in Node.js, and it needs `@mark1russell7/sqlite`. |
| `./testing` | The contract tests. They operate in Node.js, and they need `@mark1russell7/rigor-testkit`. |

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
- A table has no namespace at this time.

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
decide(algebra, catalog, { changes }, [0]); // the catalog with the kept changes, and the changes of the next version
```

The order of the records in a collection has no meaning, and a replay can give a different order.

## The catalog of the catalog

`CATALOG_OF_CATALOG` describes the ten collections in the form of each other catalog, for example the tables `catalog-tables` and `catalog-containers`. It passes the same checks. `catalogRows` gives the records of a catalog as rows of these tables.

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

Each adapter gives a capability list: one line for each of the 47 capabilities. A line has a level, the words of how, and the evidence.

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
| Key | `key-value`, `key-scan`, `key-expiry`, `key-swap`, `key-count` |
| File | `file-value`, `file-range`, `file-list`, `file-versions`, `file-expiry` |
| Shape | `event-rows`, `time-rows`, `type-rows` |

[`CAPABILITIES.md`](https://github.com/mark1russell7/client/blob/main/packages/datastore/CAPABILITIES.md) has the level of each line for each adapter. Its levels come from the results of the contract tests.

- Some lines are built on other lines. For example, `define-key` needs `commit` and `unique`. `builtOn` gives all lines below a line, and a list with a missing one is a bad list.
- A batch needs the smallest level of a transaction that holds it: `one-record`, `one-container` or `commit`.
- A change of the catalog needs `commit` and the definition lines of its records. `changeNeeds` gives them for two catalogs.

The core can do 17 lines: `filter`, `totals`, `link`, `search`, `vector`, `values`, `unique`, `keys` and nine definition lines. Its checks of a write are correct when one datastore writes to the store. An adapter of a shared store does them in its commit, or its level is `none`.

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
- `keySpace` and `bucket` give the keys and the files of a container.
- `change` changes the catalog. The option `changes` gives the language of the changes: `schemaAlgebra` of the entry `./catalog`.
- An optional column and a type that accepts each old cell, for example a date that becomes a text, read no row. Thus they operate on a table of each size.
- A change that makes a rule stricter reads the rows of its table. The core reads 10,000 rows at most, so a larger table gives the code `TOO_MANY_ROWS`. A row that breaks the new rule refuses the change, and the field `rows` names it. The core does this for the rules that it holds.

### Keys and files

A container of the shape `key` or `file` has its data next to the tables. The memory adapter keeps both. The other adapters keep tables only, so a change with such a container is refused.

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
- A container of the shape `document` or `graph` is a description only. An open datastore has no data for it, and it refuses a change that adds one.

### Rows of the files

Each container of the shape `file` is also a table of a query. A row is one file, and it has no bytes. A store with files needs no code for it.

```ts
await shopStore.query({
  format: "query/1",
  from: { table: "photos" },
  where: { "photos.folder": "2026" },
  order: [{ column: "photos.size", desc: true }],
  limit: 10,
});
```

- The columns are `name`, `folder`, `type`, `size`, `time` and `metadata`. The folder is the part of the name before the last `/`.
- Add a field to the container for a key of the metadata. It becomes a column, and a query can join it to the `_id` of a table.
- A filter on the name or the folder goes to the bucket as a prefix. The core does each other filter.
- The table is read-only. Write a file through its bucket.
- A metadata text that is not of the type of its column is an empty cell of a query.

A refusal is a `DatastoreRefusal` with a code, for example `NO_CAPABILITY` or `BAD_ROWS`. A refused call changes nothing. A write over a newer row gives the error `VersionConflictError` of `@procedures/client/query`. A call after `close` gives a `DatastoreClosedError` with the code `DATASTORE_CLOSED`, the closed part and its context.

## The planner

The planner reads the capability list of the store, and it splits a query. The steps have the order of the evaluator of coeval.

| Step | Capability |
| --- | --- |
| `from` | None. The store reads the rows when it does a later step, or with no other step when it filters. |
| `joins` | `link` |
| `compute` | `filter`. The core computes a column also for a store with no filter. |
| `where` | `filter` |
| `group` | `totals` |
| `order`, `limit` | `filter` |
| `select` | None. The program that does the last step gives the columns. |

- The store does the first steps, while the level of each one is `store`. It gets a `query/1` document with only those steps.
- The core does each later step over the rows of the store, on 10,000 rows at most. More rows stop the query, and `stopped` is `rows`.
- When the core does later steps, the plan has `maxRows`. A store can stop at one row more.
- A step with the level `none` refuses the query before a read. The refusal has the capability and the words of its line.
- A `select` has 100 columns at most. When the core reads more columns than that, the core does each step.

```ts
await store.explain({ format: "query/1", from: { table: "plants" }, order: [{ column: "plants.name" }] });
// steps: from and order by the core, with the capability filter for order, then select by the core
```

The planner does not compare the cost of two good plans.

An adapter with the method `select` gets the plain conditions of a query, and it can give fewer rows. The core does the filter again, so a rough answer is permitted. The field `conditions` of a plan names the program that filters with each condition first, with the reason for the core.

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
- The memory adapter and the adapters of others have the two lines. `CORE_SEARCH` gives the lines to an adapter whose collections give their rows.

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
- `compileSqlite` of `@mark1russell7/coeval/query` writes the SQL text of a query, and SQLite does the query.
- A rename writes only the records of the catalog. The tables have stored names only, so their SQL text does not change.
- A new table or a new column changes the live file with `CREATE TABLE` or `ALTER TABLE ADD COLUMN`. A different foreign key or type copies the table to a new table in one transaction. A row that breaks a new foreign key or a new unique index refuses the change, and the file stays as it was.
- The feed tells each changed row, also the rows that a delete rule changes.
- A typed cell with the value `null` is an empty cell, so a read gives no key for it. A JSON cell keeps `null`.

`SQLITE_CAPABILITIES` gives its list. The core checks the values. The store does the reads, the commit, the versions, the unique values, the links and the feed.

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

The two lists are different in these lines. Each of them needs a replica set.

| Line | Replica set | Single server |
| --- | --- | --- |
| `commit`, `one-container` | `store`: one transaction writes the batch over many collections. | `none`: a batch has one write. |
| The group Define | `store` or `core`: one transaction writes the records of the change. | `none`: a change writes many records. |
| `keys` | `core`: the core checks a link, and one transaction does the writes of the delete rules. | `none`: a delete rule writes many rows. |
| `feed` | `store`: the adapter tells its own commits, and a change stream of each table tells the writes of other programs. | `none`: a single server has no change stream. |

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

### The store of the graph

A `GraphStore` has the nodes and the edges. `sqliteGraph` keeps them in two tables of a SQLite file, and a recursive `WITH` follows a path. No server is necessary.

A graph server is only a check of the interface. The contract tests have a store for Neo4j Community Edition 5.26, through its HTTP API. The package does not ship this store.

| Server | License | Decision |
| --- | --- | --- |
| Neo4j Community Edition | GPL 3.0 | It is the server of the tests. The tests start it as a separate program, and the package has no part of it. |
| Memgraph | Business Source License 1.1 | It is not an open-source license. |
| FalkorDB | Server Side Public License 1.0 | It is not an open-source license. |
| Kuzu | MIT | Its repository is an archive, so it gets no corrections. |

Set `GRAPH_TEST_URL` to the address of a server to start these tests, for example `http://localhost:7474`. The server must permit a call with no password.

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
const draft = seriesDraft({ name: "metrics", title: "Metrics", keptSeconds: 604_800, series: seriesOfPoints(points) });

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

The reader opens a new session from its position at these events:

- an error, or the end of a stream
- a time with no message (`idleMs`)
- a gap that a `caught-up` or a `beat` shows

The telemetry:

- A stream session is a span `datastore.live.session`. Each message with rows is a child span `datastore.live.send`. A read is a span with the name of its procedure.
- Each message is a point of `procedures.datastore.live.messages`, with its kind and its side.
- A reader counts the rows that it did not apply in `procedures.datastore.live.stale`. Each new session is a point of `procedures.datastore.live.reopens` and a log record with the reason.
- No signal holds the id or a value of a row.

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

The datastore has no call yet for ten capabilities, for example `sets` and `index`. Their level must be `none`.

- The option `table` has the text of a table and the name of a column. The last case compares the levels that the other cases showed with that column.
- The option `pass` moves the clock of an adapter. Without it, the cases of a time limit wait.
- `capabilityTable` and `readCapabilityTable` write and read the table.

## The procedures

| Procedure | Input | What it does |
| --- | --- | --- |
| `datastore.catalog.check` | `{ catalog }` | It gives `{ ok, problems }`. Each problem has its rule, its record, its path and a message. |
| `datastore.catalog.change` | `{ catalog, changes }` | It gives `{ ok, catalog, words, undo }`, or `{ ok, problems }`. It stores nothing: the caller keeps the catalog. |
| `datastore.catalog.needs` | `{ store, changes }` or `{ catalog, changes }` | It gives `{ ok, needs, noData }`: each capability that the changes need. With `store`, each one has its line in the list of the store. |
| `datastore.catalog.fromSchemas` | `{ workspace, documents }` | It gives `{ ok, counts, refusals, catalog }`. It writes nothing, so a call is a dry run of the move. |
| `datastore.catalog.toSchemas` | `{ catalog }` | It gives `{ ok, counts, refusals, documents }`. |
| `datastore.catalog.fromGraphql` | `{ catalog, name, introspection }` | It gives `{ ok, changes, counts }`: the typed changes that put the schema of a GraphQL service into the catalog. The caller asks the service, and it applies the changes. |
| `datastore.capabilities` | `{ store }` | It gives `{ ok, system, capabilities }` for a store of the host. The host decides which stores a caller can see. A different id gives the code `NOT_FOUND`. |
| `datastore.explain` | `{ store, query }` | It gives `{ ok, system, columns, steps, conditions }`: the plan of a query. A step that no program does gives the code `NO_CAPABILITY`, the capability and the reason. |
| `datastore.file.list` | `{ store, table, row, column }` | It gives `{ ok, files, missing }`: the name, the type, the size and the state of each file of a cell. |
| `datastore.file.read` | `{ store, table, row, column, document, offset, length }` | It gives `{ ok, type, size, offset, base64 }`: at most 4 MiB of a file of a cell. |
| `datastore.query.bind` | `{ store, query }` or `{ catalog, query }` | It gives `{ ok, query }`: the stored form of a `query/1` document, with ids in the place of names. |
| `datastore.query.name` | `{ store, query }` or `{ catalog, query }` | It gives `{ ok, query }`: a stored query with the current names of the catalog. |
| `datastore.query.expand` | `{ store, query }` or `{ catalog, query }` | It gives `{ ok, query }`: the query with plain joins in the place of each step along a link. |
| `datastore.search` | `{ store, table, index, words, limit }` or `{ store, table, index, vector, limit }` | It gives `{ ok, system, rows }`: the best rows of an index. A refusal has its code and the reason. |

A broken rule is an answer, not an error. A record of a wrong form is an input error.

The result of `datastore.search` has the cells of rows. Thus the host gives a search with its own function `searchOf`, only to a caller that can read each row of the store. Without it, each search gives `NOT_FOUND`.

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
| `procedures.datastore.operation.duration` | The duration of each `write`, `query`, `search`, `explain`, `change` and `path`. |
| `db.client.operation.duration` | The duration of each call to the store. |
| `procedures.datastore.core.rows` | The count of the rows that the core reads for its work. |

The span of a search has the count of the rows, or the code of the refusal. No signal has the words or the vector.

An error of the feed of a service gives one log record with the class of the error, because no caller waits for it.

The span of a move has the counts of its documents, tables, columns, links and refusals, and the codes of the refusals.

The span of `datastore.file.list` has the count of the files, and the span of `datastore.file.read` has the count of the bytes.

The span of `datastore.query.*` has the count of the problems of the query. The span of coeval is inside it.

A refusal gives a log record of the severity WARN, and a change of the catalog gives one of the severity INFO.

The attribute `procedures.datastore.outcome` is `ok`, `problems`, `refused` or `error`. The span also has the count of the problems and the rules that the catalog breaks. The span of a change has the count and the kinds of the changes, and the codes of the problems. No span, point or log record holds a name that a person gave, the id of a row or a value of a row.
